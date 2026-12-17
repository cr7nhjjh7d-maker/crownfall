/* Service Worker — 창작 게임 허브 (허브 문서·아이콘만 캐시 · 외부 요청 0)
   게임 폴더(crownfall/ stack-omok/ shift-link/)는 각 게임의 sw.js 가 따로 담당한다. */
'use strict';
var VERSION = 'games-hub-v2-20261217-og1';
var SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png',
  './icons/icon-512.png', './icons/apple-touch-icon.png', './og-image.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return Promise.all(SHELL.map(function (u) {
      return c.add(new Request(u, { cache: 'reload' })).catch(function () {});
    }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) {
      return k.indexOf('games-hub-') === 0 && k !== VERSION;
    }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (!req || req.method !== 'GET') return;
  var url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  var root = new URL('./', self.location.href).pathname;   /* '/crownfall/' */
  var rest = url.pathname.indexOf(root) === 0 ? url.pathname.slice(root.length) : null;
  if (rest === null) return;

  if (req.mode === 'navigate') {
    /* 허브 문서만 다룬다 — 게임 화면은 각 게임의 서비스워커에 맡긴다 */
    if (url.pathname !== root && url.pathname !== root + 'index.html') return;
    e.respondWith(fetch(req).then(function (r) {
      if (r && r.ok) { var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put('./index.html', cp); }); }
      return r;
    }).catch(function () {
      return caches.match('./index.html').then(function (m) { return m || caches.match('./'); });
    }));
    return;
  }
  if (SHELL.indexOf('./' + rest) < 0) return;
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(function (cached) {
    var net = fetch(req).then(function (r) {
      if (r && r.ok) { var cp = r.clone(); caches.open(VERSION).then(function (c) { c.put(req, cp); }); }
      return r;
    }).catch(function () { return cached; });
    return cached || net;
  }));
});
