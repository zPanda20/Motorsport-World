import {
  createRace, raceChecksum, raceResults, step, TICK_RATE, writeFrame,
  type RaceContext, type RaceEvent, type Race,
} from 'race-manager-3d-engine';
import type { Order, Model } from './strategy.ts';
import type { Seat } from '../world/roster.ts';
import { isMixedTrack, validateMixed } from './multiclass.ts';
import { validateEndurance } from './lmp1.ts';
import { isEnduranceRules } from '../rules/lmp1.ts';
import { setup, teams } from './grid.ts';
import { TrafficCounter } from './traffic.ts';
import type { RaceSummary, WorkerReply, TrafficUpdate } from './protocol.ts';

const limit = 180 * setup.laps * TICK_RATE;
export type Field = { seed: number; laps: number; weather: string; entries: Seat[] };
const invalid = (v: unknown) => typeof v === 'number' && !Number.isFinite(v);

function summary(race: Race, team?: Model | null): RaceSummary {
  const setup = race.setup as Field;
  const results = raceResults(race);
  if (results.length !== setup.entries.length || (team === undefined && race.log.length)) throw Error('Unexpected classification or commands');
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
    } else if (row.status !== 'dnf' || !race.events.some(e => e.type === 'failure' && (e.note === 'retired' || e.note === 'crash') && e.cars.includes(row.car))) {
      throw Error('Unexplained retirement of ' + entry.entryId);
    }
    return { ...row, entryId: entry.entryId, driverId: entry.driver.id };
  });
  const result = { seed: setup.seed, ticks: race.tick, checksum: raceChecksum(race), classification };
  if (team === undefined) return result;
  return { ...result, team, orders: race.log.map(c => ({ ...c.value as Order, tick: c.tick })) };
}

export function startSession(ctx: RaceContext, watched: boolean, team?: Model | null, field?: Field) {
  const limit = (field ? (ctx.track.def.id === 'le-mans' ? 460 : 270) * field.laps : 180 * setup.laps) * TICK_RATE;
  if (team != null && !Object.hasOwn(teams, team)) throw Error('Unknown team');
  const grid = team === undefined ? setup : { ...setup, entries: setup.entries.map(entry => ({
    ...entry, calls: { managed: entry.model === team },
  })) };
  if (isEnduranceRules(ctx.rules)) {
    if (!field || team !== undefined) throw Error('Expected LMP1 and GTE grid');
    validateEndurance(field);
  } else if (ctx.rules.id === 'mixed') {
    if (!field || team !== undefined || !isMixedTrack(ctx.track.def.id)) throw Error('Expected mixed grid');
    validateMixed(field, ctx.track.def.id);
  } else {
    const expectedClass = ctx.rules.id === 'lmp900' ? 'lmp900' : 'c1';
    if ((field ?? grid).entries.some(e => e.classId !== expectedClass))
      throw Error('Grid does not match vehicle class');
  }
  const race = createRace(ctx, field ?? grid, { frames: watched ? 'latest' : 'none' });
  const info = race.info();
  const traffic = ctx.rules.id === 'mixed' && field ? new TrafficCounter(field.entries, race.lapLength) : null;
  let previous = traffic?.stats();
  return {
    info,
    initial: () => writeFrame(race),
    // A second, delegated race needs timing only, never a second 3D scene.
    timing: () => ({
      tick: race.tick, lap: Math.max(1, Math.min(race.setup.laps, race.cars[race.order[0]].lap)),
      order: [...race.order], finished: race.finished,
    }),
    dispose: () => race.dispose(),
    advance(target: number, orders: Order[] = []): Extract<WorkerReply, { type: 'frames' }> {
      if (!Number.isSafeInteger(target) || target < race.tick || target > limit) throw Error('Invalid target tick');
      if (orders.length && (race.finished || target === race.tick)) throw Error('No tick for orders');
      const commands = orders.map(order => ({
        car: setup.entries.findIndex(e => e.entryId === order.entryId), type: 'strategy', value: order,
      }));
      const receipts: Extract<WorkerReply, { type: 'frames' }>['receipts'] = [];
      const frames = [];
      const changes: TrafficUpdate[] = [];
      const events: RaceEvent[] = [];
      while (race.tick < target && !race.finished) {
        const before = race.tick;
        const next = step(race, commands);
        if (commands.length) {
          // Rejections and accepted commands are ordered within this one tick.
          for (const order of orders) {
            const refused = next.rejected.findIndex(r =>
              (r.command.value as Order).entryId === order.entryId &&
              (r.command.value as Order).pace === order.pace && (r.command.value as Order).stop === order.stop);
            const rejection = refused < 0 ? undefined : next.rejected.splice(refused, 1)[0].reason;
            receipts.push({ order, tick: race.tick, rejection });
          }
          commands.length = 0;
        }
        if (race.tick !== before + 1 || invalid(race.t) || next.events.some(e => invalid(e.t) || invalid(e.value)))
          throw Error('Invalid clock or event at tick ' + race.tick);
        events.push(...next.events);
        for (const car of race.cars) {
          if (field ? !Number.isFinite(car.x + car.z + car.v + car.s + car.d + car.progress + car.yaw)
            : Object.values(car).some(invalid)) throw Error('Non-finite car state at tick ' + race.tick);
        }
        if (traffic) {
          for (const event of next.events) traffic.event(event);
          if (race.tick % info.frameTicks === 0) {
            // Observe identical simulation ticks with or without a renderer.
            const cars = race.cars.map(car => ({
              progress: car.progress, active: race.racing(car), blue: (car.ext as { blue?: number }).blue ?? 0,
            }));
            traffic.sample(cars);
            const stats = traffic.stats();
            if (stats.passes !== previous!.passes || stats.contacts !== previous!.contacts ||
                stats.spins !== previous!.spins || stats.flagged !== previous!.flagged) {
              const first = !previous!.flagged && stats.flagged
                ? cars.find(c => c.active && c.blue && cars[c.blue - 1].active)!.blue - 1 : undefined;
              changes.push({ ...stats, tick: race.tick, first });
              previous = stats;
            }
          }
        }
        if (watched && race.tick % info.frameTicks === 0) {
          const frame = writeFrame(race);
          if (!frame.every(Number.isFinite)) throw Error('Invalid render frame');
          frames.push({ tick: race.tick, frame });
        }
      }
      if (!race.finished && race.tick >= limit) throw Error('Race exceeded tick limit');
      const result: RaceSummary | undefined = race.finished ? summary(race, team) : undefined;
      if (result && traffic) result.traffic = traffic.stats();
      return { type: 'frames', frames, events, receipts, result, traffic: changes.length ? changes : undefined };
    },
  };
}

// Replay only accepted decisions, stopping immediately before each command tick.
export function replayOrders(ctx: RaceContext, record: RaceSummary) {
  if (record.team === undefined || !record.orders) throw Error('Missing strategy record');
  const session = startSession(ctx, false, record.team);
  try {
    const log = record.orders;
    for (let i = 0; i < log.length;) {
      const tick = log[i].tick;
      session.advance(tick - 1);
      const batch = [];
      while (log[i]?.tick === tick) {
        const { tick: _, ...order } = log[i++];
        batch.push(order);
      }
      if (session.advance(tick, batch).receipts.some(r => r.rejection)) throw Error('Order replay failed');
    }
    return session.advance(limit).result!;
  } finally { session.dispose(); }
}

export function headless(ctx: RaceContext, team?: Model | null, orders: Order[] = []) {
  const session = startSession(ctx, false, team);
  try {
    const packet = session.advance(limit, orders);
    const failed = packet.receipts.find(r => r.rejection);
    if (failed) throw Error(failed.rejection);
    return packet.result!;
  } finally {
    session.dispose();
  }
}
