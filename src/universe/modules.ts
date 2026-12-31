// Every lane that adds behaviour to the world adds its module here, one line each.
// Order matters in winter: retirements and rookies first, then tiers, then the markets.
import type { WorldModule } from './types.ts';
import { tiers } from './tiers/index.ts';
import { ownerModule } from './owner/index.ts';
import { rallyxModule } from '../series/rallyx/module.ts';
import { voltxModule } from '../series/voltx/module.ts';
import { storiesModule } from './stories.ts';
import { ballastModule } from '../series/gt3/ballast.ts';
import { newCarsModule } from '../series/gt3/newCars.ts';

export const modules: WorldModule[] = [
  tiers,
  ownerModule,   // after tiers
  rallyxModule,  // RallyX's own teams and drivers when it opens, and what its races need to know
  voltxModule,
  ballastModule, // GT3's success ballast
  newCarsModule, // GT3 teams that change make for a new car
  storiesModule, // rivals, and owners who run their own team
];
