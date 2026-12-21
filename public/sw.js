// Service worker Ider: simpan berkas aplikasi supaya bisa dibuka tanpa sinyal.
// Naikkan VERSI setiap kali ingin memaksa pembaruan cache.
const VERSI = 'ider-v5';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(['./', './index.html', './manifest.webmanifest', './icon-192.png'])));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSI).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // tile peta dan server AI tidak di-cache
  // Halaman: coba jaringan dulu supaya versi baru cepat sampai, cadangan dari cache.
  if (req.mode === 'navigate') {
    // Hanya halaman aplikasi yang disimpan sebagai index.html; halaman lain (privasi, ketentuan) jangan menimpanya.
    const halamanApp = /\/(index\.html)?$/.test(url.pathname);
    e.respondWith(fetch(req).then((r) => { if (halamanApp && r.ok) caches.open(VERSI).then((c) => c.put('./index.html', r.clone())); return r; })
      .catch(() => caches.match(halamanApp ? './index.html' : req).then((hit) => hit || caches.match('./index.html'))));
    return;
  }
  // Berkas aset (nama berhash): cache dulu.
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) caches.open(VERSI).then((c) => c.put(req, r.clone())); return r; })));
});
