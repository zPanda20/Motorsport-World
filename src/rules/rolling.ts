import type { RaceKnobs, RollingRules } from 'race-manager-3d-engine';

// Cars that roll on their tyres (engine `rules.rolling`): the body follows its rear axle, a slide is only as big as a
// driver of that kind of car catches, and it carries the car off its line. RallyX keeps the engine's painted drifts.
/**
 * The tail steps out as far as it did, 20 to 37 degrees: Luke likes that big and dramatic. Only the nose pointing
 * outside the corner is gone. A stock car's slide doesn't carry it wide: that broke up the pack on the ovals.
 */
export const ROLLING = {
  formula: {},
  prototype: {},
  gt: {},
  stock: { wide: 0 },
} satisfies Record<string, RollingRules>;

/** `PAINTED_SLIDES=1 npm run crab`: the old slides, to compare with. Never in the game. */
const painted = typeof process !== 'undefined' && process.env?.PAINTED_SLIDES === '1';

/**
 * These rules for cars that roll. `knobs.hairpinDrift` stays: with a body that trails its rear axle it is the rear
 * tyres' slip under load, which keeps the nose from pointing outside the car's path in a slow corner.
 */
export function rolls<R extends { knobs: RaceKnobs }>(rules: R, kind: keyof typeof ROLLING): R & { rolling?: RollingRules } {
  return painted ? rules : { ...rules, rolling: ROLLING[kind] };
}
