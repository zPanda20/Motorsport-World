// Every lane that adds behaviour to the world adds its module here, one line each.
// Order matters in winter: retirements and rookies first, then tiers, then the markets.
import type { WorldModule } from './types.ts';
import { ownerModule } from './owner/index.ts';
import { rallyxModule } from '../series/rallyx/module.ts';
import { voltxModule } from '../series/voltx/module.ts';

export const modules: WorldModule[] = [
  ownerModule,   // after tiers
  rallyxModule,  // RallyX's own teams and drivers when it opens, and what its races need to know
  voltxModule,
];
