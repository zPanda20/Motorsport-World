import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Standing, TimelineView } from 'race-manager-3d-engine';
import { battlesAt } from 'race-manager-3d-engine/director';
import { paceDistance, mixedOrder, classOrder, fight, interval } from '../src/view/broadcast.ts';

test('safety car interpolates between frames and never sweeps across the circuit when called or released', () => {
  const tl = { frameCount: 4, frameDt: 1 / 30, stride: 1, carCount: 1, channels: ['paceCar'],
    frames: Float32Array.of(0, 1250, 1251, 0) } as unknown as TimelineView;
  for (const [frame, expected] of [[0.25, 0], [0.75, 1250], [1.5, 1250.5], [2.25, 1251], [2.75, 0]]) {
    assert.equal(paceDistance(tl, frame * tl.frameDt), expected);
  }
});

const running = (): Standing[] => [null, 0.4, 0.6, 2, 2.1].map((gap, i) => ({
  position: i + 1, car: 4 - i, gap, finished: false, retired: false,
  lap: 2, onBranch: false, branchDone: false,
}));
test('class positions, gaps and intervals skip other classes without changing the overall order', () => {
  const live = running();
  const gt = classOrder(live, i => i === 3 || i === 1);
  assert.deepEqual(gt.map(r => [r.position, r.car, r.gap]), [[1, 3, null], [2, 1, 1.6]]);
  assert.equal(interval(gt, gt[1], new Set([1, 3])), 1.6);
  assert.deepEqual(live, running());
  live[0].finished = live[1].finished = true;
  assert.equal(classOrder(live, i => i === 3 || i === 1)[1].gap, null);
  live[1].lap = 1;
  assert.deepEqual(mixedOrder(live).map(r => r.car), [4, 2, 1, 0, 3]);
});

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
