import { raceChecksum, raceResults, writeFrame } from 'race-manager-3d-engine';
import type { RaceOrder, RaceSetup } from '../universe/types.ts';
import { startOpenRace } from './open.ts';
import type { WorldSession } from './formats.ts';

/** A GP1, R500 or stock car race of the world, run in steps for the viewer. */
export async function startOpenSession(setup: RaceSetup): Promise<WorldSession> {
  const session = await startOpenRace(setup, { frames: true });
  const { race } = session;
  const info = race.info();
  const given: RaceOrder[] = [];
  return {
    info,
    initial: () => writeFrame(race),
    dispose: () => session.dispose(),
    advance(target, calls) {
      if (!Number.isSafeInteger(target) || target < race.tick) throw Error('Invalid race tick');
      const frames = [], events = [];
      let orders = calls.map(call => ({ ...call, tick: race.tick }));
      given.push(...orders);
      while (!race.finished && race.tick < target) {
        events.push(...session.advance(orders).events);
        orders = [];
        if (race.tick % info.frameTicks) continue;
        const frame = writeFrame(race);
        if (!frame.every(Number.isFinite)) throw Error('Invalid car pose');
        frames.push({ tick: race.tick, frame });
      }
      if (!race.finished) return { type: 'frames', frames, events, receipts: [] };
      const classification = raceResults(race).map(row => {
        const entry = session.entries[row.car];
        return { ...row, entryId: entry.entryId, driverId: entry.driver.id };
      });
      const world = session.result(given, given.length ? 'played' : 'watched');
      return { type: 'frames', frames, events, receipts: [],
        result: { seed: setup.seed, ticks: race.tick, checksum: raceChecksum(race), classification, world } };
    },
  };
}
