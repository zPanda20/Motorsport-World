import type { World } from './types.ts';
import { DATA } from './data/index.ts';
import { createWorld } from './create.ts';
import { advanceQuick } from './time.ts';

const made: Partial<Record<'new' | 'mid-season' | 'winter', World>> = {};
/**
 * A ready world for building screens and tests: a fresh 2000 as the owner of Kingswood Motorsport,
 * the same career halfway through 2001, or in the winter after 2001 (week 51, before the year turns).
 */
export function sampleWorld(kind: 'new' | 'mid-season' | 'winter' = 'new'): World {
  if (!made[kind]) {
    let world = createWorld({ seed: 7, name: 'Sam Sample', mode: 'owner', buy: 'kingswood-motorsport' }, DATA);
    if (kind !== 'new') {
      // Staff run the team's races on the way there.
      world.player.stops = { ...world.player.stops, 'my-race': false, offer: false, injury: false, 'contract-expiring': false, 'rule-change': false, 'season-end': false, 'money-low': false, promotion: false };
      world = advanceQuick(world, { until: 'date', date: kind === 'winter' ? { year: 2001, week: 51 } : { year: 2001, week: 24 } }, DATA).world;
      world.player.stops = { ...world.player.stops, 'my-race': true, offer: true, injury: true, 'contract-expiring': true, 'rule-change': true, 'season-end': true, 'money-low': true, promotion: true };
    }
    made[kind] = world;
  }
  return structuredClone(made[kind]!);
}
