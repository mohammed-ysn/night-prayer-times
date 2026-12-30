import { formatTime, type PrayerTimes } from '@/lib/time';

export type Phase = 'before' | 'isha' | 'between' | 'last' | 'dawn';

export type MarkKey = 'maghrib' | 'isha' | 'third' | 'half' | 'last' | 'fajr';

export interface Mark {
	key: MarkKey;
	label: string;
	time: Date;
	/** Position along the night, 0 (Maghrib) to 1 (Fajr). */
	pos: number;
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

/** Everything the UI needs to know about where we are in the night. `now` is before its Fajr. */
export function getNight(times: PrayerTimes, now: Date) {
	const start = times.maghribTime.getTime();
	const span = times.fajrTime.getTime() - start;
	const f = Math.min(1, Math.max(0, (now.getTime() - start) / span));
	const at = (time: Date) => (time.getTime() - start) / span;

	// Each step counts down to the next mark.
	const steps: Step[] = [
		{
			// The sky stays at dawn all morning, though the schedule is already tonight's.
			phase: now.getHours() < 12 ? 'dawn' : 'before',
			end: times.maghribTime,
			eyebrow: 'Maghrib in'
		}
	];
	if (times.ishaTime) {
		steps.push({
			phase: 'isha',
			end: times.ishaTime,
			eyebrow: 'ʿIshāʾ begins in'
		});
	}
	steps.push(
		{
			phase: 'isha',
			end: times.endOfIsha,
			eyebrow: 'ʿIshāʾ ends in'
		},
		{
			phase: 'between',
			end: times.lastThird,
			eyebrow: 'Last third begins in'
		},
		{
			phase: 'last',
			end: times.fajrTime,
			eyebrow: 'Fajr in'
		}
	);
	const { phase, end: target, eyebrow } = steps.find((s) => now < s.end)!;
	const caption = `at ${formatTime(target)}`;

	const base: Mark[] = [{ key: 'maghrib', label: 'Maghrib', time: times.maghribTime, pos: 0 }];
	if (times.ishaTime) {
		base.push({
			key: 'isha',
			label: 'ʿIshāʾ starts',
			time: times.ishaTime,
			pos: at(times.ishaTime)
		});
	}
	base.push(
		{
			key: 'third',
			label: 'ʿIshāʾ ends (⅓)',
			time: times.endOfIshaThird,
			pos: at(times.endOfIshaThird),
			secondary: true
		},
		{ key: 'half', label: 'ʿIshāʾ ends', time: times.endOfIsha, pos: at(times.endOfIsha) },
		{ key: 'last', label: 'Last third', time: times.lastThird, pos: at(times.lastThird) },
		{ key: 'fajr', label: 'Fajr', time: times.fajrTime, pos: 1 }
	);
	const nextKey = base.find((m) => !m.secondary && now < m.time)?.key;
	const marks = base.map((m) => ({ ...m, next: m.key === nextKey }));

	// Where Isha's two windows sit along the night. Choice: start to ½. Permissible: to Fajr.
	const windows = {
		/** Undefined when Isha's start isn't known, as with manual times. */
		start: times.ishaTime ? at(times.ishaTime) : undefined,
		half: at(times.endOfIsha)
	};

	return {
		phase,
		f,
		/** The day this night is named for: its Maghrib's. */
		date: times.maghribTime,
		eyebrow,
		target,
		caption,
		marks,
		windows,
		inNight: phase !== 'before' && phase !== 'dawn'
	};
}

export type Night = ReturnType<typeof getNight>;
