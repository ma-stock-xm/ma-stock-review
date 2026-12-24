/* 均线择时 PWA Service Worker
 * 策略：代码与数据一律「网络优先」，仅在离线时回缓存，保证每次打开都是最新版。
 * 缓存名递增（v11）可强制清理旧版缓存，避免改版后用户仍看到旧界面。
 */
var CACHE = 'ma-stock-v12';
var CORE = [
  './',
  './index.html',
  './css/style.css',
  './js/app.js',
  './manifest.webmanifest'
];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(CORE).catch(function () {}); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) { return k !== CACHE ? caches.delete(k) : null; }));
    }).then(function () { return self.clients.claim(); })
  );
});

// 所有同源 GET 一律网络优先，成功后写缓存；离线回缓存。
// 不再区分数据/静态资源，确保代码改版后用户下次打开即可看到最新界面与数据。
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    fetch(req).then(function (res) {
      if (res && res.status === 200) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (r) {
        return r || (req.mode === 'navigate' ? caches.match('./index.html') : null);
      });
    })
  );
});
