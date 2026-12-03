const RELEASE = "704853f9392f2ccaf5a4";
const ASSETS = ["favicon.svg","icons/motifetti-180.png","icons/motifetti-192.png","icons/motifetti-512.png","index.html","manifest.webmanifest","src/app/app.js","src/art/hero.svg","src/art/metronome.svg","src/art/tuner.svg","src/core/audio.js","src/formats/registry.js","src/modules/metronome/index.js","src/modules/metronome/playlist.js","src/modules/metronome/rhythm.js","src/modules/metronome/scheduler.js","src/modules/metronome/style.css","src/modules/tuner/index.js","src/modules/tuner/pitch.js","src/modules/tuner/tuner.css","src/modules/tuner/worker.js","src/music/model/score.js","src/styles/base.css"];
// The build inserts the release hash and bundled file list below.
const files = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
const shell = new URL('./index.html', self.registration.scope).href;
const cachePrefix = 'motifetti-app:' + self.registration.scope + ':';
const cacheName = cachePrefix + RELEASE;

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...files].map(url => new Request(url, {cache: 'reload'})));
  })());
  // Let the browser activate after the previous release's tabs close.
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const previous = (await caches.keys()).filter(name => name.startsWith(cachePrefix) && name !== cacheName);
    await Promise.all(previous.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = event.request.url;
  const home = url === self.registration.scope || url === shell;
  if (!home && !files.has(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(home ? shell : url)) ?? fetch(event.request);
  })());
});
