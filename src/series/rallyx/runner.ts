// RallyX events without a picture, for the world's background races.
import type { Runner } from '../../universe/types.ts';
import { RULES, RUNNER, engineName, finishEvent, resultOf, startEvent, trackKeyOf, type RallyxRules } from './event.ts';

export const rallyxRunner: Runner = {
  id: RUNNER, rules: RULES, get engine() { return engineName(); },
  // A whole event is 28 races and takes 10 to 15 seconds, so by default only events with one of the
  // player's cars in them are raced in full; the others go to the world's quick model.
  // `rules.background: 'full'` races every event, `'quick'` none.
  canRun(setup, data) {
    const fits = trackKeyOf(setup, data) !== null && setup.entries.length >= 16 && setup.entries.every(e => e.driverIds.length > 0);
    const how = (setup.rules as RallyxRules).background ?? 'mine';
    return fits && how !== 'quick' && (how === 'full' || setup.entries.some(e => e.player));
  },
  async run(setup, orders, data) {
    const run = startEvent(setup, orders, data);
    await finishEvent(run);
    return resultOf(run, 'engine', orders);
  },
};
