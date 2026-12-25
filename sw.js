// Service worker for Riley. Two jobs:
// 1. Open instantly, with or without signal (issue #10): the app's own files are kept on the device and served from there.
//    A new version downloads in the background and waits until the person taps "Update available" (or next opens the app).
//    No stale-cache traps: every file must match the hash below before a version is accepted, so a device never mixes versions.
// 2. Show the reminders sent by scripts/reminders (issue #4).
// SHELL is written by scripts/stamp-version.sh. Don't edit it by hand.
/* SHELL:START */
const STAMP = "fe5c4c14", VERSION = "3ddf78cd";
const SHELL = {
  "index.html": "4e509fa751bb58b5",
  "app.js": "5667cf8024aebb72",
  "store.js": "d68c50b6eb4a5ce7",
  "config.js": "ca56e531b39762e6",
  "coach.js": "23b768962a2238bf",
  "photos.js": "b481d81d41494f81",
  "planner.js": "ebdbb63f66675bf4",
  "prefs.js": "830ee2259f321263",
  "routine.js": "61056124777ec1ca",
  "poo.js": "1532c2ad465a9326",
  "cues.js": "17a4e826d910e415",
  "food.js": "799ce2cb948f6aef",
  "day.js": "de626073f200e614",
  "share.js": "8725113d75c587a5",
  "manifest.json": "5a2d11f8e844aced",
  "icon-192.png": "e25cefaf70ecce06",
  "icon-512.png": "1fcd81134d1cd128",
  "logo.png": "0f554a9b98a13c08",
};
/* SHELL:END */
const FIREBASE = "10.12.2";   // must match V in store.js
const LIBS = ["app", "auth", "firestore", "messaging"].map((n) => `https://www.gstatic.com/firebasejs/${FIREBASE}/firebase-${n}.js`);
const CACHE = "riley-shell-" + VERSION, LIB_CACHE = "riley-lib-" + FIREBASE;
const shellCaches = async () => (await caches.keys()).filter((k) => k.startsWith("riley-shell-"));
const hashOf = async (buf) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buf)), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 16);

// Fetch one file and check it. A mismatch means the host is still publishing: fail, and the browser tries again later.
async function keep(cache, name) {
  const res = await fetch(new Request(`${name}?h=${SHELL[name]}`, { cache: "no-cache" }));
  if (!res.ok) throw new Error(`${name}: ${res.status}`);
  if ((await hashOf(await res.clone().arrayBuffer())) !== SHELL[name]) throw new Error(`${name} is not the expected version yet`);
  await cache.put(name, res);
}
self.addEventListener("install", (e) => e.waitUntil((async () => {
  const first = !(await shellCaches()).length, cache = await caches.open(CACHE);
  try { await Promise.all(Object.keys(SHELL).map((n) => keep(cache, n))); }
  catch (err) { await caches.delete(CACHE); throw err; }
  const lib = await caches.open(LIB_CACHE);   // nice to have now; otherwise they are kept the first time they're used
  await Promise.all(LIBS.map(async (u) => { if (!(await lib.match(u))) await lib.add(u).catch(() => {}); }));
  if (first) self.skipWaiting();   // nothing older to replace
})()));
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (/^riley-(shell|lib)-/.test(k) && k !== CACHE && k !== LIB_CACHE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener("message", (e) => { if (e.data === "update") self.skipWaiting(); });

self.addEventListener("fetch", (event) => {
  const req = event.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  if (LIBS.includes(req.url)) return event.respondWith(fromCache(LIB_CACHE, req.url, req, true));
  const base = new URL(self.registration.scope);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return;   // Firestore, sign-in: always the network
  const name = url.pathname.slice(base.pathname.length) || "index.html", v = url.searchParams.get("v");
  if (!Object.hasOwn(SHELL, name) || (v && v !== STAMP)) return;   // not ours, or a different version: the network
  event.respondWith(fromCache(CACHE, name, req, false));
});
async function fromCache(cacheName, key, req, save) {
  const cache = await caches.open(cacheName), hit = await cache.match(key);
  if (hit) return hit;
  const res = await fetch(req);
  if (save && res.ok) cache.put(key, res.clone());
  return res;
}

self.addEventListener("push", (event) => {
  let p = {}; try { p = event.data ? event.data.json() : {}; } catch {}
  const d = p.data || p.notification || p;                  // FCM wraps our data message as { data: { … } }
  event.waitUntil(self.registration.showNotification(d.title || "Riley", {
    body: d.body || "", tag: d.tag || "riley", icon: "icon-192.png", badge: "icon-192.png", data: { url: d.url || "./" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "./", self.registration.scope).href;
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((wins) => {
    const w = wins.find((c) => c.url.startsWith(self.registration.scope));
    return w ? w.focus() : self.clients.openWindow(url);
  }));
});
