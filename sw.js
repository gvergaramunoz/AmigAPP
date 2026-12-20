const CACHE_NAME = "amigapp-v1";
const ASSETS = [
  "/AmigAPP/",
  "/AmigAPP/index.html",
  "/AmigAPP/css/theme.css",
  "/AmigAPP/css/styles.css",
  "/AmigAPP/css/print.css",
  "/AmigAPP/js/app.js",
  "/AmigAPP/js/firebase.js",
  "/AmigAPP/js/state.js",
  "/AmigAPP/js/charts.js",
  "/AmigAPP/js/report.js",
  "/AmigAPP/manifest.json",
  "/AmigAPP/icons/icon-192.png",
  "/AmigAPP/icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  // No cachear peticiones a Firebase ni CDN externos para evitar problemas de Auth/Firestore
  if (!event.request.url.startsWith(self.location.origin)) return;

  event.respondWith(
    fetch(event.request)
      .then((res) => {
        const clone = res.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});