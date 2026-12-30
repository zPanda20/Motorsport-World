// Every lane that adds behaviour to the world adds its module here, one line each.
// Order matters in winter: retirements and rookies first, then tiers, then the markets.
import type { WorldModule } from './types.ts';
import { tiers } from './tiers/index.ts';
import { ownerModule } from './owner/index.ts';

export const modules: WorldModule[] = [
  tiers,
  ownerModule,   // after tiers
];
