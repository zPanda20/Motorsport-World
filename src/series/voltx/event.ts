// A world race as a VoltX weekend, and VoltX's result as the world's. The runner and the race screen both go through
// here, so a race that is watched and the same race without a picture are set up alike.
import type { CarResult, Entry, LoggedCommand } from 'race-manager-3d-engine';
import config from '../../../content/generated/voltx/config/street.json' with { type: 'json' };
import { ALL_MAKES, GARAGE_ONLY, MAKES } from '../../../content/generated/voltx/data/makes.ts';
import type { EventSetup, QualifyingLap, SeriesSwitches, StreetCalls, StreetConditions } from '../../../content/generated/voltx/shared/street.ts';
import type { Id, RaceOrder, RaceResult, RaceSetup, ResultRow } from '../../universe/types.ts';

export const RUNNER = 'voltx';
/** Bump when the same setup would give another race: VoltX's rules version is part of it. */
export const RULES_VERSION = 27;

/** What module.ts puts in `setup.rules.voltx`. Left out, the race has no extras. */
export type VoltxRules = { series?: SeriesSwitches; conditions?: StreetConditions };

export type TrackKey = string;
export type Weekend = {
  track: TrackKey; event: EventSetup; series: SeriesSwitches;
  /** VoltX's team id of every entry, in the order of `setup.entries`. */
  teams: string[];
};

const RAIN = { dry: undefined, damp: 'showers', wet: 'wet', changing: 'any' } as const;

/** VoltX finds colours, chassis and paint by its own team ids. A team it does not know races as one of its garage makes. */
function teamsOf(setup: RaceSetup): string[] {
  const known = new Set(ALL_MAKES.map(make => make.id));
  const taken = new Set(setup.entries.map(entry => entry.team.externalId).filter((id): id is string => !!id && known.has(id)));
  const spare = [...GARAGE_ONLY, ...MAKES].map(make => make.id).filter(id => !taken.has(id));
  const given = new Map<Id, string>();
  return setup.entries.map(entry => {
    const own = entry.team.externalId;
    if (own && known.has(own)) return own;
    if (!given.has(entry.orgId)) given.set(entry.orgId, spare[given.size % spare.length]!);
    return given.get(entry.orgId)!;
  });
}

/** The car's pace as rating points: VoltX has one car for all, so a quicker car is a quicker driver to it. */
const carPoints = (pace: number) => ((pace - 1) * 25) / config.paceSpread;
const clamp = (value: number) => Math.max(30, Math.min(100, Math.round(value)));

export function weekendOf(setup: RaceSetup, trackKey: TrackKey): Weekend {
  const rules = (setup.rules.voltx ?? {}) as VoltxRules;
  const teams = teamsOf(setup);
  const entries: Entry[] = setup.entries.map((entry, i) => {
    const ratings = entry.ratings[0]!;
    return {
      driver: {
        id: entry.driverIds[0]!, name: entry.drivers[0]!.name, code: entry.drivers[0]!.code, team: teams[i]!,
        // A number that starts with 0 keeps its value: VoltX's numbers are numbers.
        number: Number(entry.number) || i + 1,
        ratings: {
          pace: clamp(ratings.pace + carPoints(entry.pace)), racecraft: clamp(ratings.racecraft), aggression: clamp(ratings.aggression),
          consistency: clamp(ratings.consistency), starts: clamp(ratings.starts),
        },
      },
      calls: {},
    };
  });
  const rain = RAIN[setup.weather];
  const conditions: StreetConditions = { ...rules.conditions, ...(rain && { rain }) };
  // VoltX derives its sessions' seeds as seed * 16 + n and takes seeds up to 2^27.
  const event: EventSetup = { seed: setup.seed % 2 ** 27, laps: setup.laps ?? config.race.laps, entries, ...(Object.keys(conditions).length > 0 && { conditions }) };
  return { track: trackKey, event, series: rules.series ?? {}, teams };
}

/** The player's race plan for a car is an order at tick 0. */
export const PLAN = 'plan';

/** What VoltX's weekend gave, however it was run. Cars are named by their place on the grid. */
export type Outcome = { qualifying: QualifyingLap[][]; grid: number[]; calls: StreetCalls[]; results: CarResult[]; commands: LoggedCommand[]; ticks: number; checksum: string };

const CRASHES = /crash|damage|wall|contact|spin/i;

export function resultOf(setup: RaceSetup, outcome: Outcome, source: RaceResult['source'], engine: string): RaceResult {
  const entryOf = (car: number) => setup.entries[outcome.grid[car]!]!;
  const laps = setup.laps ?? config.race.laps;
  const rows: ResultRow[] = [...outcome.results].sort((a, b) => a.position - b.position).map((result, i) => {
    const entry = entryOf(result.car);
    const finished = result.status === 'finished';
    return {
      entryId: entry.entryId, classId: entry.classId, driverIds: entry.driverIds, position: i + 1, classPosition: i + 1,
      status: finished ? 'finished' : 'retired',
      laps: finished ? laps - result.lapsDown : result.lapTimes.length,
      timeMs: result.totalTime === null ? null : Math.round(result.totalTime * 1000),
      grid: result.gridPosition,
      ...(result.bestLap !== null && { bestLapMs: Math.round(result.bestLap * 1000) }),
      ...(result.penalty > 0 && { penaltyMs: Math.round(result.penalty * 1000) }),
      ...(typeof result.extra?.stops === 'number' && { stops: result.extra.stops }),
      ...(!finished && { reason: CRASHES.test(result.note ?? '') ? 'crash' : (result.note ?? 'mechanical') }),
    };
  });
  // The fastest lap of the race, whoever set it. The points table says who scores for it.
  const quickest = outcome.results.filter(result => result.bestLap !== null).sort((a, b) => a.bestLap! - b.bestLap! || a.car - b.car)[0];
  const orders: RaceOrder[] = [
    ...outcome.calls.flatMap((calls, car) => (Object.keys(calls).length > 0 ? [{ tick: 0, entryId: entryOf(car).entryId, kind: PLAN, value: calls }] : [])),
    ...outcome.commands.map(command => ({ tick: command.tick, entryId: entryOf(command.car).entryId, kind: command.type, value: command.value })),
  ];
  return {
    setupId: setup.id, eventId: setup.eventId, session: setup.session, source,
    engine: { runner: RUNNER, rules: RULES_VERSION, engine },
    checksum: outcome.checksum, ticks: outcome.ticks,
    rows,
    pole: entryOf(0).entryId,
    ...(quickest && { fastestLap: { entryId: entryOf(quickest.car).entryId, driverId: entryOf(quickest.car).driverIds[0]!, ms: Math.round(quickest.bestLap! * 1000) } }),
    incidents: rows.filter(row => row.status === 'retired').map(row => ({ kind: row.reason === 'crash' ? 'crash' as const : 'failure' as const, lap: row.laps + 1, entryIds: [row.entryId] })),
    orders,
  };
}
