import assert from 'node:assert/strict';
import test from 'node:test';
import { createRace, step } from 'race-manager-3d-engine';
import { prepareContext } from '../src/race/context.ts';
import { setup } from '../src/race/grid.ts';
import { headless, startSession } from '../src/race/session.ts';
import { strategyRules } from '../src/rules/c1/management.ts';
import type { Decision } from '../src/race/strategy.ts';

const ctx = await prepareContext(strategyRules);
const entryId = setup.entries[0].entryId;

test('crew plans finish the full distance with no orders', () => {
  const result = headless(ctx, null);
  assert.deepEqual(result.orders, []);
  assert.equal(result.checksum, '13255a276f3da56d');
  for (const row of result.classification) {
    assert.equal(row.status, 'finished');
    assert.equal(row.lapTimes.length, 5);
    assert.equal(row.extra?.stops, row.extra?.stop ? 1 : 0);
    const calls = row.extra!.decisions as Decision[];
    assert.deepEqual(calls.map(d => d.author), ['crew', 'crew']);
  }
});

test('authority stays with the chosen team, independent of camera and playback', () => {
  for (const team of ['mazda', 'peugeot', 'volvo', 'lamborghini', null] as const) {
    const race = startSession(ctx, true, team);
    try {
      const orders = setup.entries.map(e => ({ entryId: e.entryId, stop: 1 }));
      const batch = race.advance(2, orders);
      assert.equal(batch.receipts.length, 12);
      batch.receipts.forEach(({ tick, rejection }, i) => {
        assert.equal(tick, 1);
        assert.equal(!rejection, setup.entries[i].model === team);
      });
      const bad = race.advance(4, [{ entryId: 'other', pace: 'save' }, { entryId, stop: 5 }, { entryId, stop: 1.5 }]);
      assert(bad.receipts.every(r => r.rejection));
    } finally { race.dispose(); }
  }
});

test('a shuffled entry keeps its own pit decisions', () => {
  const seat = setup.entries[5];
  const race = createRace(ctx, { ...setup, entries: [{ ...seat, calls: { managed: true } }] });
  try {
    const order = { entryId: seat.entryId, stop: 1 };
    const tick = step(race, [{ type: 'strategy', car: 0, value: order }]);
    assert.deepEqual(tick.rejected, []);
    assert(race.cars[0].ext.decisions.every((d: Decision) => d.entryId === seat.entryId));
  } finally { race.dispose(); }
});

test('live delegation makes one decision and late cancellation leaves a committed stop intact', () => {
  const race = createRace(ctx, { ...setup, entries: setup.entries.slice(0, 1).map(e => ({
    ...e, calls: { managed: true },
  })) }, { frames: 'none' });
  const order = (value: object) => step(race, [{ type: 'strategy', car: 0, value: { entryId, ...value } }]);
  try {
    const car = race.cars[0];
    assert.deepEqual(order({ pace: 'save', stop: 1 }).rejected, []);
    while (race.tick < 600) step(race);
    assert.deepEqual(order({ pace: 'auto' }).rejected, []);
    assert.equal(car.ext.mode, 'push');
    assert.deepEqual(car.ext.decisions.map((d: Decision) => [d.tick, d.author, d.field]),
      [[1, 'player', 'pace'], [1, 'player', 'stop'], [601, 'crew', 'pace']]);
    while (car.branch !== 'pit' && race.t < 105) step(race);
    assert.equal(car.branch, 'pit');
    assert.match(order({ stop: 0, pace: 'save' }).rejected[0].reason, /closed/);
    assert.equal(car.ext.stop, 1);
    assert.equal(car.ext.mode, 'push');
    assert.equal(race.log.length, 2);
  } finally { race.dispose(); }
});
