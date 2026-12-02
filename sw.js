// 모바일 요금제 비교 — 오프라인용 서비스 워커
// 화면(index.html)과 요금제 데이터(data/plans.js)는 인터넷이 되면 항상 새로 받고,
// 안 되면 마지막으로 받아 둔 것으로 열어요. 아이콘 같은 나머지 파일은 저장본을 먼저 써요.
const CACHE = 'mpc-v1';
const CORE = [
  './',
  'index.html',
  'data/plans.js',
  'manifest.webmanifest',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
  'icons/favicon-64.png'
];
const FRESH_TIMEOUT_MS = 5000;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(CORE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => null))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mpc-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function isFreshFirst(req, url) {
  return req.mode === 'navigate' || /\/data\/plans\.js(on)?$/.test(url.pathname) || /\/(index\.html)?$/.test(url.pathname);
}

async function freshFirst(req) {
  const cache = await caches.open(CACHE);
  const key = req.mode === 'navigate' ? new Request(new URL('./', self.registration.scope).href) : req;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FRESH_TIMEOUT_MS);
    const res = await fetch(req, { cache: 'no-store', signal: ctrl.signal });
    clearTimeout(timer);
    if (res && res.ok) cache.put(key, res.clone());
    return res;
  } catch (err) {
    const hit = (await cache.match(key, { ignoreSearch: true })) || (await cache.match(req, { ignoreSearch: true }));
    if (hit) return hit;
    throw err;
  }
}

async function savedFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req, { ignoreSearch: true });
  const update = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await update) || fetch(req);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(isFreshFirst(req, url) ? freshFirst(req) : savedFirst(req));
});
