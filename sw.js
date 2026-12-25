// ANBROS Production Records Suite — Offline PWA Service Worker
const CACHE_NAME = "anbros-suite-v8";

const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.json",
  "./assets/icon.svg",
  "./css/styles.css?v=8",
  "./js/forms-config.js?v=8",
  "./js/pdf-engine.js?v=8",
  "./js/app.js?v=8",
  "./config/settings.json",
  "https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js",
  "./templates/FLUSH%20OUT%20RECORD.pdf",
  "./templates/CHANGE%20OVER%20RECORD.pdf",
  "./templates/Production%20Raw%20Material%20Balance%20Record.pdf",
  "./templates/Rejected%20Raw%20Material%20Record.pdf",
  "./templates/ANBP_PROD_F027%20Production%20Batch%20Record%20(Line%201)%20(Rev%2003).pdf",
  "./templates/On%20Hold%20Rejected%20Finished%20Product%20Record%20template.pdf",
  "./templates/ANBP_PROD_F019%20Overtails%20Record%20(Rev%2004).pdf"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(
        CORE_ASSETS.map((url) =>
          cache.add(url.startsWith("http") ? url : new Request(url, { cache: "reload" }))
        )
      )
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Never intercept GitHub API pushes
  if (url.hostname === "api.github.com") return;

  // Cache-first only for pinned immutable pdf-lib CDN version
  if (url.hostname === "unpkg.com") {
    event.respondWith(
      caches.match(req).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res && (res.ok || res.type === "opaque")) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first (revalidating HTTP cache) for all app files, settings.json, and PDF templates
  // so updates always appear immediately online without clearing cache, with full offline fallback
  const freshReq = url.origin === self.location.origin
    ? new Request(req.url, { cache: "no-cache" })
    : req;

  event.respondWith(
    fetch(freshReq)
      .then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          const cacheKey = url.pathname.includes("/templates/") || url.pathname.endsWith("/settings.json")
            ? new Request(url.origin + url.pathname)
            : req;
          caches.open(CACHE_NAME).then((c) => c.put(cacheKey, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
