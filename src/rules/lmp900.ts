import type { RulesPlugin } from 'race-manager-3d-engine';
import { dragSpins, driveInGravel } from '../../content/generated/parc-ferme/rules/openwheel/gravel.ts';
import { c1Rules } from './c1/rules.ts';
import type { Draft } from './c1/slipstream.ts';

// Envelope of the ten Garage prototypes, in metres. Pace is a provisional
// dry baseline for the class. Do not use C1 lines with these vehicle limits.
export const prototypeSize = { length: 4.65, width: 1.992, wheelbase: 2.74, height: 1.09 };
const { length, width, wheelbase } = prototypeSize;
export const prototypeRules: RulesPlugin<Draft> = {
  ...c1Rules,
  id: 'lmp900', version: 'trial.1', maxLapSeconds: 450,
  vehicle: {
    length, width, wheelbase, mass: 900, maxSpeed: 91, accel: 10.2,
    downforce: 0.00047, followGap: length + 1,
  },
  surfaces: {
    ...c1Rules.surfaces,
    asphalt: { ...c1Rules.surfaces.asphalt, grip: 1.39, brake: 15.5 },
  },
  beforeTick(race, dt) { c1Rules.beforeTick!(race, dt); dragSpins(race, dt); },
  drive(race, car, target) { c1Rules.drive!(race, car, target); driveInGravel(race, car, target); },
};
