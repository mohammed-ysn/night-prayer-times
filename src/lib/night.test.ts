import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { fetchLondonTimetable } from '@/lib/api';
import { getNight, type Timetable } from '@/lib/night';
import { dailyTimetable, type ClockTimes } from '@/lib/timetable';

/** A moment: local to the device (London's zone unless stubbed), or UTC if it ends in Z. */
const at = (local: string) => new Date(local);

/** What the screen shows of a night. */
function shown(timetable: Timetable, local: string) {
	const night = getNight(timetable, at(local));
	if (!night) throw new Error('No night');
	return {
		date: night.marks[0].time.toLocaleDateString('en-CA', { timeZone: timetable.timeZone }),
		phase: night.phase,
		inNight: night.inNight,
		eyebrow: night.eyebrow,
		caption: night.caption,
		f: night.f,
		windows: night.windows,
		next: night.marks.find((m) => m.next)?.key,
		passed: night.marks.filter((m) => m.passed).map((m) => m.key),
		marks: Object.fromEntries(night.marks.map((m) => [m.key, m.clock]))
	};
}

/** The night for times that repeat daily, as manual ones do. */
function nightFrom(times: ClockTimes, local: string) {
	return shown(dailyTimetable(times), local);
}

/** One day's Maghrib, Isha and Fajr. */
type Days = Record<string, [maghrib: string, isha: string, fajr: string]>;

/** The night for a saved London timetable. */
async function londonNight(days: Days, local: string) {
	vi.setSystemTime(at(local));
	localStorage.setItem('londonTimetable', JSON.stringify({ days, fetched: Date.now() }));
	return shown(await fetchLondonTimetable(), local);
}

describe('manual times', () => {
	// A twelve hour night, so ⅓, ½ and ⅔ fall on the hour.
	const times = { maghrib: '18:00', fajr: '06:00' };

	test('shows the coming night before Maghrib', () => {
		expect(nightFrom(times, '2027-01-10T15:00:00')).toEqual({
			date: '2027-01-10',
			phase: 'before',
			inNight: false,
			eyebrow: 'Maghrib in',
			caption: 'at 6:00 PM',
			f: 0,
			windows: { start: undefined, half: 0.5 },
			next: 'maghrib',
			passed: [],
			marks: {
				maghrib: '6:00 PM',
				third: '10:00 PM',
				half: '12:00 AM',
				last: '2:00 AM',
				fajr: '6:00 AM'
			}
		});
	});

	// ⅓ is a secondary mark, so it is never the next one.
	test.each([
		['2027-01-10T18:00:00', 'isha', 'ʿIshāʾ ends in', 'half'],
		['2027-01-10T22:00:00', 'isha', 'ʿIshāʾ ends in', 'half'],
		['2027-01-11T00:00:00', 'between', 'Last third begins in', 'last'],
		['2027-01-11T02:00:00', 'last', 'Fajr in', 'fajr'],
		['2027-01-11T05:59:59', 'last', 'Fajr in', 'fajr']
	])('at %s the phase is %s', (now, phase, eyebrow, next) => {
		expect(nightFrom(times, now)).toMatchObject({ phase, eyebrow, next, inNight: true });
	});

	test('keeps the date of its Maghrib after midnight', () => {
		expect(nightFrom(times, '2027-01-11T01:00:00')).toMatchObject({
			date: '2027-01-10',
			f: 7 / 12,
			passed: ['maghrib', 'third', 'half']
		});
	});

	test('moves to the coming night at Fajr, with the sky at dawn until noon', () => {
		expect(nightFrom(times, '2027-01-11T06:00:00')).toMatchObject({
			date: '2027-01-11',
			phase: 'dawn',
			inNight: false,
			next: 'maghrib',
			passed: []
		});
		expect(nightFrom(times, '2027-01-11T11:59:59').phase).toBe('dawn');
		expect(nightFrom(times, '2027-01-11T12:00:00').phase).toBe('before');
	});

	test('measures the night in real time when the clocks go forward', () => {
		const night = nightFrom({ maghrib: '18:00', fajr: '04:00' }, '2027-03-27T20:00:00');
		expect(night.marks).toEqual({
			maghrib: '6:00 PM',
			third: '9:00 PM',
			half: '10:30 PM',
			last: '12:00 AM',
			fajr: '4:00 AM'
		});
	});
});

test('names the night for the date of its Maghrib', () => {
	const timetable = dailyTimetable({ maghrib: '18:00', fajr: '06:00' });
	expect(getNight(timetable, at('2027-01-11T01:00:00'))?.date).toBe('Sun 10 Jan');
});

describe('Isha start', () => {
	const times = { maghrib: '18:00', fajr: '06:00', isha: '19:30' };

	test('is counted down to before the end of Isha', () => {
		expect(nightFrom(times, '2027-01-10T19:00:00')).toMatchObject({
			phase: 'isha',
			eyebrow: 'ʿIshāʾ begins in',
			caption: 'at 7:30 PM',
			next: 'isha',
			windows: { start: 0.125, half: 0.5 }
		});
		expect(nightFrom(times, '2027-01-10T19:30:00')).toMatchObject({
			eyebrow: 'ʿIshāʾ ends in',
			next: 'half'
		});
	});

	test('is shown between the first third and halfway, with the marks still in order', () => {
		const night = nightFrom({ ...times, isha: '23:00' }, '2027-01-10T19:00:00');
		expect(Object.keys(night.marks)).toEqual(['maghrib', 'third', 'isha', 'half', 'last', 'fajr']);
		expect(night.next).toBe('isha');
	});

	test('is left out when it falls after halfway', () => {
		const night = nightFrom({ ...times, isha: '00:30' }, '2027-01-10T19:00:00');
		expect(night.marks).not.toHaveProperty('isha');
		expect(night.windows.start).toBeUndefined();
	});
});

// A device abroad must show the same night as one in London.
describe.each(['Europe/London', 'Asia/Dubai', 'Pacific/Auckland', 'America/Los_Angeles'])(
	'London timetable on a device in %s',
	(deviceZone) => {
		const days: Days = {
			'2026-12-30': ['16:00', '17:50', '06:20'],
			'2026-12-31': ['16:04', '17:54', '06:25'],
			'2027-01-01': ['16:05', '17:55', '06:26'],
			'2027-01-02': ['16:06', '17:56', '06:27']
		};

		beforeEach(() => {
			vi.stubEnv('TZ', deviceZone);
			vi.useFakeTimers();
			const saved = new Map<string, string>();
			vi.stubGlobal('localStorage', {
				getItem: (key: string) => saved.get(key) ?? null,
				setItem: (key: string, value: string) => saved.set(key, value),
				removeItem: (key: string) => saved.delete(key)
			});
			vi.stubGlobal('fetch', () => Promise.reject(new Error('Unexpected fetch')));
		});

		afterEach(() => {
			vi.useRealTimers();
			vi.unstubAllGlobals();
			vi.unstubAllEnvs();
		});

		test('takes Maghrib from the evening and Fajr from the morning after', async () => {
			expect(await londonNight(days, '2026-12-31T20:00:00Z')).toMatchObject({
				date: '2026-12-31',
				marks: { maghrib: '4:04 PM', isha: '5:54 PM', fajr: '6:26 AM' }
			});
		});

		test('stays on the night in progress until its Fajr', async () => {
			expect(await londonNight(days, '2027-01-01T06:25:59Z')).toMatchObject({
				date: '2026-12-31',
				marks: { maghrib: '4:04 PM', fajr: '6:26 AM' }
			});
		});

		// The next Fajr is a minute later here, which once put the new times back on the old night.
		test('moves to the coming night at Fajr', async () => {
			expect(await londonNight(days, '2027-01-01T06:26:00Z')).toMatchObject({
				date: '2027-01-01',
				marks: { maghrib: '4:05 PM', fajr: '6:27 AM' }
			});
		});

		test('carries on to later nights without fetching again', async () => {
			await londonNight(days, '2026-12-31T20:00:00Z');
			const timetable = await fetchLondonTimetable();
			expect(shown(timetable, '2027-01-01T20:00:00Z').date).toBe('2027-01-01');
			// The last Fajr it knows of.
			expect(getNight(timetable, at('2027-01-02T06:27:00Z'))).toBeNull();
		});

		test("uses the morning's Maghrib if the evening's was never saved", async () => {
			const { '2027-01-01': first, '2027-01-02': second } = days;
			const night = await londonNight(
				{ '2027-01-01': first, '2027-01-02': second },
				'2027-01-01T03:00:00Z'
			);
			expect(night).toMatchObject({
				date: '2026-12-31',
				marks: { maghrib: '4:05 PM', fajr: '6:26 AM' }
			});
		});

		test('fails when no timetable reaches the coming Fajr', async () => {
			vi.stubGlobal('fetch', async () => ({
				ok: true,
				json: async () => ({
					times: { '2027-01-02': { magrib: '16:06', isha: '17:56', fajr: '06:27' } }
				})
			}));
			await expect(
				londonNight({ '2027-01-02': days['2027-01-02'] }, '2027-01-02T20:00:00Z')
			).rejects.toThrow('No times for tonight');
		});

		test('counts down to the moment it happens in London', async () => {
			await londonNight(days, '2026-12-31T12:00:00Z');
			const night = getNight(await fetchLondonTimetable(), at('2026-12-31T12:00:00Z'));
			expect(night?.target.toISOString()).toBe('2026-12-31T16:04:00.000Z');
			expect(night?.date).toBe('Thu 31 Dec');
		});

		test("keeps the sky at dawn until London's noon", async () => {
			expect((await londonNight(days, '2026-12-31T11:59:59Z')).phase).toBe('dawn');
			expect((await londonNight(days, '2026-12-31T12:00:00Z')).phase).toBe('before');
		});

		test('reads the timetable in British Summer Time', async () => {
			const summer: Days = {
				'2027-07-01': ['21:20', '23:10', '02:40'],
				'2027-07-02': ['21:19', '23:09', '02:41']
			};
			await londonNight(summer, '2027-07-01T19:00:00Z');
			const night = getNight(await fetchLondonTimetable(), at('2027-07-01T19:00:00Z'));
			expect(night?.target.toISOString()).toBe('2027-07-01T20:20:00.000Z');
			expect(night?.caption).toBe('at 9:20 PM');
		});
	}
);
