/* ZK Ajanda: hızlı ve internetsiz açılış. Sayfa önce bilgisayardaki kopyadan açılır (şifre ekranı hemen gelir),
   aynı anda internetten yeni sürüme bakılır; yeni sürüm varsa kopya yenilenir ve sayfaya haber verilir. */
const CACHE = 'zk-ajanda-v4';   /* sürüm değişince eski saklanan kopyalar silinir */
const FILES = ['./', './index.html', './hesap.html', './manifest.webmanifest', './icon.png'];
const XLSX_URL = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
const tell = async (f) => { for (const c of await self.clients.matchAll({ type: 'window' })) c.postMessage({ t: 'zk-yeni', f }); };
async function fromNet(req, key, c) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 15000);
  try { const r = await fetch(req, { signal: ctl.signal, cache: 'no-cache' }); clearTimeout(t); if (r.ok) await c.put(key, r.clone()); return r; }
  catch { clearTimeout(t); return null; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.href === XLSX_URL) { e.respondWith(caches.open(CACHE).then(async c => (await c.match(XLSX_URL)) || fetch(e.request).then(r => { c.put(XLSX_URL, r.clone()); return r; }))); return; }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;   // Google'a giden istekler olduğu gibi geçer
  const isHesap = u.pathname.endsWith('/hesap.html'), isPage = e.request.mode === 'navigate' || isHesap || u.pathname.endsWith('/index.html') || u.pathname.endsWith('/');
  const key = isPage ? (isHesap ? './hesap.html' : './index.html') : e.request;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    /* sürüm kontrolü gibi "taze olsun" istekleri: önce internet */
    if (!isPage || e.request.cache === 'no-store' || e.request.cache === 'reload') {
      const r = await fromNet(e.request, key, c);
      return r || (await c.match(key, { ignoreSearch: true })) || Response.error();
    }
    const old = await c.match(key, { ignoreSearch: true });
    if (!old) { const r = await fromNet(e.request, key, c); return r || (await c.match('./index.html')) || Response.error(); }
    const oldTxt = old.clone().text();
    e.waitUntil((async () => {
      const r = await fromNet(e.request, key, c); if (!r) return;
      const [a, b] = await Promise.all([oldTxt, r.clone().text()]);
      if (a !== b) await tell(isHesap ? 'hesap' : 'index');
    })());
    return old;
  })());
});
