// The offline copy of the game. Until the player saves one, this does nothing: every request goes to the network.
// Once a copy is saved, the game always runs from that copy, online or not, so what worked at home works on a plane.
// The page saves and updates the copy (save.ts). scripts/offline.ts puts this file and offline.json next to index.html.
const FILES = 'motorsport-world-files', STATE = 'motorsport-world-copy';
const scope = self.registration.scope;
let copy;   // promise of Map(path -> address in FILES), or null without a copy

const read = async () => {
  const saved = await (await caches.open(STATE)).match(scope + 'offline.json');
  return saved ? new Map((await saved.json()).files.map(([path, , key]) => [path, scope + '__saved/' + key])) : null;
};
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => { copy = undefined; e.ports[0]?.postMessage('ok'); });

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // save.ts adds ?fresh to everything it wants from the network.
  if (e.request.method !== 'GET' || !url.href.startsWith(scope) || url.searchParams.has('fresh')) return;
  e.respondWith(answer(e.request, url));
});

async function answer(request, url) {
  copy ??= read().catch(() => { copy = undefined; return null; });
  const files = await copy;
  let path = decodeURIComponent(url.href.slice(scope.length).replace(/[?#].*/, ''));
  if (path === '' || path.endsWith('/')) path += 'index.html';
  const key = files?.get(path);
  const saved = key && await (await caches.open(FILES)).match(key);
  if (!saved) return fetch(request);
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.get('range') ?? '');
  if (!range) return saved;
  // Sound is asked for in parts.
  const all = await saved.blob(), from = Number(range[1]), to = Math.min(range[2] ? Number(range[2]) : Infinity, all.size - 1);
  if (from > to) return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + all.size } });
  return new Response(all.slice(from, to + 1), { status: 206, headers: {
    'Content-Type': saved.headers.get('Content-Type') ?? '', 'Content-Length': String(to + 1 - from), 'Content-Range': `bytes ${from}-${to}/${all.size}`, 'Accept-Ranges': 'bytes',
  } });
}
