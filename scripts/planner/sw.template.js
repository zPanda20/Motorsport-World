// The planner's offline copy: every file in files.json is saved when the page is first opened, and from then on
// the page always comes from that copy. A new version (another VERSION here) is saved in full before it takes over.
// Written by scripts/planner/build.py from sw.template.js.
const VERSION = '__VERSION__', CACHE = 'planner-' + VERSION, scope = self.registration.scope;
self.addEventListener('install', e => e.waitUntil((async () => {
  const cache = await caches.open(CACHE), list = await (await fetch(scope + 'files.json?v=' + VERSION, { cache: 'no-store' })).json();
  const all = ['./', 'files.json', ...list.files], have = new Set((await cache.keys()).map(r => r.url));
  const todo = all.filter(f => !have.has(new URL(f, scope).href));
  for (let i = 0; i < todo.length; i += 12) await Promise.all(todo.slice(i, i + 12).map(async f => {
    const r = await fetch(new URL(f, scope), { cache: 'no-store' });
    if (!r.ok) throw new Error(f + ' ' + r.status);
    await cache.put(new URL(f, scope).href, r);
  }));
  await self.skipWaiting();
})()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('planner-') && n !== CACHE) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !url.href.startsWith(scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const path = url.origin + url.pathname, hit = await cache.match(path.endsWith('/index.html') ? path.slice(0, -10) : path);
    return hit || fetch(e.request).catch(() => cache.match(scope));
  })());
});
