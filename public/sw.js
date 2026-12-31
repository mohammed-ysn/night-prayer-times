// The app no longer uses a service worker. A browser that has the old one keeps running it until
// this replaces it, deletes its saved files and unregisters. Removing this file would not do that.

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
	event.waitUntil(
		caches
			.keys()
			.then((names) =>
				// Only our own: the origin is shared with any other site hosted alongside.
				Promise.all(
					names.filter((name) => name.startsWith('night-prayer-')).map((name) => caches.delete(name))
				)
			)
			.then(() => self.registration.unregister())
	);
});
