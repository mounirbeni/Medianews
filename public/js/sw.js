/* MBNNEWS service worker: offline reading of visited pages + fast static assets */
'use strict';
var VERSION = 'v4';
var PAGES = 'mbn-pages-' + VERSION;
var ASSETS = 'mbn-assets-' + VERSION;
var PRECACHE = ['/offline', '/saved', '/fonts/kufi/arabic-400.css', '/fonts/kufi/arabic-700.css', '/fonts/naskh/arabic-400.css', '/fonts/naskh/arabic-700.css'];

// Pre-cache the offline/saved pages and the exact (versioned) CSS/JS/icons they reference
self.addEventListener('install', function (e) {
  e.waitUntil(Promise.all([caches.open(PAGES), caches.open(ASSETS)]).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) {
      return fetch(u, { credentials: 'omit' }).then(function (res) {
        if (!res.ok) return null;
        var isPage = u === '/offline' || u === '/saved';
        if (!isPage) return c[1].put(u, res);
        return res.clone().text().then(function (html) {
          var refs = html.match(/\/(static|fonts)\/[^"' )]+/g) || [];
          return Promise.all([c[0].put(u, res)].concat(refs.map(function (r) { return c[1].add(r.replace(/&amp;/g, '&')).catch(function () {}); })));
        });
      }).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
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

// Breaking news notifications
self.addEventListener('push', function (e) {
  var d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'MBNNEWS', {
    body: d.body || '', tag: d.tag || 'mbn', renotify: true, lang: 'ar', dir: 'rtl',
    icon: '/static/img/icons/icon-192.png', badge: '/static/img/icons/icon-192.png', data: { url: d.url || '/' },
  }));
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = new URL((e.notification.data && e.notification.data.url) || '/', self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) if (list[i].url === target && 'focus' in list[i]) return list[i].focus();
    return self.clients.openWindow(target);
  }));
});
