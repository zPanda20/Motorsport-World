// Background race runners by id (SeriesDef.runner). Each racing lane adds its own, one line each.
// A series whose runner is missing or says it cannot run a setup falls back to `quick`.
import type { Runner } from './types.ts';
import { rallyxRunner } from '../series/rallyx/runner.ts';
import { voltxRunner } from '../series/voltx/runner.ts';
import { openRunners } from '../race/open.ts';
import { enduranceRunner } from '../race/endurance.ts';

export const runners: Runner[] = [
  rallyxRunner,
  voltxRunner,
  ...openRunners,
  enduranceRunner,
];
