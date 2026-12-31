import type { NightTimes, Timetable } from '@/lib/night';
import { readClock } from '@/lib/time';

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

/**
 * The moment a clock in `timeZone` (the device's, if omitted) reads the given time. A day past the
 * end of the month rolls over into the next.
 */
function momentAt(year: number, month: number, day: number, time: string, timeZone?: string): Date {
	const [hours, minutes] = time.split(':').map(Number);
	if (!timeZone) return new Date(year, month - 1, day, hours, minutes);

	const wanted = Date.UTC(year, month - 1, day, hours, minutes);
	const offsetAt = (instant: number) => {
		const c = readClock(new Date(instant), timeZone);
		return Date.UTC(c.year, c.month - 1, c.day, c.hours, c.minutes) - instant;
	};
	// The offset at the first guess is right unless the clocks changed in between, so ask twice.
	return new Date(wanted - offsetAt(wanted - offsetAt(wanted)));
}

/** The real moments of the night starting on `date`, going by the clock in `timeZone`. */
export function clockNight(
	date: string,
	{ maghrib, fajr, isha }: ClockTimes,
	timeZone?: string
): NightTimes {
	const [year, month, day] = date.split('-').map(Number);
	const on = (dayOfMonth: number, time: string) =>
		momentAt(year, month, dayOfMonth, time, timeZone);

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
