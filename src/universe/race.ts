// What goes into a race, and the quick model that turns it into a result without an engine.
import type { CalendarEvent, Ctx, Id, Incident, RaceEntry, RaceOrder, RaceResult, RaceSetup, ResultRow, Runner, World, WorldData } from './types.ts';
import { cycleOf, seriesDef } from './build.ts';
import { fieldOf, isPlayers } from './core.ts';
import { activeEffects, effectsOn } from './effects.ts';
import { asRaced } from './people.ts';
import { rngOf } from './rng.ts';
import { modules } from './modules.ts';
import { formatOf, setGrid } from './qualifying.ts';

const SPREAD = { spec: 0.0015, 'part-spec': 0.004, winter: 0.008, season: 0.012 } as const;
function seedOf(seed: number, id: string): number { let h = seed >>> 0; for (const c of id) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Championship order of the cars before this event, best first. */
function standingOrder(world: World, seriesId: Id, entryIds: Id[], driverOf: Map<Id, Id[]>): Id[] {
  const points = new Map<Id, number>();
  for (const s of world.standings) if (s.seriesId === seriesId) for (const r of s.drivers) points.set(r.id, r.points);
  const best = (e: Id) => Math.max(0, ...(driverOf.get(e) ?? []).map(d => points.get(d) ?? 0));
  return [...entryIds].sort((a, b) => best(b) - best(a) || a.localeCompare(b));
}

export function setupFor(world: World, data: WorldData, event: CalendarEvent, ctx: Ctx): RaceSetup {
  const def = seriesDef(data, event.seriesId);
  const cycle = cycleOf(world, data, event.seriesId) ?? def.cycles[0];
  const effects = activeEffects(world);
  const track = data.tracks.find(t => t.id === event.trackId);
  const entries: RaceEntry[] = fieldOf(world, data, event, ctx).map(({ entry, drivers }) => {
    const org = world.orgs[entry.orgId], cls = data.classes.find(c => c.id === entry.classId)!;
    const quality = (org.reputation - 50) / 50 + (entry.status === 'factory' ? 0.35 : 0) + entry.support * 0.1;
    const on = (stat: 'pace' | 'reliability') => effectsOn(world, { kind: 'entry', id: entry.id }, stat, effects).mul * effectsOn(world, { kind: 'org', id: org.id }, stat, effects).mul
      * effectsOn(world, { kind: 'make', id: entry.makeId }, stat, effects).mul * effectsOn(world, { kind: 'class', id: entry.classId }, stat, effects).mul;
    const round = (n: number) => Math.round(n * 1e5) / 1e5;
    const external = org.externalIds?.[def.screen] ?? org.externalIds?.[def.family];
    return {
      entryId: entry.id, orgId: org.id, classId: entry.classId, car: entry.car, number: (def.numberOwner === 'driver' && drivers[0].number) || entry.number,
      makeId: entry.makeId, modelId: entry.modelId, ...(entry.oneOff ?? entry.liveryId ? { liveryId: entry.oneOff ?? entry.liveryId } : {}),
      driverIds: drivers.map(p => p.id), ratings: drivers.map(p => asRaced(p, cls.discipline, data)),
      pace: round(entry.development * (1 + SPREAD[def.development] * quality) * on('pace')),
      reliability: round((0.9 + org.reputation / 500) * on('reliability')),
      team: { name: org.name, short: org.short, colours: org.colours, ...(external ? { externalId: external } : {}) },
      drivers: drivers.map(p => ({ name: p.name, code: p.code })),
      ...(isPlayers(world, org.id) ? { player: true } : {}),
    };
  });
  const seed = seedOf(world.seed, event.id);
  const sky = rngOf(seed, 'weather').next();
  const dryOnly = track?.kind === 'oval';
  const setup: RaceSetup = {
    id: event.id + '/race', eventId: event.id, session: 'race', seriesId: def.id, cycleId: cycle.id, trackId: event.trackId, year: event.year, seed,
    ...(event.race?.laps ?? cycle.race.laps ? { laps: event.race?.laps ?? cycle.race.laps } : {}),
    ...(event.race?.minutes ?? cycle.race.minutes ? { minutes: event.race?.minutes ?? cycle.race.minutes } : {}),
    weather: dryOnly || sky < 0.72 ? 'dry' : sky < 0.82 ? 'damp' : sky < 0.93 ? 'wet' : 'changing',
    ...(event.crown === 'le-mans' ? { night: true } : {}),
    entries,
    rules: { standing: standingOrder(world, def.id, entries.map(e => e.entryId), new Map(entries.map(e => [e.entryId, e.driverIds]))) },
  };
  setGrid(setup, data, formatOf(def, event.year, track));
  for (const m of modules) m.setup?.(world, setup, ctx);
  return setup;
}

const QUICK_RULES = 1;
/**
 * The quick model: every car gets a lap time from its class, car and drivers, qualifying and the race
 * each add their own luck, and some cars don't finish. No picture, a few milliseconds.
 */
export function quickRace(setup: RaceSetup, data: WorldData, orders: RaceOrder[] = []): RaceResult {
  const track = data.tracks.find(t => t.id === setup.trackId);
  const wet = setup.weather === 'wet' ? 1 : setup.weather === 'dry' ? 0 : 0.5;
  const cars = setup.entries.map(e => {
    const cls = data.classes.find(c => c.id === e.classId)!;
    const rng = rngOf(setup.seed, 'car', e.entryId);
    const avg = (k: 'pace' | 'consistency' | 'aggression' | 'racecraft' | 'starts') => e.ratings.reduce((n, r) => n + r[k], 0) / Math.max(1, e.ratings.length);
    const base = cls.basePace / e.pace * (1 + (90 - avg('pace')) * 0.0011);
    const wobble = 0.0012 + (100 - avg('consistency')) * 0.00006;
    const qualifying = base * (1 + rng.normal(0, wobble * 1.2));
    return { e, cls, rng, base, wobble, qualifying, avg };
  });
  // The grid is given, or set by qualifying: every class together, fastest first.
  const byQualifying = [...cars].sort((a, b) => a.qualifying - b.qualifying || a.e.entryId.localeCompare(b.e.entryId));
  const grid = setup.grid?.length ? setup.grid : byQualifying.map(c => c.e.entryId);
  const gridOf = new Map(grid.map((id, i) => [id, i + 1]));
  const lapSeconds = (track?.lapKm ?? 4) * (track?.kind === 'oval' ? 8.5 : 15);
  const fastest = Math.min(...cars.map(c => c.base), 9);
  const laps = setup.laps ?? Math.max(4, Math.round((setup.minutes ?? 15) * 60 / (lapSeconds * fastest)));
  const incidents: Incident[] = [];
  const raced = cars.map(c => {
    const g = gridOf.get(c.e.entryId) ?? cars.length;
    const start = (g - 1) * 0.00035 - (c.avg('starts') - 75) * 0.00002;
    const craft = -(c.avg('racecraft') - 70) * 0.00003;
    const time = c.base * (1 + c.rng.normal(0, c.wobble) + start + craft + wet * c.rng.normal(0, 0.003));
    const long = Math.min(3, Math.max(1, laps * lapSeconds / 3600));
    const failure = c.rng.next() < 0.045 * long / Math.max(0.5, c.e.reliability);
    const crash = !failure && c.rng.next() < (0.022 + wet * 0.025) * (c.avg('aggression') / 72) * (track?.kind === 'street' ? 1.4 : 1) * Math.sqrt(long);
    const outAt = failure || crash ? c.rng.int(laps) : laps;
    if (crash) {
      const big = c.rng.next() < 0.18;
      incidents.push({ kind: big ? 'big-crash' : 'crash', lap: outAt + 1, entryIds: [c.e.entryId] });
      if (c.rng.next() < (big ? 0.3 : 0.05)) {
        const personId = c.e.driverIds[c.rng.int(c.e.driverIds.length)];
        incidents.push({ kind: 'injury', lap: outAt + 1, entryIds: [c.e.entryId], personId, weeksOut: 1 + Math.round(c.rng.range(0, 1) ** 2 * (big ? 30 : 8)) });
      }
    } else if (failure) incidents.push({ kind: 'failure', lap: outAt + 1, entryIds: [c.e.entryId] });
    return { ...c, time, failure, crash, outAt, grid: g };
  });
  const lapMs = (factor: number) => lapSeconds * 1000 * factor;
  const finishers = raced.filter(c => !c.failure && !c.crash).sort((a, b) => a.time - b.time || a.e.entryId.localeCompare(b.e.entryId));
  const out = raced.filter(c => c.failure || c.crash).sort((a, b) => b.outAt - a.outAt || a.time - b.time || a.e.entryId.localeCompare(b.e.entryId));
  const leader = finishers[0]?.time ?? fastest;
  const classSeen: Record<Id, number> = {};
  const rows: ResultRow[] = [...finishers, ...out].map((c, i): ResultRow => {
    const done = !c.failure && !c.crash;
    const carLaps = done ? Math.min(laps, Math.max(1, Math.ceil(laps * leader / c.time - 1e-9))) : c.outAt;
    classSeen[c.e.classId] = (classSeen[c.e.classId] ?? 0) + 1;
    return {
      entryId: c.e.entryId, classId: c.e.classId, driverIds: c.e.driverIds, position: i + 1, classPosition: classSeen[c.e.classId],
      status: done ? 'finished' : 'retired', laps: carLaps, timeMs: done ? Math.round(lapMs(c.time) * carLaps) : null, grid: c.grid,
      bestLapMs: Math.round(lapMs(c.base * (1 - c.wobble * (0.6 + c.rng.next())))), stops: laps * lapSeconds > 1500 ? 1 + Math.floor(laps * lapSeconds / 2700) : 0,
      ...(done ? {} : { reason: c.crash ? 'crash' : 'mechanical' }),
    };
  });
  if (rows[0]) {
    const pole = rows.find(r => r.grid === 1);
    rows[0].led = Math.round(laps * 0.65);
    if (pole && pole !== rows[0]) pole.led = laps - rows[0].led; else rows[0].led = laps;
  }
  const quick = rows.filter(r => r.status === 'finished').sort((a, b) => a.bestLapMs! - b.bestLapMs! || a.entryId.localeCompare(b.entryId))[0];
  return {
    setupId: setup.id, eventId: setup.eventId, session: setup.session, source: 'quick',
    engine: { runner: 'quick', rules: QUICK_RULES, engine: 'none' },
    rows, ...(grid[0] ? { pole: grid[0] } : {}),
    ...(quick ? { fastestLap: { entryId: quick.entryId, driverId: quick.driverIds[0], ms: quick.bestLapMs! } } : {}),
    incidents, orders,
  };
}
export const quickRunner: Runner = { id: 'quick', rules: QUICK_RULES, engine: 'none', canRun: () => true, run: (setup, orders, data) => quickRace(setup, data, orders) };

/** Make any result safe to score: every car of the setup once, positions in order, class positions counted. */
export function tidy(setup: RaceSetup, result: RaceResult): RaceResult {
  const known = new Map(setup.entries.map(e => [e.entryId, e]));
  const seen = new Set<Id>();
  const rows = [...result.rows].sort((a, b) => a.position - b.position).filter(r => known.has(r.entryId) && !seen.has(r.entryId) && !!seen.add(r.entryId));
  for (const e of setup.entries) if (!seen.has(e.entryId)) rows.push({ entryId: e.entryId, classId: e.classId, driverIds: e.driverIds, position: 0, classPosition: 0, status: 'dns', laps: 0, timeMs: null });
  const count: Record<Id, number> = {};
  rows.forEach((r, i) => {
    const e = known.get(r.entryId)!;
    r.position = i + 1; r.classId = e.classId; r.classPosition = count[e.classId] = (count[e.classId] ?? 0) + 1;
    if (!r.driverIds?.length) r.driverIds = e.driverIds;
  });
  return { ...result, setupId: setup.id, eventId: setup.eventId, rows, incidents: result.incidents ?? [], orders: result.orders ?? [] };
}
