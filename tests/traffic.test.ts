import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TrafficCounter } from '../src/race/traffic.ts';

const grid = ['lmp900', 'gt1', 'lmp900', 'gt1'].map(classId => ({ classId }));
const car = (progress: number, blue = 0, active = true) => ({ progress, active, blue });

test('lapping requires a full lap and clearance, even at the line or after a repass', () => {
  const counter = new TrafficCounter(grid.slice(0, 2), 1000);
  for (const lead of [30, 999, 1000, 1004.9]) counter.sample([car(3001), car(3001 - lead)]);
  assert.equal(counter.stats().passes, 0);
  for (const lead of [1005, 990, 1020, 2004]) counter.sample([car(5000 + lead), car(5000)]);
  const previous = counter.stats();
  counter.sample([car(8006), car(6000)]);
  assert.equal(previous.passes, 1);
  assert.equal(counter.stats().passes, 2);
});

test('flags identify distinct GTs, while lapping counts each active pair separately', () => {
  const counter = new TrafficCounter(grid, 1000);
  counter.sample([car(990), car(0, 1), car(975), car(15)]);
  counter.sample([car(999), car(5, 3), car(998), car(20)]);
  assert.deepEqual(counter.stats(), { passes: 0, flagged: 1, contacts: 0, spins: 0 });
  counter.sample([car(1050), car(40), car(1040), car(60, 1)]);
  assert.equal(counter.stats().passes, 1);
  counter.sample([car(1120), car(90), car(1110), car(100)]);
  assert.deepEqual(counter.stats(), { passes: 4, flagged: 2, contacts: 0, spins: 0 });
});

test('withdrawn or finished cars and invalid blue flag references are excluded', () => {
  const counter = new TrafficCounter(grid, 1000);
  counter.sample([car(2200, 1, false), car(100, 1), car(1090), car(0, 3, false)]);
  counter.sample([car(2200, 0, false), car(100, 4), car(1100), car(0, 1, false)]);
  assert.deepEqual(counter.stats(), { passes: 0, flagged: 0, contacts: 0, spins: 0 });
});

test('only cross-class contact and spin events count, in either car order', () => {
  const counter = new TrafficCounter(grid, 1000);
  counter.event({ type: 'contact', cars: [0, 2] });
  counter.event({ type: 'spin', cars: [1, 3] });
  counter.event({ type: 'spin', cars: [0] });
  counter.event({ type: 'overtake', cars: [0, 1] });
  counter.event({ type: 'contact', cars: [0, 1] });
  counter.event({ type: 'contact', cars: [3, 2] });
  counter.event({ type: 'spin', cars: [1, 0] });
  assert.deepEqual(counter.stats(), { passes: 0, flagged: 0, contacts: 2, spins: 1 });
});
