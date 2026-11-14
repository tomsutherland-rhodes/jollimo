// THE DAY, WITHOUT A SIGNAL.
//
// The moment this app matters most is the moment a venue has no signal: the plan is written, the people are arriving,
// and the phone says nothing. A server-rendered page is useless then, so this worker keeps what it has seen and serves it
// back.
//
// Two strategies, deliberately different:
//
//   * Navigations are NETWORK FIRST, falling back to the cached copy. A stale plan is worse than none when the network is
//     there, and much better than a dinosaur when it is not.
//   * Build assets are CACHE FIRST, because a hashed filename's contents never change. This is what makes the app open
//     instantly and work offline at all.
//
// Writes are never queued. A change made offline is refused, loudly, in the interface: a budget or a task that looks
// saved and is not is the one failure this product cannot afford.

const VERSION = "jollimo-v1";
const SHELL = `${VERSION}-shell`;
const PAGES = `${VERSION}-pages`;

const PRECACHE = ["/", "/offline"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL).then((cache) => cache.addAll(PRECACHE).catch(() => undefined)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  // Never intercept the database or auth: a cached "who am I" is a security bug, not an offline feature.
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(PAGES).then((cache) => cache.put(request, copy)).catch(() => undefined);
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const planPage = await caches.match("/");
          return planPage ?? new Response("You are offline.", { status: 503, headers: { "Content-Type": "text/plain" } });
        }),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icon")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(SHELL).then((cache) => cache.put(request, copy)).catch(() => undefined);
            return response;
          }),
      ),
    );
  }
});
