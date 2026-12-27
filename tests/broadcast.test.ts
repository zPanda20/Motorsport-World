import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Standing, TimelineView } from 'race-manager-3d-engine';
import { battlesAt } from 'race-manager-3d-engine/director';
import { fight, interval } from '../src/view/broadcast.ts';

const running = (): Standing[] => [null, 0.4, 0.6, 2, 2.1].map((gap, i) => ({
  position: i + 1, car: 4 - i, gap, finished: false, retired: false,
  lap: 2, onBranch: false, branchDone: false,
}));
const all = new Set([0, 1, 2, 3, 4]);
// battlesAt uses the provided running order instead of reading a second timeline.
const pairs = (order: Standing[]) => battlesAt({} as TimelineView, 0, 1, order);

test('interval follows the race order and the battle prefers the viewed car', () => {
  const order = running();
  assert.equal(interval(order, order[1], all), 0.4);
  assert.equal(interval(order, order[0], all), null);
  assert.deepEqual(fight(pairs(order), order, all, 3)?.cars, [3, 2]);
  order[1].finished = true;
  assert.deepEqual(fight(pairs(order), order, all, 3)?.cars, [1, 0]);
});

test('pit lane traffic, retirement and missing start-line splits never create a fight', () => {
  const order = running();
  assert.equal(fight(pairs(order), order, new Set([4]), 4), null);
  order[1].gap = null;
  order[3].onBranch = order[4].onBranch = true;
  assert.equal(fight(pairs(order), order, all, 3), null);
  order[1].retired = true;
  assert.equal(interval(order, order[2], all), null);
});
