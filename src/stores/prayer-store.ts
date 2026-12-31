import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { fetchLondonTimetable } from '@/lib/api';
import type { Timetable } from '@/lib/night';
import { dailyTimetable } from '@/lib/timetable';

const MAX_AGE_DAYS = 30;

export type Source = 'london' | 'manual';
export type FetchState = 'idle' | 'loading' | 'ok' | 'error';

export interface ManualTimes {
	maghrib: string;
	fajr: string;
}

interface PrayerState {
	/** Which source the person prefers. Persisted. */
	source: Source;
	/** Manually entered times. Persisted. */
	manual: ManualTimes;
	/** When a manual time was last changed (ISO). Persisted. */
	savedDate: string | null;
	/** Whether the ? beside the countdown has been opened. Persisted. */
	helpSeen: boolean;
	london: Timetable | null;
	fetchState: FetchState;
	chooseSource: (source: Source) => void;
	markHelpSeen: () => void;
	setManualTime: (key: keyof ManualTimes, value: string) => void;
	fetchLondon: () => Promise<void>;
}

export const usePrayerStore = create<PrayerState>()(
	persist(
		(set, get) => ({
			source: 'london',
			manual: { maghrib: '', fajr: '' },
			savedDate: null,
			helpSeen: false,
			london: null,
			fetchState: 'idle',

			chooseSource: (source) => {
				set({ source });
				// Retries a failure, and catches a night that rolled over meanwhile. Cached, so cheap.
				if (source === 'london') void get().fetchLondon();
			},

			markHelpSeen: () => set({ helpSeen: true }),

			setManualTime: (key, value) =>
				set((s) => ({
					manual: { ...s.manual, [key]: value },
					savedDate: value ? new Date().toISOString() : s.savedDate
				})),

			fetchLondon: async () => {
				const { fetchState, london } = get();
				if (fetchState === 'loading') return;
				set({ fetchState: 'loading' });
				try {
					set({ london: await fetchLondonTimetable(), fetchState: 'ok' });
				} catch {
					// A failed refresh keeps what's already on screen.
					set({ fetchState: london ? 'ok' : 'error' });
				}
			}
		}),
		{
			name: 'night-prayer',
			version: 1,
			partialize: ({ source, manual, savedDate, helpSeen }) => ({
				source,
				manual,
				savedDate,
				helpSeen
			}),
			// Manual times go stale: drop them after 30 days.
			merge: (persisted, current) => {
				const saved = persisted as Partial<PrayerState> | undefined;
				const age = saved?.savedDate
					? (Date.now() - new Date(saved.savedDate).getTime()) / 86_400_000
					: 0;
				const merged = { ...current, ...saved };
				if (age <= MAX_AGE_DAYS) return merged;
				return { ...merged, manual: current.manual, savedDate: null };
			}
		}
	)
);

/** If London times can't be fetched we fall back to manual, without changing the saved preference. */
export function useActiveSource(): Source {
	const source = usePrayerStore((s) => s.source);
	const failed = usePrayerStore((s) => s.fetchState === 'error');
	return failed ? 'manual' : source;
}

/** The timetable to show, or null until there is one. */
export function useActiveTimetable(): Timetable | null {
	const source = useActiveSource();
	const london = usePrayerStore((s) => s.london);
	const manual = usePrayerStore((s) => s.manual);
	if (source === 'london') return london;
	return manual.maghrib && manual.fajr ? dailyTimetable(manual) : null;
}
