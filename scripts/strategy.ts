import { prepareContext } from '../src/race/context.ts';
import { setup } from '../src/race/grid.ts';
import { headless } from '../src/race/session.ts';
import { strategyRules } from '../src/rules/c1/management.ts';

// Keep the other eleven decisions with the crews. Compare the same driver,
// not two different grid slots. Traffic can change in response to either call.
const ctx = await prepareContext(strategyRules);
const entryId = setup.entries[0].entryId;
const scenarios = [{ pace: 'save', stop: 0 }, { pace: 'push', stop: 2 }] as const;
const comparison = scenarios.map(plan => {
  const { classification, checksum, seed, ticks } = headless(ctx, 'mazda', [{ entryId, ...plan }]);
  const { position, totalTime, lapTimes, extra } = classification.find(row => row.entryId === entryId)!;
  return { seed, checksum, ticks, entryId, plan, position, totalTime, lapTimes, extra };
});
console.log(JSON.stringify(comparison, null, 2));
