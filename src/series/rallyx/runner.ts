// RallyX events without a picture, for the world's background races.
import type { Runner } from '../../universe/types.ts';
import { RULES, RUNNER, engineName, finishEvent, resultOf, startEvent, trackKeyOf } from './event.ts';

export const rallyxRunner: Runner = {
  id: RUNNER, rules: RULES, get engine() { return engineName(); },
  canRun: (setup, data) => trackKeyOf(setup, data) !== null && setup.entries.length >= 16 && setup.entries.every(e => e.driverIds.length > 0),
  async run(setup, orders, data) {
    const run = startEvent(setup, orders, data);
    await finishEvent(run);
    return resultOf(run, 'engine', orders);
  },
};
