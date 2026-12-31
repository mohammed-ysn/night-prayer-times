/** What a clock in `timeZone` (the device's, if omitted) reads at a moment. */
export function readClock(moment: Date, timeZone?: string) {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone,
		year: 'numeric',
		month: 'numeric',
		day: 'numeric',
		hour: 'numeric',
		minute: 'numeric',
		hourCycle: 'h23'
	}).formatToParts(moment);
	const read = (type: Intl.DateTimeFormatPartTypes) =>
		Number(parts.find((p) => p.type === type)?.value);
	return {
		year: read('year'),
		month: read('month'),
		day: read('day'),
		hours: read('hour'),
		minutes: read('minute')
	};
}

/** "Thu 31 Dec". */
export function formatDate(date: Date, timeZone?: string): string {
	return new Intl.DateTimeFormat('en-GB', {
		timeZone,
		weekday: 'short',
		day: 'numeric',
		month: 'short'
	}).format(date);
}

/** "4:04 PM". */
export function formatTime(date: Date, timeZone?: string): string {
	const { hours, minutes } = readClock(date, timeZone);
	const period = hours >= 12 ? 'PM' : 'AM';
	const displayHour = hours % 12 || 12;
	return `${displayHour}:${minutes.toString().padStart(2, '0')} ${period}`;
}

export function getRelativeTime(target: Date, current: Date): string {
	const diffMs = target.getTime() - current.getTime();
	const absDiffMs = Math.abs(diffMs);

	const hours = Math.floor(absDiffMs / (1000 * 60 * 60));
	const minutes = Math.floor((absDiffMs % (1000 * 60 * 60)) / (1000 * 60));
	const seconds = Math.floor((absDiffMs % (1000 * 60)) / 1000);

	const timeStr =
		hours > 0 ? `${hours}h ${minutes}m` : minutes >= 10 ? `${minutes}m` : `${minutes}m ${seconds}s`;

	return diffMs > 0 ? `in ${timeStr}` : `${timeStr} ago`;
}

/** H:MM:SS countdown, clamped at zero. */
export function formatCountdown(ms: number): string {
	const total = Math.max(0, Math.floor(ms / 1000));
	const h = Math.floor(total / 3600);
	const m = Math.floor((total % 3600) / 60)
		.toString()
		.padStart(2, '0');
	const s = (total % 60).toString().padStart(2, '0');
	return `${h}:${m}:${s}`;
}

/** "16 Nov, 9:53 pm" for an ISO timestamp. */
export function formatSavedDate(iso: string): string {
	return new Date(iso).toLocaleDateString('en-GB', {
		day: 'numeric',
		month: 'short',
		hour: 'numeric',
		minute: '2-digit',
		hour12: true
	});
}
