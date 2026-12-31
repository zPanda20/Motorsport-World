// The track maps of the career (src/view/career/outlines.json): each centre line from above, as a few points.
// Run it after a new track: npx tsx scripts/outlines.ts (needs npm run content).
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { data } from '../src/universe/api.ts';

type Point = [number, number];
const dirs = { c1: ['parc-ferme/tracks/'], stock: ['parc-ferme-gen4/tracks/', 'parc-ferme/tracks/'], voltx: ['voltx/tracks/', 'voltx/tracks/parc/tracks/'], rallyx: ['rallyx/checkout/tracks/'], 'parc-ferme': ['parc-ferme/tracks/'] };
const names: Record<string, string> = { tempelhof: 'berlin', 'tempelhof-clockwise': 'berlin-clockwise' };
const file = 'src/view/career/outlines.json';
const out = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>;

function lineOf(path: string): Point[] {
  const d = JSON.parse(readFileSync(path, 'utf8'));
  const points = d.paths?.main?.points ?? d.centreline?.points ?? d.centreline ?? d.centerline;
  if (!points) throw Error(path + ' has no centre line');
  return points.map((a: number[] | { x: number; y: number; z?: number }): Point => Array.isArray(a) ? [a[0], a.length > 2 ? a[2] : a[1]] : [a.x, a.z ?? a.y]);
}
/** Douglas-Peucker: leave out what lies closer than `near` to the line between its neighbours. */
function thin(q: Point[], near: number): Point[] {
  const a = q[0], b = q.at(-1)!, length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  let far = 0, at = 0;
  for (let i = 1; i < q.length - 1; i++) {
    const off = Math.abs((b[0] - a[0]) * (a[1] - q[i][1]) - (a[0] - q[i][0]) * (b[1] - a[1])) / length;
    if (off > far) { far = off; at = i; }
  }
  return far > near ? [...thin(q.slice(0, at + 1), near).slice(0, -1), ...thin(q.slice(at), near)] : [a, b];
}
for (const t of data.tracks) {
  if (out[t.id]) continue;                                // delete a line to draw it again
  // Monaco's full lap is VoltX's.
  const key = t.source?.key ?? t.id;
  const path = (t.source ? dirs[t.source.catalogue] : dirs.voltx).map(d => 'content/generated/' + d + (names[key] ?? key) + '.json').find(existsSync);
  if (!path) { console.log('no track file for', t.id); continue; }
  const line = lineOf(path), xs = line.map(p => p[0]), ys = line.map(p => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), size = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0), half = line.length >> 1;
  out[t.id] = [...thin(line.slice(0, half + 1), size * 0.003).slice(0, -1), ...thin(line.slice(half), size * 0.003)]
    .map(([x, y]) => Math.round((x - x0) / size * 200) + ' ' + Math.round((y - y0) / size * 200)).join(' ');
  console.log('drew', t.id);
}
writeFileSync(file, JSON.stringify(out).replace(/","/g, '",\n"'));
