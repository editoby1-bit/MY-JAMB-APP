// Exercise the real service worker with the network removed after install.
// Node 18+ only. This complements browser checks without starting a server.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = name => fs.readFileSync(path.resolve(__dirname, '..', name));
const html = read('index.html').toString();
const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
assert.equal(ids.length, new Set(ids).size, 'Duplicate HTML id');
for (const [, id] of html.matchAll(/(?:aria-controls|aria-labelledby|for|data-section)="([\w-]+)"/g)) {
  assert(ids.includes(id), 'Missing target ' + id);
}
for (const [, id] of html.matchAll(/<use href="#([\w-]+)"/g)) {
  assert(ids.includes(id), 'Missing inline SVG symbol ' + id);
}
for (const group of ['session', 'mode']) {
  const defaults = html.split('\n').filter(line => line.includes('data-group="' + group + '"') && line.includes('aria-pressed="true"'));
  assert.equal(defaults.length, 1);
  const value = defaults[0].match(/data-value="(\w+)"/)[1];
  const field = group === 'session' ? 'sessionTypeSelect' : 'modeSelect';
  assert(html.includes('id="' + field + '" value="' + value + '"'));
}

async function exercise(base) {
  const listeners = {};
  const stores = new Map();
  const url = input => new URL(input.url || input, base).href;
  let offline = false;
  async function fetch(input) {
    if (offline) throw new Error('Offline');
    const file = url(input).slice(base.length).split('?')[0];
    return new Response(read(file));
  }
  const caches = {
    async open(name) {
      if (stores.has(name)) return stores.get(name);
      const data = new Map();
      const cache = {
        async match(key) { return data.get(url(key))?.clone(); },
        async put(key, res) { data.set(url(key), res); },
        async addAll(keys) {
          for (const key of keys) await this.put(key, await fetch(key));
        }
      };
      stores.set(name, cache);
      return cache;
    }
  };
  const self = {
    location: new URL('sw.js', base),
    addEventListener(type, fn) { listeners[type] = fn; },
    skipWaiting() {}
  };
  vm.runInNewContext(read('sw.js').toString(), {
    self, URL, Request, Response, setTimeout, clearTimeout, AbortController, fetch, caches
  });
  let response;
  listeners.install({ waitUntil(p) { response = p; } });
  await response;
  offline = true;
  const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:css|js|webp|svg)(?:\?[^"]+)?)"/g)]
    .map(m => m[1]).filter(asset => !asset.startsWith('https:'));
  assert(assets.includes('./campus.webp'));
  assert(assets.includes('./mark.svg'));
  for (const asset of ['', 'index.html', 'content-manifest.json', ...assets]) {
    response = null;
    listeners.fetch({
      request: { url: url(asset), method: 'GET', mode: !asset || asset === 'index.html' ? 'navigate' : 'cors' },
      respondWith(p) { response = p; }
    });
    const res = await response;
    assert.equal(res?.status, 200, 'Unavailable offline: ' + asset);
    assert(Buffer.from(await res.arrayBuffer()).equals(read(asset.split('?')[0] || 'index.html')), asset);
  }
  console.log('PASS study desk targets, default selections and cached shell at ' + base);
}
(async () => {
  await exercise('https://example.test/MY-JAMB-APP/');
  await exercise('https://example.test/');
})().catch(err => { console.error(err); process.exitCode = 1; });
