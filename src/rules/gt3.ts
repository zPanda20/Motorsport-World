import { rolls } from './rolling.ts';
import type { RulesPlugin, TrackDef } from 'race-manager-3d-engine';
import { openWheel, type OpenWheelRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/index.ts';
import { bestStrategies, planRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/pits.ts';
import type { Tuning } from '../../content/generated/parc-ferme-gen4/rules/openwheel/tuning.ts';
import { OVAL_GRIP } from '../../content/generated/parc-ferme-gen4/config/ovals.ts';
import { BATTLES } from '../../content/generated/parc-ferme-gen4/config/battles.ts';
import { CONTACT } from '../../content/generated/parc-ferme-gen4/config/contact.ts';
import { SLIPSTREAM } from '../../content/generated/parc-ferme-gen4/config/overtaking.ts';
import { SPACING } from '../../content/generated/parc-ferme-gen4/config/spacing.ts';
import { HIP, hipChecks, newHip, type HipCar, type HipNumbers } from './hipCheck.ts';
import { wearScale } from './open.ts';

// GT3 on Parc Fermé's race rules (tyres, stops, damage, dives) and the 0.7 engine: heavy cars with covered wheels that
// run close, rub, and lean on each other. Every car of the class is equal; an entry's `pace` is the only difference.
const VERSION = 2;

export type Gt3Numbers = {
  /** m/s with no tow, m/s², and grip gained per (m/s)². */
  maxSpeed: number; accel: number; downforce: number;
  /** Tyre grip (g) and braking (m/s²) on a dry road. */
  grip: number; brake: number;
};
// The Garage's shared GT3 size (its scripts/car/gt3-makes/chassis.ts).
export const gt3Size = { length: 4.66, width: 2, wheelbase: 2.72, mass: 1290 };
// Solo laps are matched to the owner's 2012 rows: `npm run gt3` prints the table.
export const gt3Pace: Gt3Numbers = { maxSpeed: 78.5, accel: 6.9, downforce: 0.00021, grip: 1.3, brake: 11.5 };

// The same for the 2018 rows: what a race gets once half its field has the makes' later cars.
export const gt3Late: Gt3Numbers = { maxSpeed: 80, accel: 7.5, downforce: 0.00022, grip: 1.34, brake: 12 };
/** The class's numbers between the two: 0 is the first cars' pace, 1 the later ones'. */
export const gt3At = (late: number): Gt3Numbers => late <= 0 ? gt3Pace : late >= 1 ? gt3Late
  : Object.fromEntries(Object.entries(gt3Pace).map(([k, v]) => [k, v + (gt3Late[k as keyof Gt3Numbers] - v) * late])) as Gt3Numbers;

export const gt3Tuning: Tuning = {
  battles: { ...BATTLES, room: 2.6, cleanRoom: 0.2, nerve: 0.018 },
  contact: { ...CONTACT,
    // Rubbing is part of it. There are no front wings to lose, only a splitter and a rear wing that hang on well.
    minSpeed: 3, frontWing: [9, 16], rearWing: [10, 18], suspension: [10, 20],
    puncture: 0.012, punctureMost: 0.2, speedLoss: 0.08, spin: 0.45, spinElsewhere: 0.12 },
  ovalGrip: OVAL_GRIP,
  slipstream: { ...SLIPSTREAM, strength: 0.13 },
  spacing: { ...SPACING, tail: 0.5, side: 0.18, brake: 10, yield: 1.5 },
};

export type Gt3Rules = RulesPlugin<HipCar, OpenWheelRace> & { tuning: Tuning };

export function gt3Rules(_track: Pick<TrackDef, 'id'>, late = 0, override: Partial<Gt3Numbers> = {}, hip: HipNumbers = HIP): Gt3Rules {
  const n = { ...gt3At(late), ...override };
  const base = openWheel as unknown as RulesPlugin<HipCar, OpenWheelRace>;
  const lean = hipChecks(hip);
  return {
    ...rolls(base, 'gt'), id: 'gt3', version: (late > 0 ? 'late-2010s-' + Math.round(late * 100) + '.' : 'early-2010s.') + VERSION,
    vehicle: { ...gt3Size, accel: n.accel, downforce: n.downforce, maxSpeed: n.maxSpeed, followGap: gt3Size.length + 0.9 },
    surfaces: { ...base.surfaces, asphalt: { ...base.surfaces.asphalt!, grip: n.grip, brake: n.brake } },
    tuning: gt3Tuning,
    channels: [...base.channels!, 'lean'],
    channelValues: (race, car) => [...base.channelValues!(race, car), car.ext.hip.leaning && !car.ext.hip.leaning.done ? 1 : car.ext.hip.slide ? -1 : 0],
    setupCar(ctx) {
      const car = base.setupCar(ctx);
      const { ext } = car;
      const { laps } = ctx.setup;
      const scale = wearScale(laps);
      ext.wearing *= scale;
      // In the rain the crews decide as they go, as in the other open classes: a fixed plan would keep slicks on.
      if (!ctx.entry.calls && !(ctx.setup as { weatherPlan?: unknown }).weatherPlan) {
        const [best, ...more] = bestStrategies(ctx.track, laps, 3, undefined, scale);
        const plans = [best!, ...more.filter(p => p.stops.length === best!.stops.length)];
        Object.assign(ext, planRace(ctx.track, ctx.setup, plans[Math.floor(ctx.rng() * ctx.rng() * plans.length)] ?? best!, ctx.rng, ext.wearing));
      }
      const pace = (ctx.entry as { pace?: number }).pace ?? 1;
      if (pace !== 1) {
        car.pace.asphalt *= pace;
        ext.overtaking.pace.asphalt *= pace;
        // Corners and traction have factors of their own: without them a car's pace would only count at top speed.
        const { car: own } = ext;
        own.top *= pace; own.slow *= pace; own.fast *= pace; own.push *= pace;
      }
      ext.hip = newHip();
      return car;
    },
    beforeTick(race, dt) {
      base.beforeTick!(race, dt);
      lean.tick(race);
    },
    drive(race, car, target) {
      base.drive!(race, car, target);
      lean.drive(race, car, target);
    },
  };
}
