/* Service worker: precache everything, serve cache-first.
 * To ship an update: change any file, then bump CACHE_VERSION. */
const CACHE_VERSION = "v72";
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
  "./fighters.js",
  "./sprites/cat.png",
  "./sprites/rivals.png",
  "./sprites/fx.png",
  "./phrases.js",
  "./words.js",
  "./patterns.js",
  "./dialogues.js",
  "./glosses.js",
  "./choices.js",
  "./related.js",
  "./sounds/punch.mp3",
  "./sounds/punch2.mp3",
  "./sounds/swing.mp3",
  "./sounds/slice.mp3",
  "./sounds/beam.mp3",
  "./sounds/fire.mp3",
  "./sounds/thud.mp3",
  "./sounds/clang.mp3",
  "./sounds/parry.mp3",
  "./sounds/warn.mp3",
  "./sounds/ok.mp3",
  "./sounds/bad.mp3",
  "./sounds/done.mp3",
  "./sounds/goal.mp3",
  "./sounds/perfect.mp3",
  "./sounds/pair.mp3",
  "./sounds/flip.mp3",
  "./sounds/tap.mp3",
  "./sounds/pick.mp3",
  "./sounds/open.mp3",
  "./sounds/close.mp3",
  "./sounds/on.mp3",
  "./sounds/off.mp3",
  "./sounds/start.mp3",
  "./sounds/stage.mp3",
  "./sounds/over.mp3",
  "./sounds/next.mp3",
  "./sounds/prev.mp3",
  "./sounds/pet.mp3",
  "./manifest.json",
  "./icons/app-180.png",
  "./icons/app-180-dark.png",
  "./icons/app-192-dark.png",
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
