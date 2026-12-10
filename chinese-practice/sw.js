/* Service worker: precache everything, serve cache-first.
 * To ship an update: change any file, then bump CACHE_VERSION. */
const CACHE_VERSION = "v19";
const CACHE_NAME = "mandarin-practice-" + CACHE_VERSION;
const PRECACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./mascot.js",
  "./phrases.js",
  "./words.js",
  "./patterns.js",
  "./dialogues.js",
  "./glosses.js",
  "./manifest.json",
  "./icons/app-180.png",
  "./icons/app-192.png",
  "./icons/app-512.png",
  "./icons/app-mask-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mandarin-practice-") && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") {
        const shell = await cache.match("./index.html");
        if (shell) return shell;
      }
      try {
        return await fetch(req);
      } catch (e) {
        return new Response("Offline", { status: 503, statusText: "Offline" });
      }
    })
  );
});
