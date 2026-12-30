// The one place influences are added up. Deals carry effects; the rest are in world.effects.
import type { Effect, Stat, Target, World, WorldDate } from './types.ts';

const before = (a: WorldDate, b: WorldDate) => a.year < b.year || (a.year === b.year && a.week < b.week);

export function activeEffects(world: World): Effect[] {
  const now = world.date;
  const live = (e: Effect) => !(e.from && before(now, e.from)) && !(e.until && before(e.until, now));
  const deals = Object.values(world.deals).filter(d => d.from <= now.year && d.until >= now.year).flatMap(d => d.effects);
  return [...world.effects, ...deals].filter(live);
}

// A list from activeEffects is indexed once, so asking it many questions is cheap. Pass the list
// as the fourth argument whenever you ask more than once in a row: building it is the costly part.
const indexes = new WeakMap<Effect[], Map<string, { mul: number; add: number; from: Effect[] }>>();
const NONE = { mul: 1, add: 0, from: [] as Effect[] };

/** Every effect on a target for one stat, as one factor and one sum: value = base * mul + add. */
export function effectsOn(world: World, target: Target, stat: Stat, list?: Effect[]) {
  if (!list) list = activeEffects(world);
  let index = indexes.get(list);
  if (!index) {
    index = new Map();
    for (const e of list) {
      const key = e.target.kind + '|' + e.target.id + '|' + e.stat;
      let at = index.get(key);
      if (!at) index.set(key, at = { mul: 1, add: 0, from: [] });
      at.mul *= e.mul ?? 1; at.add += e.add ?? 0; at.from.push(e);
    }
    indexes.set(list, index);
  }
  return index.get(target.kind + '|' + target.id + '|' + stat) ?? NONE;
}
