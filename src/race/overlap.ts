import { TICK_RATE } from 'race-manager-3d-engine';
import type { Pair, Series } from '../world/overlap.ts';
import { classify, raceContext, type Event } from './championship.ts';
import { startSession } from './session.ts';
import type { RaceSummary, RemoteTiming } from './protocol.ts';

// One worker owns both clocks. Only the selected session may allocate film.
// Position updates are time-stamped so playback buffering cannot leak the future.
export async function startPair(events: Record<Series, Event>, side: Series, watched: boolean) {
  const other = side === 'cup' ? 'trophy' : 'cup';
  const first = events[side], second = events[other];
  const primaryContext = await raceContext(first);
  const remoteContext = await raceContext(second);
  const primary = startSession(primaryContext, watched, undefined, first.field);
  const remote = startSession(remoteContext, false, undefined, second.field);
  let tick = 0;
  let remoteResult: RaceSummary | undefined;
  return {
    info: primary.info, initial: primary.initial,
    dispose() { primary.dispose(); remote.dispose(); },
    advance(target: number) {
      const packet = primary.advance(target);
      const updates: RemoteTiming[] = [];
      // After the watched finish, run out the remaining laps before returning
      // either report. No car is stepped beyond its own chequered flag.
      while (!remoteResult && (packet.result || tick < target)) {
        const boundary = (Math.floor(tick / TICK_RATE) + 1) * TICK_RATE;
        tick = packet.result ? boundary : Math.min(target, boundary);
        remoteResult = remote.advance(tick).result;
        if (watched && (remoteResult || tick === boundary)) updates.push(remote.timing());
      }
      if (updates.length) packet.updates = updates;
      if (packet.result && remoteResult) {
        const a = classify(first, packet.result), b = classify(second, remoteResult);
        packet.pair = side === 'cup' ? { cup: a, trophy: b } : { cup: b, trophy: a };
      }
      return packet;
    },
  };
}

export async function delegate(events: Record<Series, Event>): Promise<Pair> {
  const session = await startPair(events, 'cup', false);
  try {
    for (let tick = 1200; ; tick += 1200) {
      const packet = session.advance(tick);
      if (packet.pair) return packet.pair;
    }
  } finally { session.dispose(); }
}
