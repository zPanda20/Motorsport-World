// Tyre barriers and huge crashes over many races of the career's own kind:
//   npm run crashes -- [--only gp1,le-mans] [--seeds 8] [--rate 1] [--parallel 3]
// --plain turns the tyre barriers back into plain walls, to compare. --rate sets the huge crashes per race for every series, to see many of them. Prints a line per series, era and track.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { data, singleRace, type SingleRace } from '../src/universe/api.ts';
import { startOpenRace } from '../src/race/open.ts';
import { startEnduranceRace } from '../src/race/endurance.ts';
import { CRASH_RATE, SWITCH } from '../src/rules/crashes.ts';

const arg = (name: string) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };
type Case = Omit<SingleRace, 'seed'> & { name: string; runner: string };
function cases(): Case[] {
  const list: Case[] = [];
  for (const def of data.series) {
    if (def.resultsOnly || def.qualifies || !def.runner || !['gp1', 'r500', 'stock', 'gt3', 'endurance'].includes(def.runner)) continue;
    if (def.kind === 'regional' && def.region !== 'europe') continue;
    def.cycles.forEach((cycle, i) => {
      const jewels = (def.jewels ?? []).map(j => j.trackId);
      const oval = def.pool.find(t => t.endsWith('-oval') && !jewels.includes(t)), road = def.pool.filter(t => !t.endsWith('-oval'));
      for (const trackId of new Set([...jewels, road[i % Math.max(1, road.length)], ...(i ? [] : [oval])]))
        if (trackId) list.push({ name: def.id + ' ' + cycle.id + ' ' + trackId, runner: def.runner!, seriesId: def.id, cycleId: cycle.id, trackId, jewel: jewels.includes(trackId), weather: 'dry' });
    });
  }
  return list;
}

const one = arg('one');
if (one) {
  const c = cases().find(c => c.name === one)!;
  if (arg('rate')) for (const r of Object.values(CRASH_RATE)) { r.road = r.oval = Number(arg('rate')); r.tracks = {}; }
  if (process.argv.includes('--plain')) SWITCH.tyres = false;
  const { ticket } = singleRace({ seed: Number(arg('seed') ?? 7), ...c });
  const session = c.runner === 'endurance' ? await startEnduranceRace(ticket.setup) : await startOpenRace(ticket.setup);
  const { race } = session;
  while (!race.finished) session.advance();
  const n = (test: (e: (typeof session.events)[number]) => boolean) => session.events.filter(test).length;
  const result = c.runner === 'endurance' ? (session as Awaited<ReturnType<typeof startEnduranceRace>>).result() : (session as Awaited<ReturnType<typeof startOpenRace>>).result();
  const crashes = session.events.filter(e => e.type === 'crash');
  console.log(JSON.stringify({
    name: one, cars: race.cars.length, minutes: race.t / 60,
    crashes: crashes.length, why: crashes.map(e => e.note + '@' + Math.round(e.value! * 3.6)), wrecked: race.cars.filter(c => c.wrecked).length,
    tyres: n(e => e.type === 'barrier' && e.note === 'tyres'), walls: n(e => e.type === 'barrier' && e.note !== 'tyres'),
    caught: n(e => e.type === 'spin' && e.note === 'in the tyres'), spins: n(e => e.type === 'spin'),
    yellows: n(e => (e.type === 'flag' && (e.note === 'yellow' || e.note === 'safety')) || e.type === 'caution'),
    retired: result.rows.filter(r => r.status === 'retired').length,
  }));
  session.dispose();
} else {
  const only = arg('only')?.split(','), seeds = Number(arg('seeds') ?? 4);
  const todo = cases().filter(c => !only || only.some(o => c.name.includes(o))).flatMap(c => Array.from({ length: seeds }, (_, i) => ({ c, seed: 11 + 17 * i })));
  const rows = new Map<string, any[]>();
  await Promise.all(Array.from({ length: Number(arg('parallel') ?? 3) }, async () => {
    for (let job; (job = todo.shift());) {
      const args = ['--import', 'tsx', 'scripts/crashes.ts', '--one', job.c.name, '--seed', String(job.seed), ...(arg('rate') ? ['--rate', arg('rate')!] : []), ...(process.argv.includes('--plain') ? ['--plain'] : [])];
      try {
        const { stdout } = await promisify(execFile)(process.execPath, args, { maxBuffer: 1 << 24 });
        const row = JSON.parse(stdout.trim().split('\n').pop()!);
        rows.set(job.c.name, [...rows.get(job.c.name) ?? [], row]);
        if (row.crashes) console.log('  seed ' + job.seed + ' ' + job.c.name + ': ' + row.why.join(', ') + ', ' + row.wrecked + ' wrecked, ' + row.yellows + ' yellows');
      } catch (error) { console.error('FAILED ' + job.c.name + ' seed ' + job.seed + ': ' + String((error as { stderr?: string }).stderr ?? error).split('\n').filter(l => l.includes('Error')).slice(0, 2).join(' ')); process.exitCode = 1; }
    }
  }));
  const mean = (list: any[], key: string) => (list.reduce((sum, r) => sum + r[key], 0) / list.length).toFixed(2).padStart(6);
  console.log('\nper race:      huge wrecked  tyres  caught  walls  spins yellows retired  minutes');
  for (const [name, list] of [...rows].sort()) console.log(['crashes', 'wrecked', 'tyres', 'caught', 'walls', 'spins', 'yellows', 'retired', 'minutes'].map(k => mean(list, k)).join(' ') + '  ' + name + ' (' + list.length + ')');
}
