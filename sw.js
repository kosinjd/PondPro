// เปิดแอปได้แม้สัญญาณที่บ่อหลุด: ใช้ไฟล์ล่าสุดจากเน็ตก่อน ถ้าไม่ได้จึงใช้ที่เก็บไว้
const CACHE = 'pondpro-1';
const FILES = [
  './', 'index.html', 'styles.css', 'manifest.webmanifest',
  'src/app.js', 'src/logic.js', 'src/store.js', 'src/sample.js',
  'assets/icon.svg', 'assets/icon-180.png',
  ...['thai', 'latin'].flatMap((s) => [400, 600, 700].map((w) => `assets/fonts/bai-jamjuree-${s}-${w}-normal.woff2`)),
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('pondpro-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok) e.waitUntil(cache.put(e.request, res.clone()));
      return res;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
