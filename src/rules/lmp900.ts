import { rolls } from './rolling.ts';
import type { Seat } from '../world/roster.ts';
import type { RulesPlugin } from 'race-manager-3d-engine';
import { dragSpins, driveInGravel } from '../../content/generated/parc-ferme/rules/openwheel/gravel.ts';
import { c1Rules } from './c1/rules.ts';
import type { Draft } from './c1/slipstream.ts';

// Envelope of the ten Garage prototypes, in metres. Pace is a provisional
// dry baseline for the class. Do not use C1 lines with these vehicle limits.
export const prototypeSize = { length: 4.65, width: 1.992, wheelbase: 2.74, height: 1.09 };
const { length, width, wheelbase } = prototypeSize;
/**
 * The one switch for the kerbs lines of LMP900 and GT1 (engine 0.8): lines clip
 * apexes and use the kerbs where there is room beside the road, and stay 1.7 m
 * from walls. Set it to `undefined` and the old lines and old races are back.
 * Known issues and numbers: docs/KERB-LINES.md.
 */
export const KERB_LINES: RulesPlugin<Draft>['lines'] = { kerbs: { margin: 0.8, room: 3 }, commit: true, fine: true };
export const prototypeRules: RulesPlugin<Draft> = {
  ...c1Rules,
  id: 'lmp900', version: 'trial.2', maxLapSeconds: 450,
  lines: KERB_LINES,
  ...rolls({ knobs: c1Rules.knobs }, 'prototype'),
  vehicle: {
    length, width, wheelbase, mass: 900, maxSpeed: 91, accel: 10.2,
    downforce: 0.00047, followGap: length + 1,
  },
  surfaces: {
    ...c1Rules.surfaces,
    asphalt: { ...c1Rules.surfaces.asphalt, grip: 1.39, brake: 15.5 },
  },
  setupCar(ctx) {
    const car = c1Rules.setupCar(ctx);
    const gt = (ctx.entry as Seat).classId === 'gt1';
    if (gt) car.style = 'clean';
    if (ctx.track.def.id === 'daytona') {
      // Daytona road course, dry solo flying laps. Grip makes the engine
      // recompute corner and braking speeds. Pace also limits straight speed.
      car.grip.asphalt = gt ? 0.745 : 0.84;
      car.ext.base *= gt ? 0.875 : 0.92;
    } else if (gt) {
      // Provisional GT1 pace on the other road courses. Leave the prototype baseline intact.
      car.grip.asphalt = 0.88;
      car.ext.base *= 0.945;
    }
    car.pace.asphalt = car.ext.base;
    return car;
  },
  beforeTick(race, dt) { c1Rules.beforeTick!(race, dt); dragSpins(race, dt); },
  drive(race, car, target) { c1Rules.drive!(race, car, target); driveInGravel(race, car, target); },
};
