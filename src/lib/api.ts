const KEY = '2a99f189-6e3b-4015-8fb8-ff277642561d';
const BASE = 'https://www.londonprayertimes.com/api/times/';

const LONDON_TZ = 'Europe/London';

const STORE_KEY = 'londonTimetable';
const REFRESH_AFTER_MS = 7 * 86_400_000;

/** London's date as YYYY-MM-DD (en-CA formats as ISO) and its time as HH:MM. */
function londonNow() {
	const now = new Date();
	return {
		date: new Intl.DateTimeFormat('en-CA', { timeZone: LONDON_TZ }).format(now),
		time: new Intl.DateTimeFormat('en-GB', {
			timeZone: LONDON_TZ,
			hour: '2-digit',
			minute: '2-digit',
			hourCycle: 'h23'
		}).format(now)
	};
}

/** The date `days` away from a YYYY-MM-DD one. */
function addDays(date: string, days: number): string {
	return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

export interface LondonTimes {
	maghrib: string;
	fajr: string;
	isha?: string;
}

/** One day's Maghrib, Isha and Fajr as HH:MM. */
type Day = [maghrib: string, isha: string, fajr: string];

/** London's timetable, saved so it's still there when the API isn't. */
interface Timetable {
	/** Keyed by YYYY-MM-DD. */
	days: Record<string, Day>;
	/** When it was last downloaded, in ms. */
	fetched: number;
}

function load(): Timetable | null {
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

async function downloadTimetable(): Promise<Timetable> {
	const { date: today } = londonNow();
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

let downloading: Promise<Timetable> | undefined;

function download(): Promise<Timetable> {
	downloading ??= downloadTimetable().finally(() => (downloading = undefined));
	return downloading;
}

/** The night in progress or, once today's Fajr has passed, the one coming. */
function tonight({ days }: Timetable): LondonTimes | null {
	const { date: today, time } = londonNow();
	const todayDay = days[today];
	if (!todayDay) return null;

	const lastNight = time < todayDay[2];
	// If 31 December was never saved, 1 January's Maghrib stands in.
	const evening = lastNight ? (days[addDays(today, -1)] ?? todayDay) : todayDay;
	const morning = lastNight ? todayDay : days[addDays(today, 1)];
	if (!morning) return null;

	const [maghrib, isha] = evening;
	return { maghrib, fajr: morning[2], isha: isha || undefined };
}

/** Tonight's times, from the saved timetable where it covers them. */
export async function fetchLondonTimes(): Promise<LondonTimes> {
	const saved = load();
	const times = saved && tonight(saved);
	if (times) {
		// Pick up corrections in the background; the saved copy serves until then.
		if (Date.now() - saved.fetched > REFRESH_AFTER_MS) void download().catch(() => {});
		return times;
	}

	const fresh = tonight(await download());
	if (!fresh) throw new Error('No times for tonight');
	return fresh;
}
