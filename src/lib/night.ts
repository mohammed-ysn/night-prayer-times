import { formatDate, formatTime, readClock } from '@/lib/time';
import { addDays } from '@/lib/timetable';

/** The real moments that fix one night. */
export interface NightTimes {
	maghrib: Date;
	/** When Isha begins, if known. */
	isha?: Date;
	fajr: Date;
}

/** Where a night's times come from. */
export interface Timetable {
	/** The zone whose clock labels, dates and noon go by. Omitted: the device's. */
	timeZone?: string;
	/** The night starting on `date` (YYYY-MM-DD), or null if it isn't known. */
	nightOf(date: string): NightTimes | null;
}

export type Phase = 'before' | 'isha' | 'between' | 'last' | 'dawn';

export type MarkKey = 'maghrib' | 'isha' | 'third' | 'half' | 'last' | 'fajr';

export interface Mark {
	key: MarkKey;
	label: string;
	time: Date;
	/** `time` as shown on screen. */
	clock: string;
	/** Position along the night, 0 (Maghrib) to 1 (Fajr). */
	pos: number;
	passed: boolean;
	/** The mark the countdown is running to. */
	next?: boolean;
	/** Shown as a small tick with no label, and never the countdown target. */
	secondary?: boolean;
}

interface Step {
	/** Sky phase while this step is running. */
	phase: Phase;
	end: Date;
	eyebrow: string;
}

/** The night in progress or, once its Fajr has passed, the coming one. */
function findTonight(timetable: Timetable, now: Date): NightTimes | null {
	// Any clock's date is within a day of UTC's, and tonight began on that date or the one before.
	const utcDate = now.toISOString().slice(0, 10);
	for (let offset = -2; offset <= 1; offset++) {
		const night = timetable.nightOf(addDays(utcDate, offset));
		if (night && now < night.fajr) return night;
	}
	return null;
}

/** Everything the UI needs to know about tonight, or null if the timetable doesn't reach it. */
export function getNight(timetable: Timetable, now: Date) {
	const tonight = findTonight(timetable, now);
	if (!tonight) return null;

	const { timeZone } = timetable;
	const { maghrib, fajr } = tonight;
	const start = maghrib.getTime();
	const span = fajr.getTime() - start;
	const f = Math.min(1, Math.max(0, (now.getTime() - start) / span));
	const at = (time: Date) => (time.getTime() - start) / span;
	const after = (share: number) => new Date(start + span * share);

	const endOfIshaThird = after(1 / 3);
	const endOfIsha = after(0.5);
	const lastThird = after(2 / 3);
	// Isha's start only counts if it falls before Isha ends.
	const isha = tonight.isha && tonight.isha < endOfIsha ? tonight.isha : undefined;

	// Each step counts down to the next mark.
	const steps: Step[] = [
		{
			// The sky stays at dawn all morning, though the schedule is already tonight's.
			phase: readClock(now, timeZone).hours < 12 ? 'dawn' : 'before',
			end: maghrib,
			eyebrow: 'Maghrib in'
		}
	];
	if (isha) {
		steps.push({
			phase: 'isha',
			end: isha,
			eyebrow: 'ʿIshāʾ begins in'
		});
	}
	steps.push(
		{
			phase: 'isha',
			end: endOfIsha,
			eyebrow: 'ʿIshāʾ ends in'
		},
		{
			phase: 'between',
			end: lastThird,
			eyebrow: 'Last third begins in'
		},
		{
			phase: 'last',
			end: fajr,
			eyebrow: 'Fajr in'
		}
	);
	const { phase, end: target, eyebrow } = steps.find((s) => now < s.end)!;
	const caption = `at ${formatTime(target, timeZone)}`;

	const base: Pick<Mark, 'key' | 'label' | 'time' | 'pos' | 'secondary'>[] = [
		{ key: 'maghrib', label: 'Maghrib', time: maghrib, pos: 0 }
	];
	if (isha) {
		base.push({ key: 'isha', label: 'ʿIshāʾ starts', time: isha, pos: at(isha) });
	}
	base.push(
		{
			key: 'third',
			label: 'ʿIshāʾ ends (⅓)',
			time: endOfIshaThird,
			pos: at(endOfIshaThird),
			secondary: true
		},
		{ key: 'half', label: 'ʿIshāʾ ends', time: endOfIsha, pos: at(endOfIsha) },
		{ key: 'last', label: 'Last third', time: lastThird, pos: at(lastThird) },
		{ key: 'fajr', label: 'Fajr', time: fajr, pos: 1 }
	);
	// Isha can start after the first third, so put the marks back in the night's order.
	base.sort((a, b) => a.pos - b.pos);
	const nextKey = base.find((m) => !m.secondary && now < m.time)?.key;
	const marks: Mark[] = base.map((m) => ({
		...m,
		clock: formatTime(m.time, timeZone),
		passed: now >= m.time,
		next: m.key === nextKey
	}));

	// Where Isha's two windows sit along the night. Choice: start to ½. Permissible: to Fajr.
	const windows = {
		/** Undefined when Isha's start isn't known, as with manual times. */
		start: isha ? at(isha) : undefined,
		half: at(endOfIsha)
	};

	return {
		phase,
		f,
		/** The day this night is named for: its Maghrib's. */
		date: formatDate(maghrib, timeZone),
		eyebrow,
		target,
		caption,
		marks,
		windows,
		inNight: phase !== 'before' && phase !== 'dawn'
	};
}

export type Night = NonNullable<ReturnType<typeof getNight>>;
