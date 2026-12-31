import { createRace, createRaceContext, initPhysics, raceChecksum, raceResults, step, Track,
  TICK_RATE, writeFrame, type Race, type TrackDef } from 'race-manager-3d-engine';
import { lineBook } from './lineBook.ts';
import { stockRules } from '../rules/stock.ts';
import { cautionRules } from '../rules/caution.ts';
import { stockField } from './stockField.ts';
import { loadStockLayout, type StockTrial } from './stock.ts';
import type { RaceSummary, WorkerReply } from './protocol.ts';

// Only the wire format crosses between the v0.7 simulation and v0.5 viewer.
export async function stockContext(trial: StockTrial, definition: TrackDef) {
  if (definition.id !== trial.track) throw Error('Wrong Gen 4 layout');
  await initPhysics();
  return createRaceContext(new Track(definition), trial.cautions ? cautionRules(trial.track, { overtime: !!trial.overtime }) : stockRules(trial.track), await lineBook());
}

export function stockResult(race: Race): RaceSummary {
  const classification = raceResults(race).map((row, i) => {
    const entry = race.setup.entries[row.car];
    if (!('entryId' in entry) || typeof entry.entryId !== 'string') throw Error('Missing stock entry ID');
    const classified = row.status === 'finished'
      ? Number.isFinite(row.totalTime) && row.lapTimes.length + row.lapsDown === race.setup.laps
      : row.status === 'dnf' && race.events.some(e => e.type === 'failure' && (e.note === 'retired' || e.note === 'crash') && e.cars.includes(row.car));
    if (row.position !== i + 1 || !classified || row.lapTimes.some(t => !Number.isFinite(t) || t <= 0))
      throw Error('Incomplete stock finish at P' + (i + 1));
    return { ...row, entryId: entry.entryId, driverId: entry.driver.id };
  });
  if (new Set(classification.map(c => c.entryId)).size !== race.cars.length) throw Error('Invalid stock classification');
  return { seed: race.setup.seed, ticks: race.tick, checksum: raceChecksum(race), classification };
}

export async function startStockSession(trial: StockTrial, definition?: TrackDef) {
  const ctx = await stockContext(trial, definition ?? await loadStockLayout(trial.track));
  const race = createRace(ctx, stockField(trial), { frames: 'latest' });
  const info = race.info();
  return {
    info,
    initial: () => writeFrame(race),
    dispose: () => race.dispose(),
    advance(target: number): Extract<WorkerReply, { type: 'frames' }> {
      if (!Number.isSafeInteger(target) || target < race.tick || target > (trial.laps + (trial.overtime ? 30 : 0)) * (trial.cautions ? 400 : 180) * TICK_RATE)
        throw Error('Invalid stock tick');
      const frames = [], events = [];
      while (!race.finished && race.tick < target) {
        events.push(...step(race).events);
        if (race.tick % info.frameTicks) continue;
        const frame = writeFrame(race);
        if (!frame.every(Number.isFinite)) throw Error('Invalid stock pose');
        frames.push({ tick: race.tick, frame });
      }
      return { type: 'frames', frames, events, receipts: [], result: race.finished ? stockResult(race) : undefined };
    },
  };
}
