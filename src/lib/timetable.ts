import type { NightTimes, Timetable } from '@/lib/night';

/** Times of day as HH:MM. Fajr is the morning after Maghrib. */
export interface ClockTimes {
	maghrib: string;
	fajr: string;
	/** Isha start. London only. */
	isha?: string;
}

/** The date `days` away from a YYYY-MM-DD one. */
export function addDays(date: string, days: number): string {
	return new Date(Date.parse(date) + days * 86_400_000).toISOString().slice(0, 10);
}

/** The real moments of the night starting on `date`, reading the times off the device's clock. */
export function clockNight(date: string, { maghrib, fajr, isha }: ClockTimes): NightTimes {
	const [year, month, day] = date.split('-').map(Number);
	const on = (dayOfMonth: number, time: string) => {
		const [hours, minutes] = time.split(':').map(Number);
		return new Date(year, month - 1, dayOfMonth, hours, minutes);
	};

	// The night ends at Fajr the next morning, and began at the Maghrib before that.
	const fajrAt = on(day + 1, fajr);
	const maghribDay = on(day + 1, maghrib) >= fajrAt ? day : day + 1;
	const maghribAt = on(maghribDay, maghrib);

	let ishaAt: Date | undefined;
	if (isha) {
		ishaAt = on(maghribDay, isha);
		if (ishaAt <= maghribAt) ishaAt = on(maghribDay + 1, isha);
	}

	return { maghrib: maghribAt, isha: ishaAt, fajr: fajrAt };
}

/** The same times every day, as manual ones are. */
export function dailyTimetable(times: ClockTimes): Timetable {
	return { nightOf: (date) => clockNight(date, times) };
}
