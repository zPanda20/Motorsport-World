// Endurance races for the alpha's world: LMP900 with GT1 and LMP1 with GTE, a RaceSetup in and a RaceResult out.
// The same session feeds the viewer, so a watched race and a background race agree. A field of one class
// (the regions' GTE years) runs on the same rules.
import { createRace, ENGINE_VERSION, raceChecksum, raceResults, step, TICK_RATE, writeFrame,
  type Race, type RaceEvent, type RulesPlugin, type TrackDef } from 'race-manager-3d-engine';
import type { Incident, RaceEntry, RaceOrder, RaceResult, RaceSetup, ResultRow, Runner } from '../universe/types.ts';
import { circuits } from './catalogue.ts';
import { isPrototypeClass } from './classes.ts';
import { prepareContext } from './context.ts';
import { gridOf } from './open.ts';
import { raceControl } from '../rules/control.ts';
import { withCrashes, crashRate } from '../rules/crashes.ts';
import { prototypeRules } from '../rules/lmp900.ts';
import { enduranceLineRules, enduranceRules, type Stage } from '../rules/lmp1.ts';
import { withPits, type Rain, type StopPlan } from '../rules/endurancePits.ts';
import { drawWeather } from '../../content/generated/parc-ferme-gen4/shared/weather.ts';
import { rngOf } from '../universe/rng.ts';
import { gteCars, lmp1Cars } from './lmp1.ts';
import lapTimes from '../../content/generated/parc-ferme-gen4/rules/openwheel/lapTimes.json' with { type: 'json' };

/** Raise when the same setup would give another result. */
export const ENDURANCE_RULES = 5;

export type EnduranceEra = 'lmp900' | Stage;
export type EndurancePlan = { era: EnduranceEra; layout: string; laps: number; cars: number; minutes: number;
  weather: RaceSetup['weather'];
  /** About what a lap of the quickest class takes in a race in this weather, in seconds. */
  lap: number;
  /** The rare huge crashes; `rules.crashes: false` in a setup turns them off. */
  crashes: boolean };

const CLASSES: Record<string, 'lmp900' | 'lmp1'> = { lmp900: 'lmp900', gt1: 'lmp900', lmp1: 'lmp1', gte: 'lmp1' };
/** The car's id in the Garage: the world's model id without its class. */
export const modelOf = (entry: { modelId: string }) => entry.modelId.split('/').pop()!;
const isEvo = (e: RaceEntry) => Object.hasOwn(e.classId === 'lmp1' ? lmp1Cars.late : gteCars.late, modelOf(e));
const known = (e: RaceEntry, era: EnduranceEra) => era === 'lmp900' ||
  Object.hasOwn((e.classId === 'lmp1' ? lmp1Cars : gteCars)[isEvo(e) ? 'late' : 'early'], modelOf(e));

// A lap of the fastest class against Parc Fermé's measured lap for its open-wheel car, from Luke's
// targets at Le Mans, Spa and Fuji, and what traffic adds over a race.
const LAP: Record<EnduranceEra, [prototype: number, gt: number]> = { lmp900: [1.12, 1.27], early: [1.08, 1.23], late: [1.03, 1.2] };
const TRAFFIC = 1.03;
/** How much longer a lap takes by the weather, about: measured in full races at Surfers Paradise, Spa and Le Mans. */
const WET_LAP: Record<RaceSetup['weather'], number> = { dry: 1, damp: 1.04, changing: 1.06, wet: 1.2 };

/**
 * The rain over the race, drawn from its seed as GP1 and R500 do (race/open.ts): damp is a wet road that
 * dries, wet is rain all the way, changing is showers.
 */
function rainOf(setup: RaceSetup, plan: EndurancePlan): Rain | null {
  if (plan.weather === 'dry') return null;
  const draw = rngOf(setup.seed, 'endurance-rain').next;
  const stops = 0.04 + draw() * 0.1;
  const weather = plan.weather === 'wet' ? drawWeather('wet', draw) : plan.weather === 'changing' ? drawWeather('showers', draw)
    : { rain: [[0, 0.2], [stops, 0.1], [stops + 0.05, 0]] as [number, number][], water: 0.3 + draw() * 0.2, drift: (draw() - 0.5) * 0.3 };
  return weather && { plan: weather, lapSeconds: plan.lap };
}

/** What we would run for this setup, or why not. */
export function planOf(setup: RaceSetup): EndurancePlan | string {
  const { entries } = setup;
  const family = CLASSES[entries[0]?.classId];
  if (!family || entries.some(e => CLASSES[e.classId] !== family)) return 'not an LMP900 with GT1 or LMP1 with GTE race';
  // The year's pace is the newer cars' once half the field has them.
  const era: EnduranceEra = family === 'lmp900' ? 'lmp900' : entries.filter(isEvo).length * 2 >= entries.length ? 'late' : 'early';
  const layout = setup.trackId.split(/[:/]/).pop()!;
  if (!(circuits as readonly string[]).includes(layout)) return 'no layout ' + setup.trackId;
  if (entries.length < 2 || entries.length > 60) return 'field of ' + entries.length;
  if (entries.some(e => !e.driverIds.length || !e.ratings.length || !e.drivers.length)) return 'an entry without a driver';
  if (new Set(entries.map(e => e.entryId)).size !== entries.length) return 'an entry twice';
  if (entries.some(e => !known(e, era))) return 'a car that is not built';
  const quickest = entries.some(e => isPrototypeClass(e.classId)) ? 0 : 1;
  const measured = (lapTimes as Record<string, { lap: number }>)[layout]?.lap ?? 100;
  // A lap in the rain takes longer, so a race by the clock has fewer of them.
  const lap = measured * LAP[era][quickest] * TRAFFIC * WET_LAP[setup.weather];
  const laps = setup.laps ?? (setup.minutes ? Math.max(3, Math.round(setup.minutes * 60 / lap)) : 0);
  if (!Number.isInteger(laps) || laps < 2 || laps > 400) return 'no race distance';
  // How long the race is, to plan the stops, when the setup gives laps.
  const minutes = setup.minutes ?? Math.round(laps * lap / 6) / 10;
  return { era, layout, laps, cars: entries.length, minutes, weather: setup.weather, lap, crashes: setup.rules.crashes !== false };
}

export async function loadEnduranceLayout(id: string, cars: number): Promise<TrackDef> {
  const file = id === 'hockenheim' ? '../../content/hockenheim.json' : '../../content/generated/parc-ferme/tracks/' + id + '.json';
  let data: TrackDef;
  if (import.meta.env) {
    const files = import.meta.glob<TrackDef>(['../../content/generated/parc-ferme/tracks/*.json', '../../content/hockenheim.json'], { import: 'default' });
    data = await files[file]();
  } else {
    const { readFile } = await import(/* @vite-ignore */ 'node:' + 'fs/promises');
    data = JSON.parse(await readFile(new URL(file, import.meta.url), 'utf8'));
  }
  if (data.id !== id) throw Error('Inconsistent layout ' + id);
  // The two staggered lanes go on down the same stretch of asphalt, as in the trial races.
  return { ...data, grid: { ...data.grid, slots: Math.max(data.grid.slots, cars) } };
}

const numberOf = (entry: RaceEntry, i: number) => Number.parseInt(entry.number, 10) || i + 1;

/** Prototypes start ahead of the GT cars, each class in qualifying order. */
function engineSetup(setup: RaceSetup, laps: number) {
  const order = gridOf(setup);
  const grid = [...order.filter(e => isPrototypeClass(e.classId)), ...order.filter(e => !isPrototypeClass(e.classId))];
  const entries = grid.map((entry, i) => ({
    entryId: entry.entryId, classId: entry.classId, pace: entry.pace, model: modelOf(entry), make: entry.makeId,
    teamName: entry.team.name, org: entry.orgId, organisationId: entry.orgId, car: entry.car, colours: entry.team.colours,
    driver: { id: entry.driverIds[0], name: entry.drivers[0].name, code: entry.drivers[0].code, number: numberOf(entry, i),
      team: entry.orgId, ratings: { ...entry.ratings[0] } },
    // The team's calls reach only the player's own cars.
    calls: { managed: entry.player === true },
  }));
  return { seed: setup.seed, laps, weather: setup.weather, entries };
}

/** The cars of a race in start order, as the picture needs them, without running it. */
export function enduranceFieldOf(setup: RaceSetup) {
  const plan = planOf(setup);
  if (typeof plan === 'string') throw Error('Cannot show ' + setup.id + ': ' + plan);
  return { plan, ...engineSetup(setup, plan.laps) };
}

/**
 * When the crews stop. A race of about twenty minutes has one stop, an hour three. The stops of a team's
 * cars fall on different laps, and the teams are spread over three laps so that the lane is never full.
 */
export function stopPlan(plan: EndurancePlan, minutes: number, teams: string[]): StopPlan {
  const count = plan.laps < 4 ? 0 : Math.min(Math.floor(plan.laps / 2) - 1, Math.max(1, Math.round(minutes / 22)));
  const stint = plan.laps / (count + 1);
  return {
    tank: Math.ceil(stint) + 3, tyres: (Math.ceil(stint) + 3) * 1.15,
    stops(entry, index) {
      const team = teams.indexOf(teams[index]), car = teams.slice(0, index).filter(t => t === teams[index]).length;
      // On a long lap the stints are only a few laps, so the stops spread over two laps, not three.
      const shift = stint >= 4 ? (team + 2 * car) % 3 - 1 : (team + car) % 2;
      return Array.from({ length: count }, (_, i) => Math.min(plan.laps - 1, Math.max(1, Math.round(stint * (i + 1)) + shift)));
    },
  };
}

/** The class rules of the year, with each car's own development on top, and pit stops. */
function rulesFor(plan: EndurancePlan, minutes: number, teams: string[], rain: Rain | null): RulesPlugin {
  const size = plan.cars > 30 ? 40 : 20;
  // Tyre barriers and the rare huge crash. Race control brings out its own safety car for one.
  const base = withCrashes((plan.era === 'lmp900' ? raceControl('auto', plan.layout, size) : enduranceRules(plan.era, 'auto', plan.layout, size)) as RulesPlugin,
    { perRace: plan.crashes ? crashRate('endurance', plan.layout) : 0 });
  return withPits({
    ...base, version: 'world-' + ENDURANCE_RULES + '-' + base.version,
    setupCar(ctx) {
      const car = base.setupCar(ctx) as ReturnType<RulesPlugin['setupCar']> & { ext: { base: number } };
      const pace = (ctx.entry as { pace?: number }).pace ?? 1;
      car.ext.base *= pace;
      car.pace.asphalt = car.ext.base;
      return car;
    },
  } as RulesPlugin, stopPlan(plan, minutes, teams), rain);
}

const STATUS = { finished: 'finished', dnf: 'retired' } as const;

export async function startEnduranceRace(setup: RaceSetup, opts: { frames?: boolean } = {}) {
  const plan = planOf(setup);
  if (typeof plan === 'string') throw Error('Cannot run ' + setup.id + ': ' + plan);
  const es = engineSetup(setup, plan.laps);
  const rules = rulesFor(plan, plan.minutes, es.entries.map(e => e.org), rainOf(setup, plan));
  // LMP900 and GT1 drive the lines with kerbs. LMP1 and GTE keep the lines their pace was fitted to.
  const lines = plan.era === 'lmp900' ? prototypeRules : enduranceLineRules;
  const ctx = { ...await prepareContext(lines, await loadEnduranceLayout(plan.layout, plan.cars)), rules };
  const race: Race = createRace(ctx, es, { frames: opts.frames ? 'latest' : 'none' });
  const led = es.entries.map(() => 0);
  const events: RaceEvent[] = [];
  let leaderLap = 0;
  const limit = (plan.layout === 'le-mans' ? 460 : 270) * plan.laps * TICK_RATE;

  const index = new Map(es.entries.map((e, i) => [e.entryId, i]));
  const taken: RaceOrder[] = [];
  /** One tick. The calls take effect on it. Those the rules accept are kept with their tick. */
  function advance(orders: RaceOrder[] = []) {
    const commands = orders.map(order => ({ car: index.get(order.entryId) ?? -1, type: order.kind, value: order.value }));
    const result = step(race, commands);
    for (const [i, order] of orders.entries())
      if (!result.rejected.some(r => r.command.car === commands[i].car && r.command.type === order.kind && r.command.value === order.value)) taken.push({ ...order, tick: race.tick });
    for (const event of result.events) events.push(event);
    const leader = race.cars[race.order[0]];
    if (leader && leader.lap > leaderLap) {
      if (leaderLap > 0) led[leader.idx]++;
      leaderLap = leader.lap;
    }
    if (race.tick > limit) throw Error('Race ' + setup.id + ' did not finish');
    return result;
  }

  function result(source: RaceResult['source'] = 'engine'): RaceResult {
    const orders = taken;
    if (!race.finished) throw Error('Race is still running');
    const table = raceResults(race);
    const retired = new Map<number, RaceEvent>();
    // A car in a huge crash retires with the note 'crash' once the wreck has stopped.
    for (const event of events) if (event.type === 'failure' && (event.note === 'retired' || event.note === 'crash')) retired.set(event.cars[0], event);
    const placed: Record<string, number> = {};
    const rows: ResultRow[] = table.map((row, i) => {
      const entry = es.entries[row.car];
      const from = setup.entries.find(e => e.entryId === entry.entryId)!;
      const out = STATUS[row.status];
      if (row.position !== i + 1 || row.lapTimes.some(t => !Number.isFinite(t) || t <= 0)) throw Error('Incomplete finish at P' + (i + 1));
      const hurt = retired.get(row.car)?.note === 'crash' || events.some(e => e.cars[0] === row.car && (e.type === 'barrier' || e.type === 'contact' || e.type === 'spin')
        && retired.has(row.car) && retired.get(row.car)!.t - e.t < 240);
      return {
        entryId: entry.entryId, classId: entry.classId, driverIds: from.driverIds,
        position: row.position, classPosition: placed[entry.classId] = (placed[entry.classId] ?? 0) + 1,
        status: out, laps: row.lapTimes.length,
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
    // The winner led the lap that ended the race.
    if (rows.reduce((n, r) => n + r.led!, 0) < winner.laps) winner.led!++;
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
      if (event.type === 'flag' && event.note === 'safety')
        incidents.push({ kind: 'safety-car', lap: lapOf(event.t), tick: Math.round(event.t * TICK_RATE), entryIds: event.cars.map(c => es.entries[c].entryId) });
      if (event.type === 'failure' && event.note === 'retired') {
        const row = rows.find(r => r.entryId === es.entries[event.cars[0]].entryId)!;
        incidents.push({ kind: row.reason === 'crash' ? 'crash' : 'failure', lap: lapOf(event.t), tick: Math.round(event.t * TICK_RATE), entryIds: [row.entryId] });
      }
    }
    return {
      setupId: setup.id, eventId: setup.eventId, session: setup.session, source,
      engine: { runner: 'endurance', rules: ENDURANCE_RULES, engine: ENGINE_VERSION },
      checksum: raceChecksum(race), ticks: race.tick, rows,
      pole: es.entries[0].entryId,
      ...(best && { fastestLap: { entryId: best.entryId, driverId: best.driverIds[0], ms: best.bestLapMs! } }),
      incidents, orders,
    };
  }

  return { plan, race, entries: es.entries, events, orders: taken, advance, result, dispose: () => race.dispose() };
}

/** The whole race at once, with the player's calls at their ticks. */
export async function runEnduranceRace(setup: RaceSetup, orders: RaceOrder[] = []): Promise<RaceResult> {
  const session = await startEnduranceRace(setup);
  try {
    const due = [...orders].sort((a, b) => a.tick - b.tick);
    let next = 0;
    while (!session.race.finished) {
      const now: RaceOrder[] = [];
      // An order carries the tick it took effect on, which is the one this step makes.
      while (next < due.length && due[next].tick <= session.race.tick + 1) now.push(due[next++]);
      session.advance(now);
    }
    return session.result();
  } finally { session.dispose(); }
}

/** For the viewer: the race in steps, with a frame for the picture every few ticks. */
export async function startEnduranceSession(setup: RaceSetup) {
  const session = await startEnduranceRace(setup, { frames: true });
  const { race } = session;
  const info = race.info();
  let played = false;
  return {
    info,
    initial: () => writeFrame(race),
    dispose: () => session.dispose(),
    advance(target: number, calls: RaceOrder[]) {
      if (!Number.isSafeInteger(target) || target < race.tick) throw Error('Invalid race tick');
      const frames = [], events = [], refused: { entryId: string; kind: string; reason: string }[] = [];
      let now = calls;
      const before = session.orders.length;
      played ||= calls.length > 0;
      while (!race.finished && race.tick < target) {
        const stepped = session.advance(now);
        for (const r of stepped.rejected) {
          const call = now.find(c => c.kind === r.command.type && c.value === r.command.value && session.entries[r.command.car]?.entryId === c.entryId);
          refused.push({ entryId: call?.entryId ?? '', kind: r.command.type, reason: r.reason });
        }
        now = [];
        events.push(...stepped.events);
        if (race.tick % info.frameTicks) continue;
        const frame = writeFrame(race);
        if (!frame.every(Number.isFinite)) throw Error('Invalid car pose');
        frames.push({ tick: race.tick, frame });
      }
      // The calls this packet took, at their ticks: the career finishes the race from them if the player leaves early.
      const packet = { type: 'frames' as const, frames, events, receipts: [], made: session.orders.slice(before), ...(refused.length && { refused }) };
      if (!race.finished) return { ...packet, result: undefined };
      const classification = raceResults(race).map(row => {
        const entry = session.entries[row.car];
        return { ...row, entryId: entry.entryId, driverId: entry.driver.id };
      });
      return { ...packet,
        result: { seed: setup.seed, ticks: race.tick, checksum: raceChecksum(race), classification, world: session.result(played ? 'played' : 'watched') } };
    },
  };
}

export const enduranceRunner: Runner = {
  id: 'endurance', rules: ENDURANCE_RULES, engine: ENGINE_VERSION,
  canRun: setup => typeof planOf(setup) !== 'string',
  run: (setup, orders) => runEnduranceRace(setup, orders),
  lapMs(setup, classId) {
    const plan = planOf(setup);
    if (typeof plan === 'string') return undefined;
    const measured = (lapTimes as Record<string, { lap: number }>)[plan.layout]?.lap;
    return measured && measured * LAP[plan.era][isPrototypeClass(classId) ? 0 : 1] * 1000;
  },
};
