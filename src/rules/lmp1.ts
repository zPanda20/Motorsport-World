import { prototypeRules } from './lmp900.ts';
import type { RulesPlugin } from 'race-manager-3d-engine';
import type { Seat } from '../world/roster.ts';
import { c1Rules } from './c1/rules.ts';
import { raceControl, type ControlMode } from './control.ts';

// LMP1 with GTE races by the rules of LMP900 with GT1: the same racing lines, traffic, blue
// flags and race control. Only the pace of the two classes differs, and it differs by stage:
// the early cars (2012) and the late ones (2017). Every car of a class is equal for now.
export type Stage = 'early' | 'late';
export type EnduranceClass = 'lmp1' | 'gte';
export const stages = { early: 'Early 2010s', late: 'Late 2010s' } as const;

// A class's share of the prototype line's grip (corner and braking speed) and of its pace
// (speed everywhere, top speed included). Grip and pace alone can't hit all three of Luke's
// circuits at once (Spa comes out 2% quick against Le Mans and Fuji), so those three have a pace
// of their own, as Daytona has for LMP900 and GT1, and every other circuit runs at `base`, their
// mean. `npm run lmp1 -- --fit` finds the numbers for the grip written here (solo, flat out, no
// tow), and `npm run lmp1` checks every car against the targets.
export type ClassPace = { grip: number; base: number; tracks: Record<string, number> };
export const pace: Record<Stage, Record<EnduranceClass, ClassPace>> = {
  early: {
    lmp1: { grip: 1.06, base: 0.9385, tracks: { 'le-mans': 0.9485, spa: 0.9086, fuji: 0.9583 } },
    gte: { grip: 0.86, base: 0.91, tracks: { 'le-mans': 0.8864, spa: 0.9013, fuji: 0.9422 } },
  },
  late: {
    lmp1: { grip: 1.12, base: 0.9689, tracks: { 'le-mans': 0.9798, spa: 0.9376, fuji: 0.9894 } },
    gte: { grip: 0.88, base: 0.9151, tracks: { 'le-mans': 0.8929, spa: 0.9016, fuji: 0.9508 } },
  },
};

// Luke's sheet, in seconds: the fastest and slowest lap he expects, alone on a dry track.
// His GTE times are the late cars'. The early ones are 4 s slower at Le Mans and 2 s at Spa and Fuji.
export const targets: Record<Stage, Record<EnduranceClass, Record<string, [number, number]>>> = {
  early: {
    lmp1: { 'le-mans': [202.3, 205.9], spa: [119.5, 122], fuji: [86, 88] },
    gte: { 'le-mans': [234, 237], spa: [136, 138], fuji: [98, 100.7] },
  },
  late: {
    lmp1: { 'le-mans': [194, 197], spa: [114, 115.9], fuji: [82, 83.7] },
    gte: { 'le-mans': [230, 233], spa: [134, 136], fuji: [96, 98.7] },
  },
};

// The lines LMP1 and GTE drive on: the prototype rules without the kerbs lines, which are
// measured for LMP900 and GT1 only. Their pace is fitted to these.
export const enduranceLineRules: typeof prototypeRules = { ...prototypeRules, lines: undefined };

export const isEnduranceRules = (rules: { id: string; version: string }) => rules.id === 'mixed' && rules.version.startsWith('lmp1-');

// The id stays `mixed`, because the tow between class rivals asks for it. The version tells them apart.
export function enduranceRules(stage: Stage, mode: ControlMode, track?: string, size?: 20 | 40,
  tuning = pace[stage]): RulesPlugin {
  const base = raceControl(mode, track, size);
  return {
    ...base, version: 'lmp1-' + stage + '-1-' + base.version,
    // LMP1 and GTE keep the old lines: their pace is fitted to them, and the kerbs lines are measured for LMP900 and GT1 only.
    lines: undefined,
    setupCar(ctx) {
      const car = c1Rules.setupCar(ctx);
      const classId = (ctx.entry as Seat).classId;
      if (classId !== 'lmp1' && classId !== 'gte') throw Error('Not an LMP1 or GTE entry');
      if (classId === 'gte') car.style = 'clean';
      car.grip.asphalt = tuning[classId].grip;
      car.ext.base *= tuning[classId].tracks[ctx.track.def.id] ?? tuning[classId].base;
      car.pace.asphalt = car.ext.base;
      return car;
    },
  } as RulesPlugin;
}
