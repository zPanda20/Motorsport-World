// GP1, R500 and stock car races for the alpha's world: a RaceSetup in, a RaceResult out, on the
// 0.7 engine. The same session feeds the viewer, so a watched race and a background race agree.
import { createRace, createRaceContext, ENGINE_VERSION, initPhysics, raceChecksum, raceResults, step, Track,
  TICK_RATE, writeFrame, type Command, type Race, type RaceEvent, type TrackDef } from 'race-manager-3d-engine';
import type { Incident, RaceEntry, RaceOrder, RaceResult, RaceSetup, ResultRow, Runner } from '../universe/types.ts';
import { applyPace, openClasses, openRules, trimFor, type OpenClass, type OpenEra } from '../rules/open.ts';
import { stockRules } from '../rules/stock.ts';
import { withStrategy } from '../rules/strategy.ts';
import { drawWeather, type WeatherPlan } from '../../content/generated/parc-ferme-gen4/shared/weather.ts';
import { gt3Rules } from '../rules/gt3.ts';
import { NEW_GT3 } from '../universe/data/gt3Cars.ts';
import { cautionRules } from '../rules/caution.ts';
import { crashRate, withCrashes } from '../rules/crashes.ts';
import { stockTracks, type StockTrack } from './stockTracks.ts';
import { lineBook } from './lineBook.ts';
import lapTimes from '../../content/generated/parc-ferme-gen4/rules/openwheel/lapTimes.json' with { type: 'json' };

/** Raise when the same setup would give another result. The class rules carry their own version too. */
export const OPEN_RULES = 5;

export type OpenKind = { cls: OpenClass | 'stock' | 'gt3'; era: OpenEra };
// The world's class ids (src/universe/data/static.ts): gp1-00, gp1-05, gp1-10, r500-00, r500-05, r500-10 and stock-gen4.
export const ERA_OF: Record<string, OpenEra> = { '00': 'early-2000s', '05': 'late-2000s', '10': 'early-2010s' };

/** Which of our classes and eras a setup is, from its class id. Null: not ours (the second tier and trucks too). */
export function kindOf(setup: RaceSetup): OpenKind | null {
  const first = setup.entries[0];
  if (!first || setup.entries.some(e => e.classId !== first.classId)) return null;
  if (first.classId === 'stock-gen4') return { cls: 'stock', era: 'early-2000s' };
  if (first.classId === 'gt3') return { cls: 'gt3', era: 'early-2010s' };
  const [cls, era, more] = first.classId.split('-');
  return more === undefined && Object.hasOwn(openClasses, cls) && Object.hasOwn(ERA_OF, era) ? { cls: cls as OpenClass, era: ERA_OF[era] } : null;
}
export const classIdOf = ({ cls, era }: OpenKind) => cls === 'stock' ? 'stock-gen4' : cls === 'gt3' ? 'gt3' : cls + '-' + Object.keys(ERA_OF).find(k => ERA_OF[k] === era);

// ───────────────────────── tracks ─────────────────────────

const OVALS = Object.keys(stockTracks).filter(id => id.endsWith('-oval'));
/** Road and street circuits on the 0.7 engine. Monaco comes with the ovals' revision of Parc Fermé. */
const ROADS = ['barcelona', 'brno', 'chang', 'cleveland', 'daytona', 'dijon', 'enna-pergusa', 'fuji', 'hockenheim', 'imola',
  'indianapolis', 'interlagos', 'kyalami', 'laguna-seca', 'le-mans', 'long-beach', 'montreal', 'monza', 'mosport',
  'mount-panorama', 'mugello', 'norisring', 'nurburgring', 'portimao', 'red-bull-ring', 'sachsenring', 'silverstone', 'spa',
  'shuto-c1', 'lava-coast', 'pedras-negras', 'chongqing', 'surfers-paradise', 'suzuka', 'valencia', 'watkins-glen-long', 'watkins-glen-short', 'monaco'];
export const openTracks: Record<OpenKind['cls'], readonly string[]> = {
  gp1: ROADS, r500: [...OVALS, ...ROADS], stock: Object.keys(stockTracks), gt3: ROADS,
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

/**
 * The world says dry, damp, wet or changing; Parc Fermé's rules want the rain over the race. Damp is a wet
 * road that dries, wet is rain all the way, changing is showers. Drawn from the race's seed.
 */
function weatherPlanOf(setup: RaceSetup, weather: OpenPlan['weather']): WeatherPlan | null {
  if (weather === 'dry') return null;
  const draw = rng(setup.seed ^ 0x7a1e);
  if (weather === 'wet') return drawWeather('wet', draw);
  if (weather === 'changing') return drawWeather('showers', draw);
  const stops = 0.04 + draw() * 0.1;
  return { rain: [[0, 0.2], [stops, 0.1], [stops + 0.05, 0]], water: 0.3 + draw() * 0.2, drift: (draw() - 0.5) * 0.3 };
}

function engineSetup(setup: RaceSetup, kind: OpenKind, laps: number, cautions: boolean, weather: OpenPlan['weather'] = 'dry') {
  const entries = gridOf(setup).map((entry, i) => ({
    entryId: entry.entryId, classId: entry.classId, pace: entry.pace, model: entry.modelId, make: entry.makeId,
    teamName: entry.team.name, livery: entry.liveryId, org: entry.orgId, car: entry.car, colours: entry.team.colours,
    driver: {
      id: entry.driverIds[0], name: entry.drivers[0].name, code: entry.drivers[0].code, number: numberOf(entry, i),
      // Under caution every stock car has a pit box of its own. Open-wheel teams share one.
      team: kind.cls === 'stock' && cautions ? entry.entryId : entry.orgId,
      ratings: { ...entry.ratings[0] },
    },
    calls: kind.cls === 'stock' ? {} : null,
  }));
  return { seed: setup.seed, laps, weather, weatherPlan: weatherPlanOf(setup, weather), entries };
}

/** The cars of a race in start order, as the picture needs them, without running it. */
export function fieldOf(setup: RaceSetup) {
  const plan = planOf(setup);
  if (typeof plan === 'string') throw Error('Cannot show ' + setup.id + ': ' + plan);
  return { plan, ...engineSetup(setup, plan.kind, plan.laps, plan.cautions, plan.weather) };
}
export type OpenField = ReturnType<typeof fieldOf>;

// ───────────────────────── a race ─────────────────────────

export type OpenPlan = { kind: OpenKind; layout: string; laps: number; cautions: boolean; overtime: boolean;
  /** Rain in this race. Never on an oval or for stock cars: those run when it is dry. */
  weather: 'dry' | 'damp' | 'wet' | 'changing';
  /** GT3: how far the field has moved on to the makes' later cars, 0 to 1. The class is at their pace once half of it has. */
  newer: number;
  /** Fuel goes in at a stop. Banned in GP1 from 2010 (Claude's choice, as in Formula 1); `rules.refuelling` in a setup overrules. */
  refuel: boolean;
  /** The rare huge crashes (src/rules/crashes.ts). `rules.crashes: false` in a setup turns them off, for a test that follows one car. */
  crashes: boolean };

/** What we would run for this setup, or why not. */
export function planOf(setup: RaceSetup): OpenPlan | string {
  const kind = kindOf(setup);
  if (!kind) return 'not a GP1, R500, stock car or GT3 race';
  const layout = layoutOf(kind, setup.trackId);
  if (!layout) return 'no layout ' + setup.trackId + ' for ' + kind.cls;
  if (setup.entries.length < 2 || setup.entries.length > 43) return 'field of ' + setup.entries.length;
  if (setup.entries.some(e => !e.driverIds.length || !e.ratings.length || !e.drivers.length)) return 'an entry without a driver';
  if (new Set(setup.entries.map(e => e.entryId)).size !== setup.entries.length) return 'an entry twice';
  const laps = setup.laps ?? (setup.minutes ? lapsFor(kind, layout, setup.minutes) : 0);
  if (!Number.isInteger(laps) || laps < 2 || laps > 500) return 'no race distance';
  const cautions = kind.cls === 'stock' && setup.rules.cautions !== false;
  const rain = kind.cls !== 'stock' && !layout.endsWith('-oval');
  return { kind, layout, laps, cautions, overtime: cautions && setup.rules.overtime !== false, weather: rain ? setup.weather : 'dry',
    crashes: setup.rules.crashes !== false,
    refuel: typeof setup.rules.refuelling === 'boolean' ? setup.rules.refuelling : !(kind.cls === 'gp1' && kind.era === 'early-2010s'),
    newer: kind.cls === 'gt3' ? Math.min(1, 2 * setup.entries.filter(e => NEW_GT3.has(e.modelId)).length / setup.entries.length) : 0 };
}

// Minutes into laps: Parc Fermé's measured lap for its own open-wheel car, how much slower or quicker
// our class is, and what stops, traffic and (for stock cars) cautions add to a race.
const PACE: Record<OpenKind['cls'], [oval: number, road: number, race: number]> = {
  gp1: [1, 0.95, 1.07], r500: [0.9, 1.04, 1.1], stock: [1.12, 1.36, 1.3], gt3: [1, 1.24, 1.08],
};
/** The crews can plan two stops for fuel, and a tank lasts 30 laps: a longer oval race is cut to this. */
const OVAL_LAPS = 80;
function lapsFor(kind: OpenKind, layout: string, minutes: number) {
  const measured = (lapTimes as Record<string, { lap: number }>)[layout]?.lap ?? 85;
  const oval = layout.endsWith('-oval');
  const [onOval, onRoad, race] = PACE[kind.cls];
  const laps = Math.max(3, Math.round(minutes * 60 / (measured * (oval ? onOval : onRoad) * race)));
  return oval ? Math.min(OVAL_LAPS, laps) : laps;
}

/**
 * The class's rules with the team's calls on style and engine, and fuel that weighs and burns off (src/rules/strategy.ts),
 * and with tyre barriers and the rare huge crash (src/rules/crashes.ts). The stock cars' cautions are their safety car.
 */
export function rulesFor(plan: Omit<OpenPlan, 'laps' | 'weather' | 'refuel' | 'crashes'> & { refuel?: boolean; crashes?: boolean }, def: TrackDef, lapMetres: number) {
  return withCrashes(withStrategy(classRules(plan, def, lapMetres), { refuel: plan.refuel ?? true }), { perRace: plan.crashes === false ? 0 : crashRate(plan.kind.cls, plan.layout), safetyCar: !plan.cautions });
}
function classRules(plan: Omit<OpenPlan, 'laps' | 'weather' | 'refuel' | 'crashes'>, def: TrackDef, lapMetres: number) {
  const { kind, layout } = plan;
  if (kind.cls === 'gt3') return gt3Rules(def, plan.newer);
  if (kind.cls !== 'stock') return openRules(kind.cls, kind.era, trimFor(def, lapMetres));
  const stock = plan.cautions ? cautionRules(layout as StockTrack, { overtime: plan.overtime }) : stockRules(layout as StockTrack);
  // The stock rules know no difference between cars: a team's pace goes on here, as in the other classes.
  const rules: typeof stock = { ...stock, setupCar(ctx) {
    const car = stock.setupCar(ctx);
    applyPace(car, (ctx.entry as { pace?: number }).pace);
    return car;
  } };
  return rules;
}

const STATUS = { finished: 'finished', dnf: 'retired' } as const;

export async function startOpenRace(setup: RaceSetup, opts: { frames?: boolean; layout?: TrackDef } = {}) {
  const plan = planOf(setup);
  if (typeof plan === 'string') throw Error('Cannot run ' + setup.id + ': ' + plan);
  const { cls } = plan.kind;
  const def = opts.layout ?? await loadOpenLayout(plan.layout);
  const field = setup.entries.length;
  const track = new Track(field > def.grid.slots ? { ...def, grid: { ...def.grid, slots: field } } : def);
  await initPhysics();
  const rules = rulesFor(plan, def, track.paths.main.length);
  const es = engineSetup(setup, plan.kind, plan.laps, plan.cautions, plan.weather);
  const race: Race = createRace(createRaceContext(track, rules, await lineBook()), es, { frames: opts.frames ? 'latest' : 'none' });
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
    // A car in a huge crash retires with the note 'crash' once the wreck has stopped.
    for (const event of events) if (event.type === 'failure' && (event.note === 'retired' || event.note === 'crash')) retired.set(event.cars[0], event);
    const rows: ResultRow[] = table.map((row, i) => {
      const entry = es.entries[row.car];
      const source = setup.entries.find(e => e.entryId === entry.entryId)!;
      const out = STATUS[row.status];
      if (row.position !== i + 1 || row.lapTimes.some(t => !Number.isFinite(t) || t <= 0)) throw Error('Incomplete finish at P' + (i + 1));
      const hurt = retired.get(row.car)?.note === 'crash' || events.some(e => e.cars[0] === row.car && (e.type === 'barrier' || e.type === 'contact' || e.type === 'spin')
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
    // The winner led the lap that ended the race.
    const winner = rows[0];
    if (winner && rows.reduce((n, r) => n + r.led!, 0) < winner.laps) winner.led!++;
    if (!winner || winner.status !== 'finished') throw Error('Race ' + setup.id + ' has no winner');
    const best = rows.filter(r => r.bestLapMs).sort((a, b) => a.bestLapMs! - b.bestLapMs!)[0];
    const lapOf = (t: number) => { const leader = table[0].lapTimes; let sum = 0, lap = 1; for (const time of leader) { if (sum + time > t) break; sum += time; lap++; } return Math.min(lap, leader.length); };
    const incidents: Incident[] = [];
    let huge: Incident | undefined, hugeAt = 0;
    for (const event of events) {
      if (event.type === 'crash') {
        // One huge crash, with every car that it takes out.
        const ids = event.cars.map(c => es.entries[c].entryId);
        if (huge && event.t - hugeAt < 20) huge.entryIds = [...new Set([...huge.entryIds, ...ids])];
        else incidents.push(huge = { kind: 'big-crash', lap: lapOf(event.t), tick: Math.round(event.t * TICK_RATE), entryIds: ids });
        hugeAt = event.t;
      }
      if (event.type === 'failure' && event.note === 'crash') continue;
      if (event.type === 'caution' || (event.type === 'flag' && event.note === 'yellow'))
        incidents.push({ kind: 'safety-car', lap: lapOf(event.t), tick: Math.round(event.t * TICK_RATE), entryIds: event.cars.map(c => es.entries[c].entryId) });
      if (event.type === 'failure' && event.note === 'retired') {
        const row = rows.find(r => r.entryId === es.entries[event.cars[0]].entryId)!;
        incidents.push({ kind: row.reason === 'crash' ? 'crash' : 'failure', lap: lapOf(event.t), tick: Math.round(event.t * TICK_RATE), entryIds: [row.entryId] });
      }
    }
    return {
      setupId: setup.id, eventId: setup.eventId, session: setup.session, source,
      engine: { runner: cls, rules: OPEN_RULES, engine: ENGINE_VERSION },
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

// One runner per series, as the world names them (SeriesDef.runner): gp1, r500 and stock.
const runner = (id: OpenKind['cls']): Runner => ({
  id, rules: OPEN_RULES, engine: ENGINE_VERSION,
  canRun: setup => { const plan = planOf(setup); return typeof plan !== 'string' && plan.kind.cls === id; },
  run: (setup, orders) => runOpenRace(setup, orders),
  lapMs(setup) {
    const plan = planOf(setup);
    if (typeof plan === 'string') return undefined;
    const measured = (lapTimes as Record<string, { lap: number }>)[plan.layout]?.lap;
    return measured && measured * PACE[id][plan.layout.endsWith('-oval') ? 0 : 1] * 1000;
  },
});
export const openRunners: Runner[] = [runner('gp1'), runner('r500'), runner('stock'), runner('gt3')];
