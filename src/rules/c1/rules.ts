import { rolls } from '../rolling.ts';
import { drawStart, type RaceKnobs, type RulesPlugin } from 'race-manager-3d-engine';
import { grass, recovery, runoff as older } from '../../../content/generated/parc-ferme/rules/openwheel/runoff.ts';
import { runoff as newest } from '../../../content/generated/parc-ferme-circuits/rules/openwheel/runoff.ts';
import { isNewCircuit } from '../../race/newCircuits.ts';
import { applyTow, carrySpeed, type Draft } from './slipstream.ts';
import { dimensions } from './dimensions.ts';

// Provisional M0 dry setup. Start and racecraft defaults follow the engine's
// pitRules fixture. Leave random faults and driver errors out of the smoke run.
const knobs: RaceKnobs = {
  startHold: 2.5, lapVariation: 0.003,
  mistakeRate: 0, mistakeSpeedLoss: 0.15, mistakeSpinShare: 0,
  overtakeAttemptPerSecond: 1, defendChance: 0.4, slipstream: 0.02,
  offLinePenaltyInside: 0.04, offLinePenaltyOutside: 0.04,
  contactSpeedLoss: 0.2, contactMinClosing: 1, spinChance: 0.4, contactPunctureChance: 0,
  failureRate: 0, damageFailureFactor: 0,
  reactionBase: 0.18, reactionSpread: 0.25, launchSpread: 0.1,
  jumpStartChance: 0, jumpStartPenalty: 5, stallChance: 0, wheelspinChance: 0.08,
  hairpinDrift: 0.08,
};

const { length, width, wheelbase } = dimensions;

export const smokeRules = {
  id: 'c1',
  version: 'm0.1',
  vehicle: {
    length, width, wheelbase, mass: 1050, maxSpeed: 80,
    accel: 9, downforce: 0.0003, followGap: length + 1,
  },
  slopes: true,
  surfaces: {
    asphalt: {
      grip: 1.35, brake: 14, accel: 1, loose: false, slide: 0.03,
      tightSlide: 1, mistakes: 1, spins: 1, outsideLoss: 1, insidePass: 0.75, spinDrag: 9,
    },
  },
  knobs,
  setupCar({ entry, rng }) {
    const { pace, aggression, starts } = entry.driver.ratings;
    return {
      pace: { asphalt: 1 + (pace - 75) * 0.0008 },
      grip: { asphalt: 1 },
      aggression, style: 'balanced',
      start: drawStart(knobs, rng, starts),
      ext: null,
    };
  },
} satisfies RulesPlugin<null>;

// Use the same barrier widths as Parc Fermé's scenery, including pit-lane clearance.
const runoff: typeof older = {
  ...older,
  width: (track, s, side) => (isNewCircuit(track.def.id) ? newest : older).width(track, s, side),
  paved: (track, s, side) => (isNewCircuit(track.def.id) ? newest : older).paved!(track, s, side),
};
export const c1Rules: RulesPlugin<Draft> = rolls({
  ...smokeRules,
  version: 'm1.2',
  surfaces: { ...smokeRules.surfaces, grass },
  runoff,
  recovery,
  knobs: { ...knobs, slipstream: 0 },
  setupCar(ctx) {
    const car = smokeRules.setupCar(ctx);
    // Apply funded preparation once, before strategy and slipstream.
    car.pace.asphalt += ctx.entry.calls.preparation ?? 0;
    car.pace.asphalt *= (ctx.entry.calls.marketPace ?? 1) * (ctx.entry.calls.development ?? 1);
    return {
      ...car,
      pace: { ...car.pace, grass: 1 },
      grip: { ...car.grip, grass: 1 },
      ext: { base: car.pace.asphalt, tow: 0 },
    };
  },
  channels: ['tow', 'off'],
  channelValues: (_, car) => [car.ext.tow, car.off],
  beforeTick: applyTow,
  drive: carrySpeed,
}, 'gt');
