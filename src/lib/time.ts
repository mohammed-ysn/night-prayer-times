const dateFormat = new Intl.DateTimeFormat('en-GB', {
	weekday: 'short',
	day: 'numeric',
	month: 'short'
});

/** "Thu 31 Dec". */
export function formatDate(date: Date): string {
	return dateFormat.format(date);
}

export function formatTime(date: Date): string {
	const hours = date.getHours();
	const minutes = date.getMinutes().toString().padStart(2, '0');
	const period = hours >= 12 ? 'PM' : 'AM';
	const displayHour = hours % 12 || 12;
	return `${displayHour}:${minutes} ${period}`;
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
