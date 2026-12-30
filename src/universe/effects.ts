// The one place influences are added up. Deals carry effects; the rest are in world.effects.
import type { Effect, Stat, Target, World, WorldDate } from './types.ts';

const before = (a: WorldDate, b: WorldDate) => a.year < b.year || (a.year === b.year && a.week < b.week);

export function activeEffects(world: World): Effect[] {
  const now = world.date;
  const live = (e: Effect) => !(e.from && before(now, e.from)) && !(e.until && before(e.until, now));
  const deals = Object.values(world.deals).filter(d => d.from <= now.year && d.until >= now.year).flatMap(d => d.effects);
  return [...world.effects, ...deals].filter(live);
}

/** Every effect on a target for one stat, as one factor and one sum: value = base * mul + add. */
export function effectsOn(world: World, target: Target, stat: Stat, list = activeEffects(world)) {
  let mul = 1, add = 0;
  const from: Effect[] = [];
  for (const e of list) {
    if (e.stat !== stat || e.target.kind !== target.kind || e.target.id !== target.id) continue;
    mul *= e.mul ?? 1; add += e.add ?? 0; from.push(e);
  }
  return { mul, add, from };
}
