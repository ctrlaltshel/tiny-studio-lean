// Offline cache. Paths are relative so it works under /tiny-studio-lean/ on GitHub Pages.
// Several apps share the ctrlaltshel.github.io origin (and its Cache Storage), so every cache this app
// makes starts with PREFIX, and activation only ever deletes this app's own old caches.
const PREFIX = 'tiny-studio-lean-';
const CACHE = `${PREFIX}v2`;
const FILES = [
  './',
  './index.html',
  './styles.css',
  './manifest.webmanifest',
  './assets/icon.svg',
  './src/app.js',
  './src/audio.js',
  './src/content.js',
  './src/engine.js',
  './src/game.js',
  './src/render.js',
  './src/speech.js',
  './src/state.js',
  './src/storage.js',
  './src/testers.js',
  './src/ui.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Network first so updates arrive; fall back to the cache when offline.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
  );
});
