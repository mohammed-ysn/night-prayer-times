import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

/** The store as it loads for someone who last edited their manual times `days` ago. */
async function loadAfter(days: number) {
	const state = {
		source: 'manual',
		manual: { maghrib: '18:00', fajr: '06:00' },
		savedDate: new Date(Date.now() - days * 86_400_000).toISOString(),
		helpSeen: true
	};
	const localStorage = {
		getItem: () => JSON.stringify({ state, version: 1 }),
		setItem: () => {},
		removeItem: () => {}
	};
	// zustand reaches storage through `window`.
	vi.stubGlobal('window', { localStorage });
	// The store reads storage as it's created, so create it afresh.
	vi.resetModules();
	const { usePrayerStore } = await import('@/stores/prayer-store');
	return usePrayerStore.getState();
}

describe('saved settings', () => {
	beforeEach(() => vi.useFakeTimers({ now: new Date('2027-03-01T12:00:00Z') }));

	afterEach(() => {
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});

	test('keeps manual times for 30 days', async () => {
		expect(await loadAfter(29)).toMatchObject({
			manual: { maghrib: '18:00', fajr: '06:00' }
		});
	});

	test('drops only the manual times after that', async () => {
		expect(await loadAfter(31)).toMatchObject({
			source: 'manual',
			helpSeen: true,
			manual: { maghrib: '', fajr: '' },
			savedDate: null
		});
	});
});
