// Service worker: the app shell works offline, and recaps already read stay readable offline.
// Bump VERSION whenever app files change, so phones pick up the new version.
const VERSION = "trackr-v20";
const SHELL_CACHE = `${VERSION}-shell`;
const DATA_CACHE = "trackr-data"; // kept across versions: saved recaps

const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./js/app.js",
  "./js/config.js",
  "./js/data.js",
  "./js/ui.js",
  "./js/sheet.js",
  "./js/fx.js",
  "./js/backup.js",
  "./features/newsletter/view.js",
  "./features/habits/structure.js",
  "./features/habits/store.js",
  "./features/habits/view.js",
  "./features/tasks/store.js",
  "./features/tasks/view.js",
  "./features/tasks/celebrate.js",
  "./features/calendar/store.js",
  "./features/calendar/view.js",
  "./fonts/atkinson-400.woff2",
  "./fonts/atkinson-700.woff2",
  "./fonts/literata-var.woff2",
  "./fonts/chakra-petch-600.woff2",
  "./icons/icon-192.png",
  "./icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  // cache: "reload" skips the browser's HTTP cache (GitHub Pages lets it keep files for
  // 10 minutes), so a new version never saves old copies of the app files.
  const fresh = SHELL.map((path) => new Request(path, { cache: "reload" }));
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(fresh)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== SHELL_CACHE && key !== DATA_CACHE).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Recaps: always try the network first (fresh news), fall back to the saved copy offline.
  if (url.origin === "https://api.github.com" || url.pathname.includes("/data/")) {
    event.respondWith(networkFirst(request));
    return;
  }
  // App files: answer from the cache instantly.
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then((cached) => cached || fetch(request)),
    );
  }
});

async function networkFirst(request) {
  const cache = await caches.open(DATA_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch (err) {
    const cached = await cache.match(request, { ignoreVary: true });
    if (cached) return cached;
    throw err;
  }
}
