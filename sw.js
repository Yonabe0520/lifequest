const legacyCache = 'lifequest-v1.0.0';
const cachePrefix = `lifequest:${self.registration.scope}:`;
const cacheName = `${cachePrefix}17`;
const files = ['./', './index.html', './home.css', './home.js', './goals.js', './weight.js', './plans.js', './adventures.js', './weekly.js', './hierarchy-model.js', './adventure-templates.js', './adventure-editor.js', './adventure-ui.js', './adventure-session.js', './manifest.webmanifest', './icon-192.png', './icon-512.png'];
const assetUrls = new Set(files.map(file => new URL(file, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll(files.map(file => new Request(new URL(file, self.registration.scope), { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    for (const name of names) {
      if (name !== cacheName && name.startsWith(cachePrefix)) await caches.delete(name);
    }
    // The prototype used a shared cache. Clear only this install's entries.
    if (names.includes(legacyCache)) {
      const cache = await caches.open(legacyCache);
      await Promise.all([...assetUrls].map(url => cache.delete(url)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  url.search = '';
  if (request.method !== 'GET' || !assetUrls.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      return await fetch(request, { cache: 'no-cache' });
    } catch {
      return (await cache.match(url.href)) ?? Response.error();
    }
  })());
});
