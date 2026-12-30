// Measures VoltX's racing with the drivers the world gives it, beside the same races with VoltX's own ratings.
//   npx tsx scripts/voltxDrama.ts --seed 7 --races 12 --laps 20 --track monaco --later 5
// It takes a VoltX race of the world's first VoltX season (and of one `later` seasons on), and races it with other seeds.
import { advanceNow, newWorld, openRace } from '../src/universe/api.ts';
import type { RaceSetup, World } from '../src/universe/types.ts';
import { DRIVERS, SERIES } from '../src/series/voltx/field.ts';
import { runWeekend } from '../src/series/voltx/runner.ts';

const arg = <T extends number | string>(name: string, usual: T): T => { const i = process.argv.indexOf('--' + name); return i < 0 ? usual : (typeof usual === 'number' ? Number(process.argv[i + 1]) : process.argv[i + 1]) as T; };
const seed = arg('seed', 7), races = arg('races', 12), laps = arg('laps', 20), track = arg('track', 'monaco'), later = arg('later', 5);

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
const spread = (v: number[]) => { const m = mean(v); return Math.sqrt(mean(v.map(x => (x - m) ** 2))); };
/** How far the finishing order follows pace: 1 is the quickest first, 0 no link. */
function follows(pace: number[], place: number[]): number {
  const mp = mean(pace), mq = mean(place);
  const top = pace.reduce((n, p, i) => n + (p - mp) * (place[i]! - mq), 0);
  return -top / Math.sqrt(pace.reduce((n, p) => n + (p - mp) ** 2, 0) * place.reduce((n, q) => n + (q - mq) ** 2, 0) || 1);
}

function firstRace(from: World): { world: World; setup: RaceSetup } {
  const event = from.calendar.find(e => e.seriesId === SERIES && !e.resultId);
  if (!event) throw Error('no VoltX race in ' + from.date.year);
  const world = advanceNow(from, { until: 'date', date: { year: event.year, week: event.week } }).world;
  return { world, setup: openRace(world, event.id, 'watch').setup };
}

async function measure(name: string, setup: RaceSetup) {
  const paces = setup.entries.map(e => e.ratings[0]!.pace);
  const margins: number[] = [], tenth: number[] = [], moved: number[] = [], link: number[] = [], out: number[] = [], minutes: number[] = [], winners = new Set<string>(), poleWins: number[] = [];
  for (let i = 0; i < races; i++) {
    const outcome = await runWeekend({ ...setup, seed: setup.seed + 1009 * (i + 1), laps }, [], track);
    const done = outcome.results.filter(r => r.status === 'finished' && r.lapsDown === 0 && r.totalTime !== null).sort((a, b) => a.position - b.position);
    margins.push(done[1]!.totalTime! - done[0]!.totalTime!);
    if (done[9]) tenth.push(done[9].totalTime! - done[0]!.totalTime!);
    moved.push(mean(outcome.results.filter(r => r.status === 'finished').map(r => Math.abs(r.gridPosition - r.position))));
    link.push(follows(outcome.results.map(r => paces[r.car]!), outcome.results.map(r => r.position)));
    out.push(outcome.results.filter(r => r.status === 'dnf').length);
    minutes.push(done[0]!.totalTime! / 60);
    winners.add(setup.entries[done[0]!.car]!.drivers[0]!.code);
    poleWins.push(done[0]!.gridPosition === 1 ? 1 : 0);
  }
  const f = (n: number, d = 1) => n.toFixed(d).padStart(6);
  console.log(`${name.padEnd(34)} pace ${Math.min(...paces).toFixed(0)}-${Math.max(...paces).toFixed(0)} (spread ${spread(paces).toFixed(1)}) | win by ${f(mean(margins), 2)} s | 10th at ${f(mean(tenth))} s | places moved ${f(mean(moved))} | order follows pace ${f(mean(link), 2)} | out ${f(mean(out))} | ${f(mean(minutes))} min | ${winners.size} winners, pole wins ${f(100 * mean(poleWins), 0)}%`);
}

/** The same race with VoltX's own ratings for its own drivers, as its racing was tuned. */
function own(world: World, setup: RaceSetup): RaceSetup {
  return { ...setup, entries: setup.entries.map(entry => {
    const d = DRIVERS.find(row => row[0] === world.people[entry.driverIds[0]!]?.externalIds?.voltx);
    if (!d) return entry;
    const [pace, starts, racecraft, consistency, aggression] = d[6];
    return { ...entry, pace: 1, ratings: [{ ...entry.ratings[0]!, pace, starts, racecraft, consistency, aggression }] };
  }) };
}

let world = newWorld({ seed, name: 'Watcher', mode: 'spectator', start: 2000 });
for (const k of Object.keys(world.player.stops) as (keyof World['player']['stops'])[]) world.player.stops[k] = false;
const opens = (world.modules.core as { plan: { opens: Record<string, number> } }).plan.opens[SERIES]!;
world = advanceNow(world, { until: 'date', date: { year: opens, week: 2 } }).world;
console.log(`Seed ${seed}: VoltX opens ${opens}. ${races} races of ${laps} laps at ${track}.`);
let setup: RaceSetup;
({ world, setup } = firstRace(world));
const known = setup.entries.filter(e => world.people[e.driverIds[0]!]?.externalIds?.voltx).length;
console.log(`${setup.entries.length} cars, ${known} with VoltX's own drivers, car pace ${Math.min(...setup.entries.map(e => e.pace)).toFixed(4)} to ${Math.max(...setup.entries.map(e => e.pace)).toFixed(4)}, cycle ${setup.cycleId}`);
await measure(`${opens}, VoltX's own ratings`, own(world, setup));
await measure(`${opens}, the world's ratings`, setup);
if (later > 0) {
  world = advanceNow(world, { until: 'date', date: { year: opens + later, week: 2 } }).world;
  ({ world, setup } = firstRace(world));
  const still = setup.entries.filter(e => world.people[e.driverIds[0]!]?.externalIds?.voltx).length;
  await measure(`${opens + later}, the world's (${still} of VoltX's left)`, setup);
}
