import {
  createRace, ENGINE_VERSION, raceChecksum, raceResults,
  step, TICK_RATE, type CarResult, type RaceContext, type RaceSetup,
} from 'race-manager-3d-engine';
import { prepareContext } from './context.ts';
import { smokeRules } from '../rules/c1/rules.ts';

export const prepareSmoke = () => prepareContext(smokeRules);

// Stable keys belong to the fixture. Only the engine uses temporary grid indices.
function seat(number: number, code: string, pace: number) {
  return {
    entryId: `m0-mazda-${number}`,
    seatId: `mazda-seat-${number}`,
    livery: 'mazda-motorsports-1',
    driver: {
      id: `test-${number}`, team: 'mazda-motorsports', name: `Test ${number}`, code, number,
      ratings: { pace, aggression: 60, starts: 80, consistency: 85, racecraft: 75 },
    },
    calls: {},
  };
}

const setup = {
  seed: 27, weather: 'dry', laps: 1,
  entries: [seat(27, 'ONE', 80), seat(28, 'TWO', 75)],
} satisfies RaceSetup;

function nonFinite(value: unknown) {
  return typeof value === 'number' && !Number.isFinite(value);
}

export function classify(results: CarResult[]) {
  const grid = setup.entries;
  if (results.length !== grid.length) throw new Error('Missing or extra result');
  const seen = new Set<string>();
  return results.map((result, rank) => {
    const entry = grid[result.car];
    if (!entry || seen.has(entry.entryId)) throw new Error('Unknown or duplicate car');
    seen.add(entry.entryId);
    // The engine can signal finished on its internal timeout. Require two real finishes.
    if (result.status !== 'finished' || result.position !== rank + 1 || result.lapsDown !== 0 ||
        result.lapTimes.length !== setup.laps || result.lapTimes.some(t => !Number.isFinite(t) || t <= 0) ||
        result.totalTime === null || result.finishTime === null || result.bestLap === null ||
        Object.values(result).some(nonFinite)) {
      throw new Error(`Invalid or unfinished result for ${entry.entryId}`);
    }
    return { entryId: entry.entryId, driverId: entry.driver.id, ...result };
  });
}

export function runSmoke(ctx: RaceContext, tickLimit = 180 * TICK_RATE) {
  const race = createRace(ctx, setup, { frames: 'none' });
  try {
    for (let tick = 1; !race.finished; tick++) {
      if (tick > tickLimit) throw new Error(`Race exceeded ${tickLimit} ticks`);
      const { events } = step(race);
      if (race.tick !== tick || !Number.isFinite(race.t) || events.some(e => nonFinite(e.t) || nonFinite(e.value))) {
        throw new Error(`Invalid simulation step at tick ${tick}`);
      }
      for (const car of race.cars) {
        if (Object.values(car).some(nonFinite) || car.lapTimes.some(nonFinite) ||
            nonFinite(car.pace.asphalt) || nonFinite(car.grip.asphalt)) {
          throw new Error(`Non-finite state for car ${car.idx} at tick ${tick}`);
        }
      }
    }
    return {
      engine: ENGINE_VERSION, track: ctx.track.def.id, rules: ctx.rules.version,
      seed: setup.seed, weather: setup.weather, laps: setup.laps, commands: race.log,
      ticks: race.tick, checksum: raceChecksum(race), classification: classify(raceResults(race)),
    };
  } finally {
    race.dispose();
  }
}
