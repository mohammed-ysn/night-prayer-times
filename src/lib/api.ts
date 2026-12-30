const KEY = '2a99f189-6e3b-4015-8fb8-ff277642561d';
const BASE = 'https://www.londonprayertimes.com/api/times/';

const LONDON_TZ = 'Europe/London';

/** YYYY-MM-DD in London, some hours from now (en-CA formats as ISO). */
function londonDate(offsetHours = 0): string {
	const d = new Date(Date.now() + offsetHours * 3_600_000);
	return new Intl.DateTimeFormat('en-CA', { timeZone: LONDON_TZ }).format(d);
}

export interface LondonTimes {
	maghrib: string;
	fajr: string;
	isha?: string;
}

export async function fetchLondonTimes(): Promise<LondonTimes> {
	// A night belongs to the day it began until noon the next, matching calculateTimes.
	const tonight = londonDate(-12);

	// Return cached values if already fetched for this night
	if (localStorage.getItem('apiDate') === tonight) {
		const m = localStorage.getItem('apiMaghrib');
		const f = localStorage.getItem('apiFajr');
		const i = localStorage.getItem('apiIsha');
		if (m && f && i) return { maghrib: m, fajr: f, isha: i };
	}

	const params = `format=json&key=${KEY}&24hours=true`;

	const get = (date: string) => fetch(`${BASE}?${params}&date=${date}`);
	const [eveningRes, tomorrowRes] = await Promise.all([get(tonight), get(londonDate(12))]);
	// The API drops past years, so on the morning of 1 January use that day's Maghrib instead.
	const todayRes = eveningRes.status === 404 ? await get(londonDate()) : eveningRes;

	if (!todayRes.ok || !tomorrowRes.ok) throw new Error('API error');

	const todayData = await todayRes.json();
	const tomorrowData = await tomorrowRes.json();

	const m: string = todayData.magrib || todayData.maghrib;
	const f: string = tomorrowData.fajr;
	const i: string | undefined = todayData.isha || undefined;

	if (!m || !f) throw new Error('Unexpected response format');

	localStorage.setItem('apiDate', tonight);
	localStorage.setItem('apiMaghrib', m);
	localStorage.setItem('apiFajr', f);
	if (i) localStorage.setItem('apiIsha', i);
	else localStorage.removeItem('apiIsha');

	return { maghrib: m, fajr: f, isha: i };
}

export function getCachedLondonTimes(): LondonTimes | null {
	const m = localStorage.getItem('apiMaghrib');
	const f = localStorage.getItem('apiFajr');
	const i = localStorage.getItem('apiIsha') ?? undefined;
	return m && f ? { maghrib: m, fajr: f, isha: i } : null;
}
