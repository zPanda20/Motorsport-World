// Finishes the alpha's build in dist/: adds the service worker, the app's name and icons, and offline.json,
// the list of every file with its size and hash that the page saves for playing without internet.
// npm run build:alpha runs it after the build.
import { createHash } from 'node:crypto';
import { cp, readFile, readdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const dist = process.argv[2] ?? 'dist';
for (const file of ['sw.js', 'icon-192.png', 'icon-512.png']) await cp('src/offline/' + file, join(dist, file));
await writeFile(join(dist, 'app.webmanifest'), JSON.stringify({
  name: 'Motorsport World alpha', short_name: 'Motorsport World', start_url: './', scope: './', display: 'standalone',
  background_color: '#0d1013', theme_color: '#0d1013',
  icons: [192, 512].map(n => ({ src: `icon-${n}.png`, sizes: `${n}x${n}`, type: 'image/png', purpose: 'any' })),
}));
const page = join(dist, 'index.html'), html = await readFile(page, 'utf8');
if (!html.includes('app.webmanifest')) {
  await writeFile(page, html.replace('<link rel="icon" href="data:,">', '<link rel="icon" href="icon-192.png">\n  <link rel="manifest" href="app.webmanifest">\n  <meta name="theme-color" content="#0d1013">')
    .replace(/<title>.*?<\/title>/, '<title>Motorsport World alpha</title>'));
  if (!(await readFile(page, 'utf8')).includes('app.webmanifest')) throw Error('index.html has changed: its icon line is not where this script looks for it');
}
const files: [string, number, string][] = [];
for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const full = join(entry.parentPath, entry.name), path = full.slice(join(dist, '/').length).replaceAll('\\', '/');
  if (path === 'offline.json' || path === 'sw.js') continue;
  const body = await readFile(full);
  // The key keeps the extension, so that equal bytes with another type are kept apart.
  files.push([path, body.length, createHash('sha256').update(body).digest('hex').slice(0, 24) + extname(path)]);
}
files.sort((a, b) => a[0] < b[0] ? -1 : 1);
const version = createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12);
await writeFile(join(dist, 'offline.json'), JSON.stringify({ version, built: new Date().toISOString(), files }));
console.log(`Offline copy ${version}: ${files.length} files, ${Math.round(files.reduce((n, f) => n + f[1], 0) / 1e6)} MB`);
