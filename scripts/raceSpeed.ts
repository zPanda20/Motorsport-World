// How long a race run by the staff takes, and whether it still ends the same:
//   npm run race-speed -- [--only le-mans,gp1] [--save file.json] [--against file.json] [--parallel 3]
// --against compares every result with the ones saved earlier, field for field. Without --only it runs every series.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { data, singleRace, type SingleRace } from '../src/universe/api.ts';
import { runSetup } from '../src/universe/weekend.ts';

const arg = (name: string) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };
type Case = Omit<SingleRace, 'seed'> & { name: string; seed?: number };
/** Every series with a real race, once for each era of its cars, on tracks that differ. */
function cases(): Case[] {
  const list: Case[] = [];
  for (const def of data.series) {
    if (def.resultsOnly || def.qualifies || !def.runner || def.runner === 'quick') continue;
    def.cycles.forEach((cycle, i) => {
      const tracks = [...new Set([...(def.jewels ?? []).map(j => j.trackId), ...def.pool])];
      const trackId = tracks[i % tracks.length];
      list.push({ name: def.id + ' ' + cycle.id + ' ' + trackId, seriesId: def.id, cycleId: cycle.id, trackId, jewel: !!def.jewels?.some(j => j.trackId === trackId), weather: i % 3 === 2 ? 'changing' : 'dry' });
    });
  }
  return list;
}
const one = arg('one');
if (one) {
  const c = cases().find(c => c.name === one)!;
  const { ticket } = singleRace({ seed: 7, ...c });
  const t0 = performance.now(), warn = console.warn;
  let failed = '';
  console.warn = (...a) => { failed = a.map(String).join(' '); };
  const result = await runSetup(ticket.setup, data);
  console.warn = warn;
  console.log(JSON.stringify({ name: one, seconds: (performance.now() - t0) / 1000, cars: ticket.setup.entries.length, source: result.source, failed, checksum: result.checksum,
    hash: createHash('sha256').update(JSON.stringify(result)).digest('hex').slice(0, 16) }));
} else {
  const only = arg('only')?.split(','), before = arg('against') && JSON.parse(readFileSync(arg('against')!, 'utf8'));
  const todo = cases().filter(c => !only || only.some(o => c.name.includes(o)));
  const rows: Record<string, any> = {};
  let bad = 0;
  await Promise.all(Array.from({ length: Number(arg('parallel') ?? 3) }, async () => {
    for (let c; (c = todo.shift());) {
      const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/raceSpeed.ts', '--one', c.name]);
      const row = JSON.parse(stdout.trim().split('\n').pop()!), old = before?.[c.name];
      rows[c.name] = row;
      const same = old ? old.hash === row.hash : undefined;
      if (same === false) bad++;
      console.log(row.seconds.toFixed(1).padStart(6) + ' s ' + (old ? '(was ' + old.seconds.toFixed(1) + ', ' + (same ? 'same result' : 'OTHER RESULT') + ') ' : '') + c.name + ', ' + row.cars + ' cars, ' + row.source + ' ' + row.failed);
    }
  }));
  if (arg('save')) writeFileSync(arg('save')!, JSON.stringify(rows, null, 1));
  if (bad) { console.error(bad + ' races ended differently'); process.exit(1); }
}
