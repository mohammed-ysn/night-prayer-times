import { useEffect } from 'react';
import { ManualForm } from '@/components/manual-form';
import { Skyline } from '@/components/skyline';
import { SourceToggle } from '@/components/source-toggle';
import { Button } from '@/components/ui/button';
import { useNow } from '@/hooks/use-now';
import { getNight } from '@/lib/night';
import { formatDate } from '@/lib/time';
import { useActiveSource, useActiveTimetable, usePrayerStore } from '@/stores/prayer-store';

export function App() {
	const now = useNow();
	const source = useActiveSource();
	// Idle counts: it's the moment before the first fetch starts.
	const fetching = usePrayerStore((s) => s.fetchState === 'idle' || s.fetchState === 'loading');
	const timetable = useActiveTimetable();

	useEffect(() => {
		const fetchLondon = () => void usePrayerStore.getState().fetchLondon();
		// An installed app can stay open for days, so check again each time it's brought back.
		const refresh = () => document.hidden || fetchLondon();
		fetchLondon();
		document.addEventListener('visibilitychange', refresh);
		return () => document.removeEventListener('visibilitychange', refresh);
	}, []);

	const night = timetable ? getNight(timetable, now) : null;

	const loading = source === 'london' && !night && fetching;
	const status = source === 'manual' ? 'Enter Maghrib and Fajr below' : undefined;

	return (
		<main>
			<h1 className="sr-only">Night Prayer Times</h1>
			<Skyline
				night={night}
				now={now}
				loading={loading}
				status={status}
				header={
					<header className="relative z-4 flex items-center justify-between pt-[calc(env(safe-area-inset-top)+20px)] pr-5 pl-6 text-[11px] font-medium tracking-[0.1em] text-white/60 uppercase">
						<span>
							<span className="max-[359px]:hidden">Tonight · </span>
							{night?.date ?? formatDate(now)}
						</span>
						<SourceToggle />
					</header>
				}
			/>

			<div className="bg-[#03040c]">
				<div className="mx-auto flex max-w-120 flex-col gap-7 px-6 pt-7 pb-[calc(env(safe-area-inset-bottom)+40px)] text-sm leading-normal">
					{source === 'manual' && <ManualForm />}

					<footer className="-my-2.5 flex items-center gap-1 text-muted-foreground">
						<Button
							variant="link"
							size="sm"
							className="h-auto px-0 py-2.5 text-muted-foreground"
							asChild
						>
							<a
								href="https://github.com/mohammed-ysn/night-prayer-times/issues"
								target="_blank"
								rel="noopener noreferrer"
							>
								Report a bug
							</a>
						</Button>
						<span aria-hidden="true">·</span>
						<Button
							variant="link"
							size="sm"
							className="h-auto px-0 py-2.5 text-muted-foreground"
							asChild
						>
							<a href="mailto:mohammedysn15@gmail.com">Email</a>
						</Button>
					</footer>
				</div>
			</div>
		</main>
	);
}
