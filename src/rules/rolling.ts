import type { RaceKnobs, RollingRules } from 'race-manager-3d-engine';

// Cars that roll on their tyres (engine `rules.rolling`): the body follows its rear axle, a slide is only as big as a
// driver of that kind of car catches, and it carries the car off its line. RallyX keeps the engine's painted drifts.
/** The biggest slide a driver catches (rad): a single-seater snaps and is gone, a stock car hangs its tail out. */
export const ROLLING = {
  formula: { catch: 0.12 },
  prototype: { catch: 0.14 },
  gt: { catch: 0.17 },
  stock: { catch: 0.2, wide: 0 },
} satisfies Record<string, RollingRules>;

/** `PAINTED_SLIDES=1 npm run crab`: the old slides, to compare with. Never in the game. */
const painted = typeof process !== 'undefined' && process.env?.PAINTED_SLIDES === '1';

/** These rules for cars that roll. The rallycross drift through tight corners goes: what is left is the rear tyres' slip under load. */
export function rolls<R extends { knobs: RaceKnobs }>(rules: R, kind: keyof typeof ROLLING): R & { rolling?: RollingRules } {
  return painted ? rules : { ...rules, rolling: ROLLING[kind], knobs: { ...rules.knobs, hairpinDrift: 0 } };
}
