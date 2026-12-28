import { approachCrossover, leaveRoom, raceSideBySide } from './passing.ts';
import type { Car, RulesPlugin } from 'race-manager-3d-engine';
import type { Seat } from '../world/roster.ts';
import { prototypeRules } from './lmp900.ts';
import type { Draft } from './c1/slipstream.ts';

export const gtSize = { length: 4.9, width: 1.981, wheelbase: 2.65, height: 1.155 };
type Traffic = Draft & { blue?: number };
const isGT = (car: Car) => (car.entry as Seat).classId === 'gt1';

// Keep one collision world. The engine uses one body envelope, so take the
// longer GT and wider prototype. Each car gets its own grip-based speed line.
export const mixedRules: RulesPlugin<Traffic> = {
  ...prototypeRules, id: 'mixed', version: '4',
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
  drive(race, car, target) {
    prototypeRules.drive!(race, car, target);
    raceSideBySide(race, car, target);
    leaveRoom(race, car, target);
    // The wider Spa trial had more cross-class contact with this rule.
    if (race.track.def.id === 'daytona') approachCrossover(race, car, target);
  },
  // Once the winner takes the flag every remaining car finishes at its next
  // crossing. The engine records actual lap times, distance and laps down.
  isFinished: (race, car) => car.lap >= race.setup.laps || race.cars.some(c => c.finished),
};
