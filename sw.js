const RELEASE = "58055a2ac8453c98936f";
const ASSETS = ["assets/Bravura-CEAu5fi8.woff2","assets/analysis-worker-DhnujjSE.js","assets/audio-CIISi6Dz.js","assets/dm-sans-RbQjuyZ0.woff2","assets/index-BnovDf7D.js","assets/index-DyjC0ps7.css","assets/instrument-serif-CwvVGij3.woff2","assets/metronome-CETntyv4.js","assets/midi-BePWr5f7.js","assets/midi-file-D6pTY_6D.js","assets/model-DJsmBjg3.js","assets/notation--i4knMde.js","assets/pitch-Cd2-RoE1.js","assets/practice-GDZvj37h.js","assets/rolldown-runtime-DK3Fl9T5.js","assets/tab-chv6sTFi.js","assets/tuner-DxSue_Kf.js","assets/worker-fSqde9so.js","favicon.svg","icons/motifetti-180.png","icons/motifetti-192.png","icons/motifetti-512.png","index.html","licenses/Apache-2.0.txt","licenses/Bravura-OFL.txt","licenses/DM-Sans-OFL.txt","licenses/Instrument-Serif-OFL.txt","licenses/SONiVOX-NOTICE.txt","licenses/SONiVOX-SOURCE.md","licenses/alphaTab-Bravura-OFL.txt","licenses/alphaTab-MPL-2.0.txt","licenses/fflate.txt","licenses/midi-file.txt","manifest.webmanifest","sounds/guitar/acoustic.wav","sounds/guitar/bass.wav","sounds/guitar/clean.wav","sounds/guitar/drive.wav","sounds/guitar/nylon.wav","vendor/alphatab/alphaTab.core.min.mjs","vendor/alphatab/alphaTab.min.mjs","vendor/alphatab/alphaTab.worker.min.mjs","vendor/alphatab/alphaTab.worklet.min.mjs","vendor/alphatab/font/Bravura.woff2","vendor/alphatab/sonivox.sf2"];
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
  const requestUrl = new URL(event.request.url);
  requestUrl.hash = '';
  const url = requestUrl.href;
  const home = url === self.registration.scope || url === shell;
  if (!home && !files.has(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return (await cache.match(home ? shell : url)) ?? fetch(event.request);
  })());
});
