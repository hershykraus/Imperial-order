// Keeps the Imperial catalog on the device: page pictures and product photos load from the phone after the first time.
const C = 'imperial-v1'; // v2: offline
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== C) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const r = e.request; if (r.method !== 'GET') return;
  const u = new URL(r.url); if (u.origin !== location.origin) return;
  const p = u.pathname;
  if (/\/pages\/\d+\.jpg$/.test(p) && u.searchParams.get('v')) { e.respondWith(pageImg(r, u)); return; }
  if (/\/(img|vendor)\//.test(p) || /\/(icon-\d+\.png|manifest\.webmanifest)$/.test(p)) { e.respondWith(stale(r, e)); return; }
  if (r.mode === 'navigate' || p.endsWith('/') || p.endsWith('/index.html')) { e.respondWith(fresh(r)); return; }
});
// catalog pages: the ?v= changes when a page changes, so a saved copy is always right; old versions get dropped
async function pageImg(r, u) {
  const c = await caches.open(C); const hit = await c.match(r, {ignoreVary: true}); if (hit) return hit;
  const res = await fetch(r);
  if (res.ok) { await c.put(r, res.clone()); for (const k of await c.keys()) { const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search) c.delete(k); } }
  return res;
}
// product photos and the scanner: show the saved copy at once, refresh it in the background
async function stale(r, e) {
  const c = await caches.open(C); const hit = await c.match(r, {ignoreVary: true});
  const net = fetch(r).then((res) => { if (res.ok) c.put(r, res.clone()); return res; }).catch(() => hit);
  if (hit) { e.waitUntil(net); return hit; }
  return net;
}
// the page itself: always try for the newest, use the saved copy when there's no internet
async function fresh(r) {
  const c = await caches.open(C);
  const saved = () => c.match(r, {ignoreSearch: true, ignoreVary: true}).then((h) => h || c.match(new URL('./', r.url).href, {ignoreVary: true}));
  // weak service: if the network takes more than 5 seconds, use the saved page
  const net = fetch(r, {cache: 'no-cache'}).then((res) => { if (res.ok) c.put(r, res.clone()); return res; });
  const slow = new Promise((ok) => setTimeout(ok, 5000)).then(saved);
  try { const res = await Promise.race([net, slow.then((h) => h || net)]); if (res) return res; } catch (err) {}
  const hit = await saved(); if (hit) return hit; return net;
}
