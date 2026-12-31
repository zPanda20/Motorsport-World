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
      const made = calls.map(call => ({ ...call, tick: race.tick }));
      const refused: { entryId: string; kind: string; reason: string }[] = [];
      let orders = made;
      given.push(...made);
      while (!race.finished && race.tick < target) {
        const stepped = session.advance(orders);
        events.push(...stepped.events);
        for (const r of stepped.rejected) refused.push({ entryId: session.entries[r.command.car!].entryId, kind: r.command.type, reason: r.reason });
        orders = [];
        if (race.tick % info.frameTicks) continue;
        const frame = writeFrame(race);
        if (!frame.every(Number.isFinite)) throw Error('Invalid car pose');
        frames.push({ tick: race.tick, frame });
      }
      if (!race.finished) return { type: 'frames', frames, events, receipts: [], made, refused };
      const classification = raceResults(race).map(row => {
        const entry = session.entries[row.car];
        return { ...row, entryId: entry.entryId, driverId: entry.driver.id };
      });
      const world = session.result(given, given.length ? 'played' : 'watched');
      return { type: 'frames', frames, events, receipts: [], made, refused,
        result: { seed: setup.seed, ticks: race.tick, checksum: raceChecksum(race), classification, world } };
    },
  };
}
