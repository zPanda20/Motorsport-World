// A VoltX weekend without a picture: qualifying in groups and a shootout, then the race, all with VoltX's own rules.
// The same setup and orders give the same result as the race screen does (tests/voltx.test.ts).
import { rolls } from '../../rules/rolling.ts';
import { createRace, createRaceContext, ENGINE_VERSION, initPhysics, raceChecksum, raceResults, step, Track, type Command, type RaceContext, type TrackDef } from 'race-manager-3d-engine';
import { qualify, type QualifyingLap, type StreetCalls, type StreetSetup } from '../../../content/generated/voltx/shared/street.ts';
import { street } from '../../../content/generated/voltx/rules/street/index.ts';
import { bern, monaco, tempelhof, tempelhofClockwise } from '../../../content/generated/voltx/tracks/index.ts';
import { PARC } from '../../../content/generated/voltx/tracks/parc.ts';
import { lineBook } from '../../race/lineBook.ts';
import type { RaceOrder, RaceResult, RaceSetup, Runner, WorldData } from '../../universe/types.ts';
import { PLAN, resultOf, RULES_VERSION, RUNNER, weekendOf, type Outcome } from './event.ts';
import { SERIES } from './field.ts';

export const DEFS: Record<string, TrackDef> = {
  monaco, bern, tempelhof, 'tempelhof-clockwise': tempelhofClockwise,
  ...Object.fromEntries(Object.entries(PARC).map(([key, { def }]) => [key, def])),
};
export const trackKeys = Object.keys(DEFS);

/** A double-header runs the same circuit twice. */
const built = new Map<string, { track: Track; race: RaceContext }>();
async function circuit(key: string) {
  let found = built.get(key);
  if (!found) {
    const track = new Track(DEFS[key]!);
    found = { track, race: createRaceContext(track, rolls(street, 'prototype'), await lineBook()) };
    if (built.size >= 2) built.delete(built.keys().next().value!);
    built.set(key, found);
  }
  return found;
}

export const trackKeyOf = (setup: RaceSetup, data: WorldData): string | null => {
  const source = data.tracks.find(track => track.id === setup.trackId)?.source;
  return source?.catalogue === 'voltx' && Object.hasOwn(DEFS, source.key) ? source.key : null;
};

/** The whole weekend. `orders` are the player's: a plan at tick 0 and live calls at their ticks. */
export async function runWeekend(setup: RaceSetup, orders: readonly RaceOrder[], trackKey: string): Promise<Outcome> {
  await initPhysics();
  const { track, race: context } = await circuit(trackKey);
  const { event, series } = weekendOf(setup, trackKey);
  const place = new Map(setup.entries.map((entry, i) => [entry.entryId, i]));
  for (const order of orders) if (order.kind === PLAN) event.entries[place.get(order.entryId)!]!.calls = order.value as StreetCalls;

  // VoltX always sets its own grid: groups, then a shootout. A grid from the world is not used, here or on the screen.
  const done = qualify(track, event);
  const qualifying: QualifyingLap[][] = done.sessions.map(({ laps }) => laps);
  const grid = done.race.entries;
  const raceSetup = done.race.setup;
  (raceSetup as StreetSetup).series = series;

  const car = new Map(grid.map((entry, i) => [setup.entries[entry]!.entryId, i]));
  const commands: Command[] = orders.filter(order => order.kind !== PLAN).map(order => ({ tick: order.tick, car: car.get(order.entryId)!, type: order.kind, value: order.value }));
  const race = createRace(context, raceSetup, { frames: 'none' });
  try {
    step(race, commands);
    while (!race.finished) step(race);
    return { qualifying, grid, calls: raceSetup.entries.map(entry => entry.calls as StreetCalls), results: raceResults(race), commands: JSON.parse(JSON.stringify(race.log)), ticks: race.tick, checksum: raceChecksum(race) };
  } finally {
    race.dispose();
  }
}

export const voltxRunner: Runner = {
  id: RUNNER, rules: RULES_VERSION, engine: ENGINE_VERSION,
  canRun: (setup, data) => setup.seriesId === SERIES && setup.entries.length > 1 && setup.entries.every(entry => entry.driverIds.length > 0) && trackKeyOf(setup, data) !== null,
  async run(setup, orders, data): Promise<RaceResult> {
    return resultOf(setup, await runWeekend(setup, orders, trackKeyOf(setup, data)!), 'engine', ENGINE_VERSION);
  },
};
