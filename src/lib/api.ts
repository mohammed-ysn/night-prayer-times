import { getNight, type Timetable } from '@/lib/night';
import { addDays, clockNight } from '@/lib/timetable';

const KEY = '2a99f189-6e3b-4015-8fb8-ff277642561d';
const BASE = 'https://www.londonprayertimes.com/api/times/';

const LONDON_TZ = 'Europe/London';

const STORE_KEY = 'londonTimetable';
const REFRESH_AFTER_MS = 7 * 86_400_000;

/** London's date as YYYY-MM-DD (en-CA formats as ISO). */
function londonToday(): string {
	return new Intl.DateTimeFormat('en-CA', { timeZone: LONDON_TZ }).format(new Date());
}

/** One day's Maghrib, Isha and Fajr as HH:MM. */
type Day = [maghrib: string, isha: string, fajr: string];

/** London's timetable, saved so it's still there when the API isn't. */
interface Saved {
	/** Keyed by YYYY-MM-DD. */
	days: Record<string, Day>;
	/** When it was last downloaded, in ms. */
	fetched: number;
}

function load(): Saved | null {
	try {
		return JSON.parse(localStorage.getItem(STORE_KEY) ?? 'null');
	} catch {
		return null;
	}
}

/** A year that isn't published yet comes back empty. */
async function fetchYear(year: number): Promise<Record<string, Day>> {
	const res = await fetch(`${BASE}?format=json&key=${KEY}&24hours=true&year=${year}`);
	if (!res.ok) throw new Error('API error');
	const { times } = (await res.json()) as { times: Record<string, Record<string, string>> };
	const days: Record<string, Day> = {};
	for (const [date, t] of Object.entries(times)) {
		if (t.magrib && t.fajr) days[date] = [t.magrib, t.isha ?? '', t.fajr];
	}
	return days;
}

async function downloadTimetable(): Promise<Saved> {
	const today = londonToday();
	const year = Number(today.slice(0, 4));
	// From December, save next year too, so New Year's Eve works offline.
	const [current, next] = await Promise.all([
		fetchYear(year),
		today.slice(5, 7) === '12' ? fetchYear(year + 1).catch(() => ({})) : {}
	]);
	if (!Object.keys(current).length) throw new Error('Unexpected response format');

	// Keep what's saved from yesterday on: on 1 January the API no longer has 31 December.
	const since = addDays(today, -1);
	const kept = Object.entries(load()?.days ?? {}).filter(([date]) => date >= since);
	const table = {
		days: { ...Object.fromEntries(kept), ...current, ...next },
		fetched: Date.now()
	};
	try {
		localStorage.setItem(STORE_KEY, JSON.stringify(table));
		// Left over from when only one night was cached.
		for (const key of ['apiDate', 'apiMaghrib', 'apiFajr', 'apiIsha']) {
			localStorage.removeItem(key);
		}
	} catch {
		// No room to save: still good for this visit.
	}
	return table;
}

let downloading: Promise<Saved> | undefined;

function download(): Promise<Saved> {
	downloading ??= downloadTimetable().finally(() => (downloading = undefined));
	return downloading;
}

function londonTimetable({ days }: Saved): Timetable {
	return {
		timeZone: LONDON_TZ,
		nightOf(date) {
			const morning = days[addDays(date, 1)];
			if (!morning) return null;
			// If an evening was never saved, the next day's Maghrib stands in.
			const [maghrib, isha] = days[date] ?? morning;
			const times = { maghrib, isha: isha || undefined, fajr: morning[2] };
			return clockNight(date, times, LONDON_TZ);
		}
	};
}

/** London's timetable, from the saved copy where it covers tonight. */
export async function fetchLondonTimetable(): Promise<Timetable> {
	const saved = load();
	if (saved && getNight(londonTimetable(saved), new Date())) {
		// Pick up corrections in the background; the saved copy serves until then.
		if (Date.now() - saved.fetched > REFRESH_AFTER_MS) void download().catch(() => {});
		return londonTimetable(saved);
	}

	const fresh = londonTimetable(await download());
	if (!getNight(fresh, new Date())) throw new Error('No times for tonight');
	return fresh;
}
