import { rolls } from './rolling.ts';
import type { RulesPlugin, TrackDef } from 'race-manager-3d-engine';
import { openWheel, type OpenWheelCar, type OpenWheelRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/index.ts';
import { bestStrategies, planRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/pits.ts';
import { range } from '../../content/generated/parc-ferme-gen4/rules/openwheel/ovals.ts';
import type { Tuning } from '../../content/generated/parc-ferme-gen4/rules/openwheel/tuning.ts';
import { OVAL_GRIP } from '../../content/generated/parc-ferme-gen4/config/ovals.ts';
import { BATTLES } from '../../content/generated/parc-ferme-gen4/config/battles.ts';
import { CONTACT } from '../../content/generated/parc-ferme-gen4/config/contact.ts';
import { SLIPSTREAM } from '../../content/generated/parc-ferme-gen4/config/overtaking.ts';
import { SPACING } from '../../content/generated/parc-ferme-gen4/config/spacing.ts';

// The open-wheel classes of the alpha, on Parc Fermé's open-wheel rules and the 0.7 engine.
// GP1 races on road and street circuits, R500 on ovals and road circuits.
// Every car of a class and era is equal; an entry's `pace` (1 = the class's car) is the only difference.
export const openClasses = { gp1: 'GP1', r500: 'R500' } as const;
export type OpenClass = keyof typeof openClasses;
export const openEras = { 'early-2000s': 'Early 2000s', 'late-2000s': 'Late 2000s', 'early-2010s': 'Early 2010s' } as const;
export type OpenEra = keyof typeof openEras;

type Numbers = {
  /** m/s with no tow, m/s², and grip gained per (m/s)². */
  maxSpeed: number; accel: number; downforce: number;
  /** Tyre grip (g) and braking (m/s²) on a dry road. */
  grip: number; brake: number;
  /** Sideways grip on an oval (m/s², on top of the banking). */
  ovalMost: number;
};
// How the car is set up for a kind of track. `low` is Monza, `high` Monaco and other streets;
// `speedway` an oval of 3 km or more, `short` any other oval.
export type Trim = 'normal' | 'low' | 'high' | 'speedway' | 'short';
export type OpenSpec = { length: number; width: number; wheelbase: number; mass: number } & Numbers
  & { trims: Partial<Record<Trim, Partial<Numbers>>> };

// Pace is matched to the owner's sheet of solo, flat out laps: `npm run open` prints the table
// (docs/evidence/open.json). Sizes are the Garage models'. Change a number and the same race comes
// out differently, so raise VERSION.
const VERSION = 2;
const gp1 = { accel: 14, brake: 18, ovalMost: OVAL_GRIP.most };
const r500 = { length: 4.84, width: 1.99, wheelbase: 3.05, accel: 11, brake: 16 };
export const openSpecs: Record<OpenClass, Record<OpenEra, OpenSpec>> = {
  gp1: {
    'early-2000s': { ...gp1, length: 4.7, width: 1.85, wheelbase: 3.08, mass: 600, maxSpeed: 98, grip: 2, downforce: 0.00018,
      trims: { low: { maxSpeed: 105 }, high: { maxSpeed: 88, downforce: 0.00036 } } },
    'late-2000s': { ...gp1, length: 4.87, width: 1.88, wheelbase: 3.13, mass: 605, maxSpeed: 96, grip: 2.1, downforce: 0.0002,
      trims: { low: { maxSpeed: 101 }, high: { maxSpeed: 87, downforce: 0.00038 } } },
    'early-2010s': { ...gp1, length: 5.08, width: 1.8, wheelbase: 3.32, mass: 640, maxSpeed: 93, grip: 2.12, downforce: 0.00021,
      trims: { low: { maxSpeed: 98 }, high: { maxSpeed: 85, downforce: 0.00038 } } },
  },
  r500: {
    'early-2000s': { ...r500, mass: 710, maxSpeed: 84, grip: 1.55, downforce: 0.00045, ovalMost: 28,
      trims: { speedway: { maxSpeed: 107, ovalMost: 40 }, short: { maxSpeed: 92 }, high: { maxSpeed: 80, downforce: 0.00055 } } },
    'late-2000s': { ...r500, mass: 710, maxSpeed: 83, grip: 1.55, downforce: 0.00045, ovalMost: 28,
      trims: { speedway: { maxSpeed: 105, ovalMost: 39 }, short: { maxSpeed: 91 }, high: { maxSpeed: 79, downforce: 0.00055 } } },
    'early-2010s': { ...r500, mass: 715, maxSpeed: 83, grip: 1.6, downforce: 0.00045, ovalMost: 28,
      trims: { speedway: { maxSpeed: 105, ovalMost: 39.5 }, short: { maxSpeed: 91 }, high: { maxSpeed: 79, downforce: 0.00055 } } },
  },
};

const LOW = ['monza'];
const HIGH = ['monaco', 'long-beach', 'surfers-paradise', 'norisring', 'cleveland', 'montreal-street'];
export function trimFor(track: Pick<TrackDef, 'id'>, lapMetres: number): Trim {
  if (track.id.endsWith('-oval')) return lapMetres >= 3000 ? 'speedway' : 'short';
  return LOW.includes(track.id) ? 'low' : HIGH.includes(track.id) ? 'high' : 'normal';
}

// Parc Fermé's tyres last a race of about this many laps with one or two stops. A longer race
// wears them more slowly, so that it has as many stops, not one every few laps.
const TYRE_RACE = 20;
export const wearScale = (laps: number) => Math.min(1, TYRE_RACE / laps);

/** On an oval a stint is no longer than this, so that the tank lasts with laps to spare. */
const OVAL_STINT = 24;

/** Every stop of a race: one of the three best plans, or on an oval even stints that the tank allows. */
function crewPlan(track: Parameters<typeof planRace>[0], laps: number, wear: number, rng: () => number) {
  // Of the three best plans, those with as few stops as the best one.
  const three = bestStrategies(track, laps, 3, undefined, wear);
  const best = three.filter(plan => plan.stops.length === three[0]!.stops.length);
  const pick = best[Math.floor(rng() * rng() * best.length)] ?? best[0]!;
  const shift = Math.floor(rng() * 3) - 1;
  if (range(track) === Infinity) return pick;
  const stints = Math.max(pick.stops.length + 1, Math.ceil(laps / OVAL_STINT));
  const tyres = [...pick.stops.map(stop => stop.tyre), pick.start];
  const stops = Array.from({ length: stints - 1 }, (_, i) => ({
    lap: Math.max(1, Math.min(laps - 1, Math.round(((i + 1) * laps) / stints) + shift)),
    tyre: tyres[Math.min(i, tyres.length - 1)]!,
  }));
  return { start: pick.start, stops };
}

export type OpenRules = RulesPlugin<OpenWheelCar, OpenWheelRace> & { tuning: Tuning };

export function openRules(cls: OpenClass, era: OpenEra, trim: Trim, override: Partial<Numbers> = {}): OpenRules {
  const spec = openSpecs[cls][era];
  const n = { ...spec, ...spec.trims[trim], ...override };
  const { length, width, wheelbase, mass } = spec;
  return {
    ...rolls(openWheel, 'formula'),
    id: cls, version: era + '.' + trim + '.' + VERSION,
    vehicle: { length, width, wheelbase, mass, accel: n.accel, downforce: n.downforce, maxSpeed: n.maxSpeed, followGap: length + 1.2 },
    surfaces: { ...openWheel.surfaces, asphalt: { ...openWheel.surfaces.asphalt!, grip: n.grip, brake: n.brake } },
    tuning: { battles: BATTLES, contact: CONTACT, slipstream: SLIPSTREAM, spacing: SPACING,
      ovalGrip: { ...OVAL_GRIP, most: n.ovalMost } },
    setupCar(ctx) {
      const car = openWheel.setupCar(ctx);
      const { ext } = car;
      const { laps } = ctx.setup;
      const scale = wearScale(laps);
      ext.wearing *= scale;
      // The crew fixes every stop before the start, as a player would. Parc Fermé's crews plan one stop
      // at a time and bring it forward for worn tyres, which in a long race means a stop every few laps.
      // In the rain the crews decide as they go, as in Parc Fermé: a fixed plan would keep slicks on.
      if (!ctx.entry.calls && !(ctx.setup as { weatherPlan?: unknown }).weatherPlan) Object.assign(ext, planRace(ctx.track, ctx.setup, crewPlan(ctx.track, laps, scale, ctx.rng), ctx.rng, ext.wearing));
      applyPace(car, (ctx.entry as { pace?: number }).pace);
      return car;
    },
  };
}

/**
 * An entry's `pace` (1 = the class's car) on a Parc Fermé open-wheel or stock car: top speed and corners alike.
 * Parc Fermé's driveCar sets corner speed by `slow` and `fast` over `top`, so scaling `top` alone would
 * take the pace back out of every corner (found by the GT3 lane).
 */
export function applyPace(car: { pace: Record<string, number>; ext: { overtaking: { pace: Record<string, number> }; car: { top: number; slow: number; fast: number } } }, pace = 1): void {
  if (pace === 1) return;
  car.pace.asphalt! *= pace;
  car.ext.overtaking.pace.asphalt! *= pace;
  car.ext.car.top *= pace;
  car.ext.car.slow *= pace;
  car.ext.car.fast *= pace;
}
