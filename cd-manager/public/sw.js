const STATIC_CACHE = "smart-cd-static-v1";
const STATIC_PATH_PREFIXES = ["/_next/static/", "/icons/"];
const STATIC_FILES = new Set(["/manifest.webmanifest"]);
const MAX_STATIC_ENTRIES = 120;

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== STATIC_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const isStatic =
    STATIC_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    STATIC_FILES.has(url.pathname);
  if (!isStatic) return;

  event.respondWith(
    caches.open(STATIC_CACHE).then(async (cache) => {
      const cached = await cache.match(request);
      if (cached) return cached;

      const response = await fetch(request);
      if (response.ok) {
        await cache.put(request, response.clone());

        // Static chunk names change on every deployment. Keep the cache
        // bounded so old builds do not accumulate indefinitely.
        const keys = await cache.keys();
        if (keys.length > MAX_STATIC_ENTRIES) {
          await Promise.all(
            keys
              .slice(0, keys.length - MAX_STATIC_ENTRIES)
              .map((key) => cache.delete(key)),
          );
        }
      }
      return response;
    }),
  );
});
