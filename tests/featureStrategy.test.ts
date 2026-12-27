import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRace } from 'race-manager-3d-engine';
import opening from '../docs/evidence/m5-opening.json' with { type: 'json' };
import { eventFor, raceContext } from '../src/race/championship.ts';
import type { Plan } from '../src/world/career.ts';
import { lockPlan, resolve, restore, snapshot, startCareer, type Report } from '../src/world/season.ts';
import { newTour } from '../src/world/years.ts';

test('feature orders are tied to the current principal and numbered seat', () => {
  for (const role of ['factory', 'independent', 'manufacturer', 'spectator'] as const) {
    const s = newTour(role, 'medium');
    if (role !== 'factory') assert.throws(() => lockPlan(s, { tyre1: 'save' }), /authority/);
    if (role !== 'independent') assert.throws(() => lockPlan(s, { tyre54: 'early' }), /authority/);
    assert.throws(() => lockPlan(s, { tyre4: 'save' } as Plan), /authority/);
    assert.throws(() => lockPlan(startCareer(role), { tyre1: 'early' }), /authority/);
  }
  const s = newTour('factory', 'hard');
  assert.throws(() => lockPlan(s, { tyre1: 'constructor' } as unknown as Plan), /Invalid tyre/);
  const saved = snapshot(lockPlan(s, { tyre2: 'late' }));
  assert.equal(saved.version, 3);
  saved.plans[0].tyre54 = 'save';
  assert.throws(() => restore(saved), /authority/);
});

function feature(role: 'factory' | 'independent', plan: Plan) {
  let s = lockPlan(newTour(role, 'medium'), plan);
  for (const report of opening.slice(0, 4) as Report[]) s = resolve(s, report);
  const loaded = restore(JSON.parse(JSON.stringify(snapshot(s))));
  assert.deepEqual(loaded, s);
  assert.equal(loaded.next, 'feature');
  assert.throws(() => lockPlan(loaded, {}), /locked/);
  return eventFor(loaded, loaded.weekends[0], 'feature');
}

test('tyres change only finalists on the selected team, with no qualifying or heat effect', async () => {
  const crew = feature('factory', {});
  assert.deepEqual(feature('independent', {}), crew);
  const plan = { tyre1: 'save', tyre2: 'early', tyre3: 'late' } as const;
  const s = lockPlan(newTour('factory', 'medium'), plan);
  const ai = lockPlan(newTour('factory', 'medium'), {});
  for (const stage of ['practice', 'qualifying', 'a', 'b'] as const) {
    const weekend = { ...s.weekends[0], qualifying: (opening[1] as Report).rows };
    assert.deepEqual(eventFor(s, weekend, stage), eventFor(ai, weekend, stage));
  }
  const works = feature('factory', plan);
  const customer = feature('independent', { tyre54: 'early', tyre55: 'save' });
  for (const event of [works, customer]) {
    const owned = event === works ? 'bmw-works-racing' : 'gipfel';
    const rivals = (e: typeof event) => e.field.entries.filter(x => x.organisationId !== owned);
    assert.deepEqual(rivals(event), rivals(crew));
    const race = createRace(await raceContext(event), event.field, { frames: 'none' });
    try {
      const plans = race.cars.filter(c => c.ext.decisions[0].author === 'player').map(c =>
        [event.field.entries[c.idx].driver.number, c.ext.mode, c.ext.stop]).sort((a, b) => Number(a[0]) - Number(b[0]));
      // #2 was eliminated. Its order cannot move to another finalist.
      assert.deepEqual(plans, event === works ? [[1, 'save', 0], [3, 'balanced', 12]] : [[54, 'push', 10], [55, 'save', 0]]);
    } finally { race.dispose(); }
  }
});
