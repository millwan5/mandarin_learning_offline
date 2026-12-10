/* Service worker: precache everything, serve cache-first.
 * To ship an update: change any file, then bump CACHE_VERSION. */
const CACHE_VERSION = "v34";
const CACHE_NAME = "mandarin-practice-" + CACHE_VERSION;
// The dictionary is large, so it has its own cache that survives app updates.
// Change DICT_CACHE only when dict.txt or sentences.txt changes.
const DICT_CACHE = "mandarin-dict-1";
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
  "./choices.js",
  "./sounds/success.mp3",
  "./sounds/error.mp3",
  "./sounds/complete.mp3",
  "./sounds/achievement.mp3",
  "./sounds/snap.mp3",
  "./sounds/swipe.mp3",
  "./sounds/press.mp3",
  "./sounds/open.mp3",
  "./sounds/close.mp3",
  "./sounds/toggle-on.mp3",
  "./sounds/toggle-off.mp3",
  "./sounds/start.mp3",
  "./sounds/level-up.mp3",
  "./sounds/forward.mp3",
  "./sounds/back.mp3",
  "./manifest.json",
  "./icons/app-180.png",
  "./icons/app-192.png",
  "./icons/app-512.png",
  "./icons/app-mask-512.png"
];

const BIG = ["dict.txt", "sentences.txt"];
function fetchBig(name) {
  return caches.open(DICT_CACHE).then((cache) =>
    cache.match("./" + name).then((hit) => hit || fetch(new Request("./" + name, { cache: "reload" })).then((res) => {
      if (res.ok) cache.put("./" + name, res.clone());
      return res;
    }))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(PRECACHE.map((u) => new Request(u, { cache: "reload" })))
    // the dictionary and sentences download in the background; the app installs even if that fails
    ).then(() => Promise.all(BIG.map((n) => fetchBig(n).catch(() => {}))))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => (k.startsWith("mandarin-practice-") && k !== CACHE_NAME) || (k.startsWith("mandarin-dict-") && k !== DICT_CACHE)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || new URL(req.url).origin !== self.location.origin) return;
  const big = BIG.find((n) => new URL(req.url).pathname.endsWith("/" + n));
  if (big) {
    event.respondWith(fetchBig(big).catch(() => new Response("Offline", { status: 503, statusText: "Offline" })));
    return;
  }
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
