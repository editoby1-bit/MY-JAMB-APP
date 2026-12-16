// Cache only the app shell at install. Subject packages are saved by
// content-loader.js after integrity checks; keep them across shell updates.
const CACHE = 'jamb-app-v28-integration-163';
const PREVIOUS_SHELL_CACHE = 'jamb-app-v27-seamless-news-20261215';
const SHELL_RELEASE = 'integration-163';
const CONTENT_CACHE = 'jamb-content-v1';
const FONT_CACHE = 'jamb-fonts-v1';

async function network(request) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(request, { signal: controller.signal });
    // Keep slow response bodies bounded too.
    return new Response(await response.arrayBuffer(), { status: response.status, statusText: response.statusText, headers: response.headers });
  } finally { clearTimeout(timer); }
}
// The index and main script must come from the same release. Do not publish
// an offline index until every referenced shell asset is ready.
function shellAssets(html) {
  if (!html.includes('<meta name="jamb-shell-release" content="'+SHELL_RELEASE+'"')) throw new Error('Shell release mismatch');
  const base = new URL('./', self.location);
  const urls = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css)(?:[?#][^"]*)?)"/g)]
    .map(m => new URL(m[1],base)).filter(url => url.origin===base.origin && url.pathname.startsWith(base.pathname));
  const main = urls.filter(url=>url.pathname===new URL('app.js',base).pathname);
  if (main.length!==1 || main[0].searchParams.get('v')!==SHELL_RELEASE) throw new Error('Main script version mismatch');
  return {main:main[0].href,files:[...new Set([...urls.map(url=>url.href),...['content-manifest.json','better-scores-wordmark.png','better-scores-reading-room.webp','subjects.png'].map(file=>new URL(file,base).href)])]};
}
async function prepareShell(storage, html, installing) {
  const assets=shellAssets(html);
  const missing=[];
  for (const file of assets.files) if (installing || !await storage.match(file)) missing.push(file);
  if (missing.includes(assets.main)) {
    const response=await network(new Request(assets.main,{cache:'reload'}));
    if(!response.ok || !(await response.clone().text()).includes("const JAMB_SHELL_RELEASE = '"+SHELL_RELEASE+"';")) throw new Error('Main script release mismatch');
    await storage.put(assets.main,response);
  } else {
    const response=await storage.match(assets.main);
    if(!response || !(await response.text()).includes("const JAMB_SHELL_RELEASE = '"+SHELL_RELEASE+"';")) throw new Error('Cached main script release mismatch');
  }
  const rest=missing.filter(file=>file!==assets.main);
  if(rest.length) await storage.addAll(rest.map(file=>new Request(file,{cache:'reload'})));
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const storage = await caches.open(CACHE);
    const response = await network(new Request(new URL('./index.html', self.location), { cache: 'reload' }));
    if (!response.ok) throw new Error('Shell unavailable');
    const html = await response.clone().text();
    await prepareShell(storage,html,true);
    await storage.put('./index.html', response);
    await storage.put('./', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    // No skipWaiting: permit activation only after old controlled tabs close.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    // Retain downloaded subjects, but discard obsolete shell bundles so an
    // older offline index/app script cannot keep the previous topic order.
    const names = await caches.keys();
    // The v1 cache can contain papers that content-loader.js still migrates.
    await Promise.all(names.filter(name =>
      name.startsWith('jamb-app-') && name !== CACHE && name !== PREVIOUS_SHELL_CACHE && name !== 'jamb-app-v1'
    ).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith((async () => {
      const storage = await caches.open(FONT_CACHE);
      const hit = await storage.match(req);
      if (hit) return hit;
      const response = await fetch(req);
      if (response.ok || response.type === 'opaque') {
        await storage.put(req, response.clone()).catch(() => {});
        const keys = await storage.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - 48)).map(key => storage.delete(key)));
      }
      return response;
    })());
    return;
  }
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  // The shell must be network-first. A cached index.html can otherwise
  // continue referencing an old app.js even after a newer deployment.
  if (req.mode === 'navigate' && (url.pathname === new URL('./', self.location).pathname || url.pathname === new URL('./index.html', self.location).pathname)) {
    event.respondWith((async () => {
      const storage = await caches.open(CACHE);
      try {
        const fresh = await network(new Request(req, { cache: 'no-cache' }));
        if (!fresh.ok) throw new Error('Shell unavailable');
        await prepareShell(storage,await fresh.clone().text(),false);
        await storage.put('./index.html', fresh.clone()).catch(() => {});
        await storage.put('./', fresh.clone()).catch(() => {});
        return fresh;
      } catch (_) {
        return await storage.match('./index.html') || await storage.match('./') ||
          new Response('Reconnect to load the latest app.', { status: 503 });
      }
    })());
    return;
  }
  // The Key Points preview is a large standalone review page. Do not apply
  // the app shell's 8-second body timeout or substitute index.html for it.
  // A slow preview navigation must not silently open the main app instead.
  const chemistryPreview = url.pathname.endsWith('/chemistry-key-points-batches-1-3.html');
  if (req.mode === 'navigate' && (chemistryPreview || url.pathname.endsWith('/key-points-review-v2.html'))) {
    event.respondWith((async () => {
      const storage = await caches.open(CACHE);
      const canonical = new Request(url.origin + url.pathname);
      const deepLink = url.searchParams.has('batch') || url.searchParams.has('lesson');
      async function fetchPreview(request) {
        try {
          const response = await fetch(request);
          if (!response.ok || new URL(response.url).pathname !== url.pathname) return null;
          await storage.put(chemistryPreview || !deepLink ? canonical : req, response.clone()).catch(() => {});
          return response;
        } catch (_) {
          return null;
        }
      }

      const fresh = await fetchPreview(new Request(req, { cache: 'no-cache' }));
      if (fresh) return fresh;
      if (url.search) {
        const retry = await fetchPreview(new Request(canonical, { cache: 'reload' }));
        if (retry) return retry;
      }

      // A legacy cache may contain the dashboard under a preview address.
      // Only reuse a saved page that contains the preview's lesson picker.
      const cacheKeys = chemistryPreview || !deepLink ? [canonical, req] : [req];
      for (const key of cacheKeys) {
        const cached = await storage.match(key);
        if (!cached) continue;
        const markup = await cached.clone().text();
        const complete = !chemistryPreview || markup.includes('chemistry-titration');
        if (complete && markup.includes('id="lessonSelect"')) return cached;
      }
      return new Response('Key Points preview is temporarily unreachable. Check your connection and retry.', {
        status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })());
    return;
  }
  event.respondWith((async () => {
    const storage = await caches.open(CACHE);
    const content = await caches.open(CONTENT_CACHE);
    // Versioned packages and their prepared diagrams reopen without a
    // network round trip. Online AI and payments are never intercepted.
    const saved = await content.match(req);
    if (saved && (url.searchParams.has('content') || url.pathname.includes('/past-questions/img/'))) return saved;
    // Versioned app bundles are immutable: reuse the exact saved version on
    // refresh instead of downloading the large app script every time.
    // Each deployment changes ?v=, so newer code never reuses an older URL.
    if (/\/app\.js$/.test(url.pathname) && url.searchParams.has('v')) {
      const shellHit = await storage.match(req);
      if (shellHit) return shellHit;
      // An older tab/request may still reference the exact prior immutable URL.
      if (url.searchParams.get('v')!==SHELL_RELEASE) {
        if (await caches.has(PREVIOUS_SHELL_CACHE)) {
          const previous=await (await caches.open(PREVIOUS_SHELL_CACHE)).match(req);
          if(previous) return previous;
        }
        // A server may ignore the version query and return the newest bundle.
        // Never label that response as an old immutable asset.
        return new Response('Reconnect and reload the app for the current version.', {status:503});
      }
    }
    try {
      const response = await network(req);
      if (!response.ok) throw new Error('File unavailable');
      if (/\/app\.js$/.test(url.pathname) && url.searchParams.get('v')===SHELL_RELEASE && !(await response.clone().text()).includes("const JAMB_SHELL_RELEASE = '"+SHELL_RELEASE+"';")) throw new Error('Main script release mismatch');
      if (!url.searchParams.has('content') && /\.(?:js|css|png|jpg|jpeg|webp|svg|ico|woff2?|json)$/i.test(url.pathname) && !/\/(?:past-questions|teach|booklet)\//.test(url.pathname) && !/no-store|private/i.test(response.headers.get('Cache-Control') || '')) {
        await storage.put(req, response.clone()).catch(() => {});
      }
      return response;
    } catch (err) {
      const hit = await storage.match(req) || saved;
      if (hit) return hit;
      return new Response('This content has not been saved on this device. Reconnect and try again.', { status: 503, headers: { 'Content-Type': 'text/plain' } });
    }
  })());
});
