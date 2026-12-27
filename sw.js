// 程式檔：先試網路，離線時用快取。寵物資料由 IndexedDB 保存，不經這裡。
const CACHE = 'app-v15';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'ui.js', 'icon.js', 'theme.js', 'views/skill.js', 'views/monster.js', 'views/box.js', 'views/weapon.js', 'views/team.js', 'picking.js', 'portrait.js', 'core/team.js', 'core/ocr.js', 'core/pdc.js', 'vendor/zxing/reader/index.js', 'vendor/zxing/share.js', 'vendor/zxing/zxing_reader.wasm', 'core/glyphs.js', 'views/parts.js', 'views/guide.js', 'core/data.js', 'core/skills.js', 'core/match.js', 'core/search.js', 'core/leader.js', 'core/guide.js', 'core/awakenings.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('app-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
