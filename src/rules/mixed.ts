import { approachCrossover, leaveRoom, raceSideBySide } from './passing.ts';
import { TICK_RATE, type Car, type DriveTarget, type Race, type RulesPlugin } from 'race-manager-3d-engine';
import type { Seat } from '../world/roster.ts';
import { prototypeRules } from './lmp900.ts';
import { isGtClass } from '../race/classes.ts';
import type { Draft } from './c1/slipstream.ts';

export const gtSize = { length: 4.9, width: 1.981, wheelbase: 2.65, height: 1.155 };
export type Traffic = Draft & { blue?: number; passedBy?: number[] };
const isGT = (car: Car) => isGtClass((car.entry as Seat).classId);

export function driveMixed(race: Race<Traffic>, car: Car<Traffic>, target: DriveTarget, closeRacing = false) {
  prototypeRules.drive!(race, car, target);
  raceSideBySide(race, car, target, closeRacing || race.cars.length === 40);
  leaveRoom(race, car, target, closeRacing && race.cars.length === 40);
  // The wider Spa trial had more cross-class contact with this rule.
  if (race.track.def.id === 'daytona') approachCrossover(race, car, target);
}

// Keep one collision world. The engine uses one body envelope, so take the
// longer GT and wider prototype. Each car gets its own grip-based speed line.
export const mixedRules: RulesPlugin<Traffic> = {
  ...prototypeRules, id: 'mixed', version: '8',
  vehicle: { ...prototypeRules.vehicle, length: gtSize.length, followGap: gtSize.length + 1 },
  channels: ['tow', 'off', 'blue', 'lastLap', 'bestLap'],
  channelValues: (_, car) => [car.ext.tow, car.off, car.ext.blue ?? 0,
    car.lapTimes.at(-1) ?? 0, car.lapTimes.length ? Math.min(...car.lapTimes) : 0],
  beforeTick(race, dt) {
    prototypeRules.beforeTick!(race, dt);
    for (const gt of race.cars) {
      if (!isGT(gt)) continue;
      gt.ext.blue = 0;
      let nearest = 55;
      if (!race.racing(gt) || gt.path !== 'main') continue;
      for (const p of race.cars) {
        if (isGT(p) || !race.racing(p) || p.path !== 'main' || p.progress <= gt.progress) continue;
        const gap = (gt.s - p.s + race.lapLength) % race.lapLength;
        if (gap > nearest) continue;
        // At 55 m, stop defending. The drive hook plans the passing
        // lane at closer range and preserves normal braking.
        nearest = gap;
        gt.ext.blue = p.idx + 1; // zero means clear
        gt.defendTimer = 0;
        gt.defendCooldown = Math.max(gt.defendCooldown, 0.5);
      }
    }
  },
  afterTick(race) {
    if (race.cars.length !== 40 || race.track.def.id !== 'daytona') return;
    // The engine confirms a pass once the leader has pulled clear. Scan
    // only this tick's new events, since confirmation can trail the move.
    for (let i = race.events.length - 1; i >= 0; i--) {
      const event = race.events[i];
      if (event.tick !== race.tick) break;
      if (event.type !== 'overtake') continue;
      const [a, b] = event.cars;
      const ahead = race.cars[a], behind = race.cars[b];
      if (ahead.lap <= 1 || behind.lap <= 1 || isGT(ahead) !== isGT(behind)) continue;
      // Per-car, per-opponent and bounded by the size of this grid.
      (behind.ext.passedBy ??= [])[a] = race.tick;
    }
  },
  mayPass(race, car, other) {
    const passed = car.ext.passedBy?.[other.idx];
    if (passed === undefined || other.off > 0 || other.state !== 'drive') return true;
    // Look for a run on the car that just went by. A strong exit or a
    // mistake by the leader can still open the door immediately.
    const remaining = 1 - (race.tick - passed) / (10 * TICK_RATE);
    return remaining <= 0 || car.v > other.v + remaining;
  },
  drive: driveMixed,
  // Once the winner takes the flag every remaining car finishes at its next
  // crossing. The engine records actual lap times, distance and laps down.
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some(c => c.finished),
};
