// Every lane that adds behaviour to the world adds its module here, one line each.
// Order matters in winter: retirements and rookies first, then tiers, then the markets.
import type { WorldModule } from './types.ts';
import { voltxModule } from '../series/voltx/module.ts';

export const modules: WorldModule[] = [
  voltxModule,
];
