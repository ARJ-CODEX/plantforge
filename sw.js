/* PlantForge offline cache. Copyright (c) A.R.J. All rights reserved. */
"use strict";
const CACHE = "plantforge-v10";
const ASSETS = ["./", "index.html", "arj-home.webp", "arj-donate.webp", "style.css", "core.js", "guide.js", "app.js",
  "manifest.webmanifest", "locale-en.js", "icon.svg", "icon-192.png", "icon-512.png",
  "icon-maskable-512.png", "apple-touch-icon.png", "favicon.ico"];
self.addEventListener("install", (event) => {
  /* Cache each asset independently: one missing file (for example a binary
     icon dropped by a packaging step) must not fail the whole install and
     silently disable offline support. */
  event.waitUntil(caches.open(CACHE)
    .then((c) => Promise.allSettled(ASSETS.map((a) => c.add(a))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (event.request.mode === "navigate") {
    /* Network-first for pages so updates arrive; cache is the offline fallback. */
    event.respondWith(fetch(event.request)
      .then((res) => {
        /* Never overwrite the good offline page with an error response. */
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("index.html", copy));
        }
        return res;
      })
      .catch(() => caches.match("index.html").then((hit) => hit || caches.match("./"))));
    return;
  }
  /* Stale-while-revalidate for static assets. */
  event.respondWith(caches.match(event.request).then((hit) => {
    const refresh = fetch(event.request).then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(event.request, copy));
      }
      return res;
    }).catch(() => hit);
    return hit || refresh;
  }));
});
