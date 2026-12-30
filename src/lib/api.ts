const KEY = '2a99f189-6e3b-4015-8fb8-ff277642561d';
const BASE = 'https://www.londonprayertimes.com/api/times/';

const LONDON_TZ = 'Europe/London';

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

/** Times for the night in progress or, once today's Fajr has passed, the one coming. */
export async function fetchLondonTimes(): Promise<LondonTimes> {
	const { date: today, time } = londonNow();

	// The cache is keyed by the night's Maghrib date. Yesterday's night lasts until its Fajr.
	const cached = localStorage.getItem('apiDate');
	const m = localStorage.getItem('apiMaghrib');
	const f = localStorage.getItem('apiFajr');
	const i = localStorage.getItem('apiIsha');
	if (m && f && i && (cached === today || (cached === addDays(today, -1) && time < f))) {
		return { maghrib: m, fajr: f, isha: i };
	}

	const params = `format=json&key=${KEY}&24hours=true`;
	const get = (date: string) => fetch(`${BASE}?${params}&date=${date}`);
	const read = async (res: Response) => {
		if (!res.ok) throw new Error('API error');
		return res.json();
	};

	const todayData = await read(await get(today));
	// Today's Fajr decides which night we're in. Read the clock again: the request may have spanned it.
	const lastNight = londonNow().time < todayData.fajr;

	let evening = todayData;
	let morning = todayData;
	if (lastNight) {
		const res = await get(addDays(today, -1));
		// The API drops past years, so on 1 January today's Maghrib stands in.
		if (res.status !== 404) evening = await read(res);
	} else {
		morning = await read(await get(addDays(today, 1)));
	}

	const maghrib: string = evening.magrib || evening.maghrib;
	const fajr: string = morning.fajr;
	const isha: string | undefined = evening.isha || undefined;

	if (!maghrib || !fajr) throw new Error('Unexpected response format');

	localStorage.setItem('apiDate', lastNight ? addDays(today, -1) : today);
	localStorage.setItem('apiMaghrib', maghrib);
	localStorage.setItem('apiFajr', fajr);
	if (isha) localStorage.setItem('apiIsha', isha);
	else localStorage.removeItem('apiIsha');

	return { maghrib, fajr, isha };
}

export function getCachedLondonTimes(): LondonTimes | null {
	const m = localStorage.getItem('apiMaghrib');
	const f = localStorage.getItem('apiFajr');
	const i = localStorage.getItem('apiIsha') ?? undefined;
	return m && f ? { maghrib: m, fajr: f, isha: i } : null;
}
