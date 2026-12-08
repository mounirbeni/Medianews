/* MBNNEWS service worker: offline reading of visited pages + fast static assets */
'use strict';
var VERSION = 'v1';
var PAGES = 'mbn-pages-' + VERSION;
var ASSETS = 'mbn-assets-' + VERSION;
var PRECACHE = ['/offline', '/static/css/site.css', '/static/js/site.js', '/static/img/favicon.svg', '/static/img/icons/icon-192.png',
  '/fonts/kufi/arabic-400.css', '/fonts/kufi/arabic-700.css', '/fonts/naskh/arabic-400.css', '/fonts/naskh/arabic-700.css'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(ASSETS).then(function (c) { return c.addAll(PRECACHE); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf(VERSION) === -1; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function trim(name, max) {
  caches.open(name).then(function (c) {
    c.keys().then(function (keys) { if (keys.length > max) c.delete(keys[0]).then(function () { trim(name, max); }); });
  });
}

function cacheable(res) {
  if (!res || res.status !== 200 || res.type !== 'basic') return false;
  var cc = res.headers.get('Cache-Control') || '';
  return cc.indexOf('no-store') === -1 && cc.indexOf('private') === -1;
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (/^\/(admin|newsletter)(\/|$)/.test(url.pathname) || url.pathname === '/sw.js') return;

  // Pages: network first, fall back to the last copy, then to the offline page
  if (req.mode === 'navigate' || (req.headers.get('accept') || '').indexOf('text/html') !== -1) {
    e.respondWith(fetch(req).then(function (res) {
      if (cacheable(res)) {
        var copy = res.clone();
        caches.open(PAGES).then(function (c) { c.put(req, copy); trim(PAGES, 60); });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match('/offline'); });
    }));
    return;
  }

  // Static files, fonts and uploaded media: cache first, refresh in the background
  if (/^\/(static|fonts|uploads)\//.test(url.pathname) && !req.headers.get('range')) {
    e.respondWith(caches.match(req).then(function (hit) {
      var net = fetch(req).then(function (res) {
        if (cacheable(res)) { var copy = res.clone(); caches.open(ASSETS).then(function (c) { c.put(req, copy); trim(ASSETS, 250); }); }
        return res;
      }).catch(function () { return hit; });
      return hit || net;
    }));
  }
});
