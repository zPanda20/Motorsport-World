// Runs the alpha world from the command line: npm run world -- --seed 7 --seasons 15
// Prints every series' champions, rule changes and openings, then checks that the same seed gives the
// same world and that a save reloads and carries on identically.
import { createHash } from 'node:crypto';
import { advanceNow, data, headline, newWorld, seasonSummary } from '../src/universe/api.ts';
import type { World } from '../src/universe/types.ts';
import { memorySaves } from '../src/storage/careers.ts';

const arg = (name: string, fallback: number) => { const i = process.argv.indexOf('--' + name); return i > 0 ? Number(process.argv[i + 1]) : fallback; };
const flag = (name: string) => process.argv.includes('--' + name);
const seed = arg('seed', 7), seasons = arg('seasons', 15), start = arg('start', 2000);
const quiet = flag('quiet');

export const hashOf = (world: World) => createHash('sha256').update(JSON.stringify(world)).digest('hex').slice(0, 16);
const watcher = (s: number): World => {
  const w = newWorld({ seed: s, name: 'Watcher', mode: 'spectator', start });
  for (const k of Object.keys(w.player.stops) as (keyof World['player']['stops'])[]) w.player.stops[k] = false;
  return w;
};
const season = (w: World): World => advanceNow(w, { until: 'date', date: { year: w.date.year + 1, week: 1 } }).world;

function report(w: World, year: number) {
  const s = seasonSummary(w, year);
  const name = (id?: string) => (id && (w.people[id]?.name ?? w.orgs[id]?.name)) || '-';
  console.log(`\n══ ${year} ══`);
  for (const def of data.series) for (const c of s.champions.filter(x => x.seriesId === def.id)) {
    const cls = data.classes.find(k => k.id === c.classId)?.name ?? c.classId;
    const record = w.history.seasons.find(r => r.year === year && r.seriesId === def.id && r.classId === c.classId)!;
    console.log(`  ${def.short.padEnd(9)} ${cls.padEnd(22)} ${name(c.driverId).padEnd(24)} ${name(c.orgId).padEnd(30)} ${String(record.seats.length).padStart(3)} cars`);
  }
  for (const item of w.news.filter(n => n.date.year === year && /^(rules|series|team\/(left|entered)|evo)/.test(n.type))) console.log('  · ' + headline(w, item).text);
  const moves = s.movements.reduce<Record<string, number>>((n, m) => ({ ...n, [m.kind]: (n[m.kind] ?? 0) + 1 }), {});
  console.log(`  ${s.retirements.length} retired, ${s.rookies.length} rookies, drivers: ${['renewed', 'released', 'signed', 'debut', 'bought'].map(k => s.transfers.filter(t => t.kind === k).length + ' ' + k).join(', ')}; teams: ${Object.entries(moves).map(([k, n]) => n + ' ' + k).join(', ') || 'no change'}; crowns: ${s.crowns.map(c => c.crown + ' ' + name(c.driverIds[0])).join(', ') || 'none'}`);
}

const t0 = Date.now();
let world = watcher(seed);
let half: World | undefined;
for (let i = 0; i < seasons; i++) {
  const year = world.date.year;
  world = season(world);
  if (!quiet) report(world, year);
  if (i === Math.floor(seasons / 2)) half = world;
}
const hash = hashOf(world);
console.log(`\n${seasons} seasons from seed ${seed} in ${((Date.now() - t0) / 1000).toFixed(1)} s. ${Object.keys(world.people).length} people, ${Object.values(world.orgs).filter(o => !o.folded).length} teams, ${world.history.seasons.length} season tables, ${Object.keys(world.history.results).length} races. World ${hash}`);

// Rule changes fall in different years in different saves.
const plan = (w: World) => (w.modules.core as { plan: { opens: Record<string, number>; cycles: Record<string, number> } }).plan;
const line = (w: World) => [...Object.entries(plan(w).cycles).filter(([k]) => !/-00$|gen4|-1$/.test(k)).map(([k, y]) => k.split('/')[1] + ' ' + y),
  ...['gp2', 'gt4', 'gt3', 'voltx', 'rallyx'].map(f => f + ' opens ' + plan(w).opens[f])].join(', ');
console.log('Seed ' + seed + ': ' + line(world));
if (!flag('fast')) {
  for (const other of [seed + 1, seed + 2]) console.log('Seed ' + other + ': ' + line(watcher(other)));
  // The same seed gives the same world.
  let again = watcher(seed);
  for (let i = 0; i < seasons; i++) again = season(again);
  console.log(hashOf(again) === hash ? 'Same seed, same world: yes' : 'SAME SEED GAVE A DIFFERENT WORLD');
  // A save taken halfway reloads and carries on to the same world.
  const store = memorySaves();
  const saved = await store.create('halfway', half!);
  let loaded = await store.load(saved.id);
  const same = hashOf(loaded) === hashOf(half!);
  for (let i = Math.floor(seasons / 2) + 1; i < seasons; i++) loaded = season(loaded);
  console.log(same && hashOf(loaded) === hash ? 'Save reloads and carries on identically: yes' : 'THE RELOADED SAVE WENT ANOTHER WAY');
  if (hashOf(again) !== hash || !same || hashOf(loaded) !== hash) process.exitCode = 1;
}
