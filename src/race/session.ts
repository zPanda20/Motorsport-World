import {
  createRace, raceChecksum, raceResults, step, TICK_RATE, writeFrame,
  type RaceContext, type RaceEvent, type Race,
} from 'race-manager-3d-engine';
import { setup } from './grid.ts';
import type { RaceSummary, WorkerReply } from './protocol.ts';

const limit = 180 * setup.laps * TICK_RATE;
const invalid = (v: unknown) => typeof v === 'number' && !Number.isFinite(v);

function summary(race: Race): RaceSummary {
  const results = raceResults(race);
  if (results.length !== setup.entries.length || race.log.length) throw Error('Unexpected classification or commands');
  const seen = new Set<string>();
  const classification = results.map((row, i) => {
    const entry = setup.entries[row.car];
    if (!entry || seen.has(entry.entryId) || row.position !== i + 1 ||
        Object.values(row).some(invalid) || row.lapTimes.some(t => invalid(t) || t <= 0)) {
      throw Error('Invalid race result at position ' + (i + 1));
    }
    seen.add(entry.entryId);
    if (row.status === 'finished') {
      if (row.lapTimes.length + row.lapsDown !== setup.laps || row.totalTime === null || row.finishTime === null)
        throw Error('Incomplete race distance for ' + entry.entryId);
    } else if (row.status !== 'dnf' || !race.events.some(e => e.type === 'failure' && e.note === 'retired' && e.cars.includes(row.car))) {
      throw Error('Unexplained retirement of ' + entry.entryId);
    }
    return { ...row, entryId: entry.entryId, driverId: entry.driver.id };
  });
  return { seed: setup.seed, ticks: race.tick, checksum: raceChecksum(race), classification };
}

export function startSession(ctx: RaceContext, watched: boolean) {
  const race = createRace(ctx, setup, { frames: watched ? 'latest' : 'none' });
  const info = race.info();
  return {
    info,
    initial: () => writeFrame(race),
    dispose: () => race.dispose(),
    advance(target: number): Extract<WorkerReply, { type: 'frames' }> {
      if (!Number.isSafeInteger(target) || target < race.tick || target > limit) throw Error('Invalid target tick');
      const frames = [];
      const events: RaceEvent[] = [];
      while (race.tick < target && !race.finished) {
        const before = race.tick;
        const next = step(race);
        if (race.tick !== before + 1 || invalid(race.t) || next.events.some(e => invalid(e.t) || invalid(e.value)))
          throw Error('Invalid clock or event at tick ' + race.tick);
        events.push(...next.events);
        for (const car of race.cars) {
          if (Object.values(car).some(invalid)) throw Error('Non-finite car state at tick ' + race.tick);
        }
        if (watched && race.tick % info.frameTicks === 0) {
          const frame = writeFrame(race);
          if (!frame.every(Number.isFinite)) throw Error('Invalid render frame');
          frames.push({ tick: race.tick, frame });
        }
      }
      if (!race.finished && race.tick >= limit) throw Error('Race exceeded tick limit');
      return { type: 'frames', frames, events, result: race.finished ? summary(race) : undefined };
    },
  };
}

export function headless(ctx: RaceContext) {
  const session = startSession(ctx, false);
  try {
    return session.advance(limit).result!;
  } finally {
    session.dispose();
  }
}
