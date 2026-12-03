import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

test('offline release precaches the tuner worker and scopes requests and cache cleanup', async () => {
  const source = await readFile(new URL('../scripts/offline-worker.js', import.meta.url), 'utf8');
  const scope = 'https://example.test/motifetti/';
  const oldCache = 'motifetti-app:' + scope + ':old';
  const unrelatedCache = 'motifetti-app:https://example.test/other/:old';
  const handlers = new Map();
  const staged = new Set();
  let claimed = false;
  const deleted = [];
  const cache = {
    addAll: async requests => requests.forEach(request => staged.add(request.url)),
    match: async url => staged.has(url) ? new Response(url) : undefined
  };
  runInNewContext(source, {
    ASSETS: ['index.html', 'src/modules/tuner/worker.js'],
    RELEASE: 'next',
    self: {
      registration: {scope},
      clients: {claim: async () => { claimed = true; }},
      addEventListener: (type, handler) => handlers.set(type, handler)
    },
    caches: {
      open: async () => cache,
      keys: async () => [oldCache, unrelatedCache],
      delete: async key => deleted.push(key)
    },
    URL, Request,
    fetch: () => { throw new Error('Offline'); }
  });
  let settled;
  handlers.get('install')({waitUntil: promise => { settled = promise; }});
  await settled;
  assert.equal(claimed, false);
  handlers.get('activate')({waitUntil: promise => { settled = promise; }});
  await settled;
  assert.deepEqual(deleted, [oldCache]);
  assert.equal(claimed, true);
  function request(url) {
    let response;
    handlers.get('fetch')({request: new Request(url), respondWith: promise => {response = promise;}});
    return response;
  }
  assert.equal(await (await request(scope)).text(), scope + 'index.html');
  assert.equal(await (await request(scope + 'src/modules/tuner/worker.js')).text(), scope + 'src/modules/tuner/worker.js');
  assert.equal(request(scope + 'private.wav'), undefined);
  assert.equal(request('https://example.test/other/index.html'), undefined);
});
