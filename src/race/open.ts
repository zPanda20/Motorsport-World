// GP1, R500 and stock car races for the alpha's world: a RaceSetup in, a RaceResult out, on the
// 0.7 engine. The same session feeds the viewer, so a watched race and a background race agree.
import { createRace, createRaceContext, ENGINE_VERSION, initPhysics, raceChecksum, raceResults, step, Track,
  TICK_RATE, writeFrame, type Command, type Race, type RaceEvent, type TrackDef } from 'stock-engine';
import type { Incident, RaceEntry, RaceOrder, RaceResult, RaceSetup, ResultRow, Runner } from '../universe/types.ts';
import { openClasses, openEras, openRules, trimFor, type OpenClass, type OpenEra } from '../rules/open.ts';
import { stockRules } from '../rules/stock.ts';
import { cautionRules } from '../rules/caution.ts';
import { stockTracks, type StockTrack } from './stockTracks.ts';

export const OPEN_RUNNER = 'open';
/** Raise when the same setup would give another result. The class rules carry their own version too. */
export const OPEN_RULES = 1;

export type OpenKind = { cls: OpenClass | 'stock'; era: OpenEra };
const CLASSES = [...Object.keys(openClasses), 'stock'] as OpenKind['cls'][];
const ERAS = Object.keys(openEras) as OpenEra[];

/** Which of our classes and eras a setup is, from its class, cycle and model ids. Null: not ours. */
export function kindOf(setup: RaceSetup): OpenKind | null {
  const first = setup.entries[0];
  if (!first || setup.entries.some(e => e.classId !== first.classId)) return null;
  const id = first.classId.toLowerCase().replace('stock-car', 'stock');
  const cls = CLASSES.find(c => id === c || id.startsWith(c + '-') || id.endsWith('-' + c));
  if (!cls) return null;
  const asked = setup.rules.era;
  const words = [asked, first.classId, setup.cycleId, first.modelId].join(' ');
  return { cls, era: ERAS.find(e => words.includes(e)) ?? 'early-2000s' };
}

// ───────────────────────── tracks ─────────────────────────

const OVALS = Object.keys(stockTracks).filter(id => id.endsWith('-oval'));
/** Road and street circuits on the 0.7 engine. Monaco comes with the ovals' revision of Parc Fermé. */
const ROADS = ['barcelona', 'brno', 'chang', 'cleveland', 'daytona', 'dijon', 'enna-pergusa', 'fuji', 'hockenheim', 'imola',
  'indianapolis', 'interlagos', 'kyalami', 'laguna-seca', 'le-mans', 'long-beach', 'montreal', 'monza', 'mosport',
  'mount-panorama', 'mugello', 'norisring', 'nurburgring', 'portimao', 'red-bull-ring', 'sachsenring', 'silverstone', 'spa',
  'surfers-paradise', 'suzuka', 'valencia', 'watkins-glen-long', 'watkins-glen-short', 'monaco'];
export const openTracks: Record<OpenKind['cls'], readonly string[]> = {
  gp1: ROADS, r500: [...OVALS, ...ROADS], stock: Object.keys(stockTracks),
};
const folderOf = (id: string) => id.endsWith('-oval') || id === 'monaco' ? 'parc-ferme-gen4' : 'parc-ferme';
const fileOf = (id: string) => id === 'hockenheim' ? '../../content/hockenheim.json'
  : '../../content/generated/' + folderOf(id) + '/tracks/' + id + '.json';

/** A setup's track id is the layout's own id, or ends in it (`stock:bristol-oval`, `pf/monza`). */
export function layoutOf(kind: OpenKind, trackId: string): string | null {
  const id = trackId.split(/[:/]/).pop()!;
  return openTracks[kind.cls].includes(id) ? id : null;
}

export async function loadOpenLayout(id: string): Promise<TrackDef> {
  let data: TrackDef;
  if (import.meta.env) {
    const files = import.meta.glob<TrackDef>(['../../content/generated/parc-ferme-gen4/tracks/*.json',
      '../../content/generated/parc-ferme/tracks/*.json', '../../content/hockenheim.json'], { import: 'default' });
    data = await files[fileOf(id)]();
  } else {
    const { readFile } = await import(/* @vite-ignore */ 'node:' + 'fs/promises');
    data = JSON.parse(await readFile(new URL(fileOf(id), import.meta.url), 'utf8'));
  }
  if (data.id !== id) throw Error('Inconsistent layout ' + id);
  return data;
}

// ───────────────────────── the field ─────────────────────────

// Mulberry32. Qualifying only: the race draws from the engine's own generator.
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

/**
 * The start order. Without a grid in the setup there is a qualifying hour in short: one lap each,
 * from the driver's pace, the car's and the luck of the day. A lap is about 0.035% per point of pace.
 */
export function gridOf(setup: RaceSetup): RaceEntry[] {
  if (setup.grid) {
    const known = new Map(setup.entries.map(e => [e.entryId, e]));
    const order = setup.grid.map(id => known.get(id));
    if (order.some(e => !e) || new Set(setup.grid).size !== setup.entries.length) throw Error('Grid does not match the entries');
    return order as RaceEntry[];
  }
  const draw = rng(setup.seed ^ 0x51ab);
  const laps = setup.entries.map(entry => {
    const luck = (draw() + draw() + draw() - 1.5) * 0.004;
    return { entry, lap: (1 - 0.00035 * (entry.ratings[0].pace - 75)) / entry.pace * (1 + luck) };
  });
  return laps.sort((a, b) => a.lap - b.lap).map(l => l.entry);
}

const numberOf = (entry: RaceEntry, i: number) => Number.parseInt(entry.number, 10) || i + 1;

function engineSetup(setup: RaceSetup, kind: OpenKind, laps: number, cautions: boolean) {
  const entries = gridOf(setup).map((entry, i) => ({
    entryId: entry.entryId, classId: entry.classId, pace: entry.pace, model: entry.modelId, make: entry.makeId,
    teamName: entry.team.name, livery: entry.liveryId,
    driver: {
      id: entry.driverIds[0], name: entry.drivers[0].name, code: entry.drivers[0].code, number: numberOf(entry, i),
      // Under caution every stock car has a pit box of its own. Open-wheel teams share one.
      team: kind.cls === 'stock' && cautions ? entry.entryId : entry.orgId,
      ratings: { ...entry.ratings[0] },
    },
    calls: kind.cls === 'stock' ? {} : null,
  }));
  return { seed: setup.seed, laps, weather: setup.weather === 'dry' ? 'dry' : 'dry', entries };
}

// ───────────────────────── a race ─────────────────────────

export type OpenPlan = { kind: OpenKind; layout: string; laps: number; cautions: boolean; overtime: boolean };

/** What we would run for this setup, or why not. */
export function planOf(setup: RaceSetup): OpenPlan | string {
  const kind = kindOf(setup);
  if (!kind) return 'not a GP1, R500 or stock car race';
  const layout = layoutOf(kind, setup.trackId);
  if (!layout) return 'no layout ' + setup.trackId + ' for ' + kind.cls;
  if (setup.entries.length < 2 || setup.entries.length > 43) return 'field of ' + setup.entries.length;
  if (setup.entries.some(e => !e.driverIds.length || !e.ratings.length || !e.drivers.length)) return 'an entry without a driver';
  if (new Set(setup.entries.map(e => e.entryId)).size !== setup.entries.length) return 'an entry twice';
  if (setup.weather !== 'dry') return 'only dry races so far';
  const laps = setup.laps ?? (setup.minutes ? Math.max(3, Math.round(setup.minutes * 60 / lapSeconds(kind, layout))) : 0);
  if (!Number.isInteger(laps) || laps < 2 || laps > 500) return 'no race distance';
  const cautions = kind.cls === 'stock' && setup.rules.cautions !== false;
  return { kind, layout, laps, cautions, overtime: cautions && setup.rules.overtime !== false };
}

// Rough lap times, only to turn minutes into laps. Solo laps measured by `npm run open`.
const LAPS: Record<string, number> = { 'le-mans': 215, spa: 118, 'mount-panorama': 112, suzuka: 92, monza: 84, monaco: 73 };
function lapSeconds(kind: OpenKind, layout: string) {
  if (layout.endsWith('-oval')) return kind.cls === 'stock' ? 32 : 26;
  return (LAPS[layout] ?? 82) * (kind.cls === 'gp1' ? 1 : kind.cls === 'r500' ? 1.07 : 1.3);
}

function rulesFor(plan: OpenPlan, def: TrackDef, lapMetres: number) {
  const { kind, layout } = plan;
  if (kind.cls !== 'stock') return openRules(kind.cls, kind.era, trimFor(def, lapMetres));
  return plan.cautions ? cautionRules(layout as StockTrack, { overtime: plan.overtime }) : stockRules(layout as StockTrack);
}

const STATUS = { finished: 'finished', dnf: 'retired' } as const;

export async function startOpenRace(setup: RaceSetup, opts: { frames?: boolean; layout?: TrackDef } = {}) {
  const plan = planOf(setup);
  if (typeof plan === 'string') throw Error('Cannot run ' + setup.id + ': ' + plan);
  const def = opts.layout ?? await loadOpenLayout(plan.layout);
  const field = setup.entries.length;
  const track = new Track(field > def.grid.slots ? { ...def, grid: { ...def.grid, slots: field } } : def);
  await initPhysics();
  const rules = rulesFor(plan, def, track.paths.main.length);
  const es = engineSetup(setup, plan.kind, plan.laps, plan.cautions);
  const race: Race = createRace(createRaceContext(track, rules), es, { frames: opts.frames ? 'latest' : 'none' });
  const index = new Map(es.entries.map((e, i) => [e.entryId, i]));
  const led = es.entries.map(() => 0);
  const events: RaceEvent[] = [];
  let leaderLap = 0;
  const limit = (plan.laps + (plan.overtime ? 30 : 0)) * 450 * TICK_RATE;

  function advance(orders: RaceOrder[] = []) {
    const commands: Command[] = orders.map(order => {
      const car = index.get(order.entryId);
      if (car === undefined) throw Error('Order for an unknown entry');
      return { car, type: order.kind, value: order.value };
    });
    const result = step(race, commands);
    for (const event of result.events) events.push(event);
    const leader = race.cars[race.order[0]];
    if (leader && leader.lap > leaderLap) {
      // The car that completes a lap in front led it.
      if (leaderLap > 0) led[leader.idx]++;
      leaderLap = leader.lap;
    }
    if (race.tick > limit) throw Error('Race ' + setup.id + ' did not finish');
    return result;
  }

  function result(orders: RaceOrder[] = [], source: RaceResult['source'] = 'engine'): RaceResult {
    if (!race.finished) throw Error('Race is still running');
    const table = raceResults(race);
    const retired = new Map<number, RaceEvent>();
    for (const event of events) if (event.type === 'failure' && event.note === 'retired') retired.set(event.cars[0], event);
    const rows: ResultRow[] = table.map((row, i) => {
      const entry = es.entries[row.car];
      const source = setup.entries.find(e => e.entryId === entry.entryId)!;
      const out = STATUS[row.status];
      if (row.position !== i + 1 || row.lapTimes.some(t => !Number.isFinite(t) || t <= 0)) throw Error('Incomplete finish at P' + (i + 1));
      const hurt = events.some(e => e.cars[0] === row.car && (e.type === 'barrier' || e.type === 'contact' || e.type === 'spin')
        && retired.has(row.car) && retired.get(row.car)!.t - e.t < 240);
      return {
        entryId: entry.entryId, classId: entry.classId, driverIds: source.driverIds,
        position: row.position, classPosition: row.position, status: out, laps: row.lapTimes.length,
        timeMs: out === 'finished' && row.totalTime !== null ? Math.round(row.totalTime * 1000) : null,
        grid: row.gridPosition, ...(row.bestLap !== null && { bestLapMs: Math.round(row.bestLap * 1000) }),
        ...(row.penalty > 0 && { penaltyMs: Math.round(row.penalty * 1000) }),
        stops: Number((row.extra as { stops?: number } | undefined)?.stops ?? 0),
        ...(out === 'retired' && { reason: hurt ? 'crash' : 'mechanical' }),
        led: led[row.car],
      };
    });
    const winner = rows[0];
    if (!winner || winner.status !== 'finished') throw Error('Race ' + setup.id + ' has no winner');
    const best = rows.filter(r => r.bestLapMs).sort((a, b) => a.bestLapMs! - b.bestLapMs!)[0];
    const lapOf = (t: number) => { const leader = table[0].lapTimes; let sum = 0, lap = 1; for (const time of leader) { if (sum + time > t) break; sum += time; lap++; } return Math.min(lap, leader.length); };
    const incidents: Incident[] = [];
    for (const event of events) {
      if (event.type === 'caution' || (event.type === 'flag' && event.note === 'yellow'))
        incidents.push({ kind: 'safety-car', lap: lapOf(event.t), tick: Math.round(event.t * TICK_RATE), entryIds: event.cars.map(c => es.entries[c].entryId) });
      if (event.type === 'failure' && event.note === 'retired') {
        const row = rows.find(r => r.entryId === es.entries[event.cars[0]].entryId)!;
        incidents.push({ kind: row.reason === 'crash' ? 'crash' : 'failure', lap: lapOf(event.t), tick: Math.round(event.t * TICK_RATE), entryIds: [row.entryId] });
      }
    }
    return {
      setupId: setup.id, eventId: setup.eventId, session: setup.session, source,
      engine: { runner: OPEN_RUNNER, rules: OPEN_RULES, engine: ENGINE_VERSION },
      checksum: raceChecksum(race), ticks: race.tick, rows,
      pole: es.entries[0].entryId,
      ...(best && { fastestLap: { entryId: best.entryId, driverId: best.driverIds[0], ms: best.bestLapMs! } }),
      incidents, orders,
    };
  }

  return { plan, race, rules, entries: es.entries, events, advance, result, frame: () => writeFrame(race), dispose: () => race.dispose() };
}

/** The whole race at once, with the player's calls at their ticks. */
export async function runOpenRace(setup: RaceSetup, orders: RaceOrder[] = []): Promise<RaceResult> {
  const session = await startOpenRace(setup);
  try {
    const due = [...orders].sort((a, b) => a.tick - b.tick);
    let next = 0;
    while (!session.race.finished) {
      const now: RaceOrder[] = [];
      while (next < due.length && due[next].tick <= session.race.tick) now.push(due[next++]);
      session.advance(now);
    }
    return session.result(orders);
  } finally { session.dispose(); }
}

export const openRunner: Runner = {
  id: OPEN_RUNNER, rules: OPEN_RULES, engine: ENGINE_VERSION,
  canRun: setup => typeof planOf(setup) !== 'string',
  run: (setup, orders) => runOpenRace(setup, orders),
};
