// Qualifying: who starts where. Every format is a few timed laps on paper, from the car, the driver and the
// luck of the lap, so it costs nothing and is the same for every series. The race itself runs in the engine.
//
// Only the grid and the format's name are kept on the setup. The laps can always be worked out again from the
// setup (`qualifyingOf`), which is how the race page shows them.
import type { Id, RaceEntry, RaceSetup, SeriesDef, TrackRef, WorldData } from './types.ts';
import { rngOf } from './rng.ts';
import { runners } from './runners.ts';

/** Luke's list: the formats of 25 years of Formula 1 and of Formula E. */
export const qualifyingFormats = {
  session: 'Open session',
  'one-shot': 'One lap each, in championship order',
  knockout: 'Knockout: Q1, Q2 and Q3',
  'groups-shootout': 'Two groups, then a shootout of the best five from each',
  'groups-duels': 'Two groups, then duels between the best four from each',
} as const;
export type QualifyingFormat = keyof typeof qualifyingFormats;
export const isFormat = (value: unknown): value is QualifyingFormat => typeof value === 'string' && Object.hasOwn(qualifyingFormats, value);

/** A lap, or none: a spin, or a lap that was taken away. `through`: goes on to the next part. */
export type QualifyingRow = { entryId: Id; ms: number | null; through?: true };
/** One part of qualifying, quickest first. In `duels` the rows come in pairs, winner first. */
export type QualifyingStage = { name: string; rows: QualifyingRow[]; duels?: true };
export type ClassQualifying = { classId: Id; stages: QualifyingStage[]; grid: Id[] };
export type Qualifying = { format: QualifyingFormat; classes: ClassQualifying[]; grid: Id[] };

/**
 * The format a series uses in a year, where the series doesn't name one (Claude's choice, after the real ones):
 * GP1 an open hour until 2002, one lap each until 2005, then Q1 to Q3. R500 one car at a time on ovals, and on
 * road circuits groups with a shootout from 2005. Stock cars one car at a time on ovals. Endurance and GT3 an
 * open session. VoltX and RallyX set their own grids.
 */
export function formatOf(def: SeriesDef, year: number, track?: TrackRef): QualifyingFormat | null {
  if (def.resultsOnly || def.qualifies) return null;
  if (def.qualifying) return def.qualifying;
  const oval = track?.kind === 'oval';
  switch (def.runner) {
    case 'gp1': return year < 2003 ? 'session' : year < 2006 ? 'one-shot' : 'knockout';
    case 'r500': return oval ? 'one-shot' : year < 2005 ? 'session' : 'groups-shootout';
    case 'stock': return oval ? 'one-shot' : 'session';
    case 'gt3': case 'endurance': return 'session';
    default: return null;
  }
}

const WET = { dry: 1, damp: 1.04, wet: 1.12, changing: 1.06 } as const;

type Lap = (entry: RaceEntry, run: string, road: number) => number | null;

/** The quick model's lap, for a series whose runner has none of its own. */
function quickLapMs(setup: RaceSetup, data: WorldData, classId: Id): number {
  const track = data.tracks.find(t => t.id === setup.trackId), cls = data.classes.find(c => c.id === classId);
  return (track?.lapKm ?? 4) * (track?.kind === 'oval' ? 8.5 : 15) * 1000 * (cls?.basePace ?? 1);
}

function lapOf(setup: RaceSetup, data: WorldData): Lap {
  const def = data.series.find(s => s.id === setup.seriesId), runner = runners.find(r => r.id === def?.runner);
  const reference = new Map<Id, number>();
  const wet = WET[setup.weather], slippery = wet > 1 ? 2 : 1;
  return (entry, run, road) => {
    if (!reference.has(entry.classId)) reference.set(entry.classId, runner?.lapMs?.(setup, entry.classId) ?? quickLapMs(setup, data, entry.classId));
    // The quickest of a car's drivers qualifies it.
    const driver = entry.ratings.reduce((best, r) => r.pace > best.pace ? r : best, entry.ratings[0]);
    const rng = rngOf(setup.seed, 'qualifying', run, entry.entryId);
    const loose = 100 - (driver?.consistency ?? 75);
    if (rng.next() < (0.006 + loose * 0.0003) * slippery) return null;
    const slip = rng.next() < (0.05 + loose * 0.002) * slippery ? rng.range(0.003, 0.012) : 0;
    const spread = (0.001 + loose * 0.00004) * slippery;
    return Math.round(reference.get(entry.classId)! / entry.pace * (1 - 0.00035 * ((driver?.pace ?? 75) - 75)) * wet * road * (1 + rng.normal(0, spread) + slip));
  };
}

type Timed = { entry: RaceEntry; ms: number | null };
const byTime = (a: Timed, b: Timed) => (a.ms ?? Infinity) - (b.ms ?? Infinity);
const rows = (list: Timed[], through = 0): QualifyingRow[] => list.map((t, i) => ({ entryId: t.entry.entryId, ms: t.ms, ...(i < through ? { through: true as const } : {}) }));
const ids = (list: Timed[]) => list.map(t => t.entry.entryId);

/** A session in which everyone gets `runs` laps and the best one counts. The road gets quicker as it rubbers in. Ties keep the order they came in. */
function timed(lap: Lap, entries: RaceEntry[], name: string, runs: number): Timed[] {
  return entries.map(entry => {
    let ms: number | null = null;
    for (let run = 0; run < runs; run++) {
      const time = lap(entry, name + '/' + run, 1 - 0.001 * run);
      if (time !== null && (ms === null || time < ms)) ms = time;
    }
    return { entry, ms };
  }).sort(byTime);
}

type Made = { stages: QualifyingStage[]; grid: Id[] };
function session(lap: Lap, entries: RaceEntry[]): Made {
  const all = timed(lap, entries, 'session', 3);
  return { stages: [{ name: 'Qualifying', rows: rows(all) }], grid: ids(all) };
}

/** One lap each. The championship leader goes first, on the dirtiest road. */
function oneShot(lap: Lap, entries: RaceEntry[]): Made {
  const all = entries.map((entry, i) => ({ entry, ms: lap(entry, 'one-shot', 1 - 0.002 * i / Math.max(1, entries.length - 1)) })).sort(byTime);
  return { stages: [{ name: 'Qualifying', rows: rows(all) }], grid: ids(all) };
}

/** Q1, Q2 and Q3: the slowest drop out of each part, ten fight for pole. A small field has two parts, a tiny one a session. */
function knockout(lap: Lap, entries: RaceEntry[]): Made {
  const n = entries.length;
  if (n < 8) return session(lap, entries);
  const last = n >= 15 ? 10 : Math.min(6, Math.floor(n / 2));
  const cuts = n >= 15 ? [n - Math.ceil((n - last) / 2), last] : [last];
  const stages: QualifyingStage[] = [], out: Timed[][] = [];
  let left = entries;
  cuts.forEach((keep, part) => {
    const result = timed(lap, left, 'q' + (part + 1), 2);
    stages.push({ name: 'Q' + (part + 1), rows: rows(result, keep) });
    out.unshift(result.slice(keep));
    left = result.slice(0, keep).map(t => t.entry);
  });
  const final = timed(lap, left, 'q' + (cuts.length + 1), 2);
  stages.push({ name: 'Q' + (cuts.length + 1), rows: rows(final) });
  return { stages, grid: [...ids(final), ...out.flatMap(ids)] };
}

/** Two groups by championship order, odd and even. */
function groups(lap: Lap, entries: RaceEntry[], through: number) {
  const a = timed(lap, entries.filter((_, i) => i % 2 === 0), 'group-a', 2), b = timed(lap, entries.filter((_, i) => i % 2 === 1), 'group-b', 2);
  const stages: QualifyingStage[] = [{ name: 'Group A', rows: rows(a, through) }, { name: 'Group B', rows: rows(b, through) }];
  /** Those who didn't go through, side by side: the group of the car on pole takes the cleaner side of the grid. */
  const rest = (pole: Id) => {
    const [first, second] = a.some(t => t.entry.entryId === pole) ? [a, b] : [b, a];
    const out: Id[] = [];
    for (let i = through; i < Math.max(a.length, b.length); i++) for (const group of [first, second]) if (group[i]) out.push(group[i].entry.entryId);
    return out;
  };
  return { a, b, stages, rest };
}

function groupsShootout(lap: Lap, entries: RaceEntry[]): Made {
  if (entries.length < 8) return session(lap, entries);
  const through = Math.min(5, Math.floor(entries.length / 4));
  const { a, b, stages, rest } = groups(lap, entries, through);
  // The slowest of them goes first.
  const order = [...a.slice(0, through), ...b.slice(0, through)].sort(byTime).reverse();
  const shootout = order.map((t, i) => ({ entry: t.entry, ms: lap(t.entry, 'shootout', 1 - 0.001 * i / order.length) })).sort(byTime);
  stages.push({ name: 'Shootout', rows: rows(shootout) });
  return { stages, grid: [...ids(shootout), ...rest(shootout[0].entry.entryId)] };
}

function groupsDuels(lap: Lap, entries: RaceEntry[]): Made {
  if (entries.length < 10) return groupsShootout(lap, entries);
  const { a, b, stages, rest } = groups(lap, entries, 4);
  /** One lap each, side by side on the clock. Without a lap from either, the one who was quicker before goes on. */
  const duel = (name: string, pairs: [Timed, Timed][]) => {
    const done = pairs.map(([x, y], i) => [x, y].map(t => ({ entry: t.entry, ms: lap(t.entry, name + '/' + i, 1) })).sort(byTime) as [Timed, Timed]);
    stages.push({ name, duels: true, rows: done.flatMap(([won, lost]) => [{ entryId: won.entry.entryId, ms: won.ms, through: true as const }, { entryId: lost.entry.entryId, ms: lost.ms }]) });
    return { winners: done.map(d => d[0]), losers: done.map(d => d[1]).sort(byTime) };
  };
  const quarters = duel('Quarter-finals', [[a[0], a[3]], [a[1], a[2]], [b[0], b[3]], [b[1], b[2]]]);
  const semis = duel('Semi-finals', [[quarters.winners[0], quarters.winners[1]], [quarters.winners[2], quarters.winners[3]]]);
  const final = duel('Final', [[semis.winners[0], semis.winners[1]]]);
  const top = [final.winners[0], final.losers[0], ...semis.losers, ...quarters.losers];
  return { stages, grid: [...ids(top), ...rest(top[0].entry.entryId)] };
}

const RUN = { session, 'one-shot': oneShot, knockout, 'groups-shootout': groupsShootout, 'groups-duels': groupsDuels } as const;

/** Qualifying for a setup: each class by itself, the quickest class at the front. */
export function qualify(setup: RaceSetup, data: WorldData, format: QualifyingFormat): Qualifying {
  const lap = lapOf(setup, data);
  const standing = new Map(((setup.rules.standing as Id[] | undefined) ?? []).map((id, i) => [id, i]));
  const pace = (classId: Id) => data.classes.find(c => c.id === classId)?.basePace ?? 1;
  const classIds = [...new Set(setup.entries.map(e => e.classId))].sort((x, y) => pace(x) - pace(y) || x.localeCompare(y));
  const classes = classIds.map(classId => {
    const entries = setup.entries.filter(e => e.classId === classId)
      .sort((x, y) => (standing.get(x.entryId) ?? 1e9) - (standing.get(y.entryId) ?? 1e9) || x.entryId.localeCompare(y.entryId));
    const made = RUN[format](lap, entries);
    return { classId, stages: made.stages, grid: made.grid };
  });
  return { format, classes, grid: classes.flatMap(c => c.grid) };
}

/** Hold qualifying and put the grid on the setup. Without a format the setup is left alone, and the race's runner sets the grid. */
export function setGrid(setup: RaceSetup, data: WorldData, format: QualifyingFormat | null): void {
  delete setup.grid;
  delete setup.rules.qualifying;
  if (!format || setup.entries.length < 2) return;
  setup.grid = qualify(setup, data, format).grid;
  setup.rules.qualifying = format;
}

/** The laps behind a setup's grid, or null when its grid came from somewhere else (an older version of the game, or the series itself). */
export function qualifyingOf(setup: RaceSetup, data: WorldData): Qualifying | null {
  const format = setup.rules.qualifying;
  if (!isFormat(format) || !setup.grid) return null;
  const again = qualify(setup, data, format);
  return again.grid.length === setup.grid.length && again.grid.every((id, i) => id === setup.grid![i]) ? again : null;
}
