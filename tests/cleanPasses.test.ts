import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';
import { cleanPasses, nextClassPass } from '../src/race/cleanPasses.ts';

const grid = ['gt1', 'lmp900', 'gt1', 'lmp900'].map(classId => ({ classId }));
const event = (type: string, cars: number[], t: number, confirmed = t): RaceEvent =>
  ({ type, cars, t, tick: Math.round(confirmed * TICK_RATE) });
const pass = event('overtake', [2, 0], 140, 145);
const pastStart = (i: number, t: number) => t >= [130, 108, 132, 110][i];
const count = (...events: RaceEvent[]) => cleanPasses(events, grid, pastStart).length;

test('count original same-class events only after both drivers finish their own lap one', () => {
  const second = event('overtake', [1, 3], 110, 115);
  const events = [
    event('overtake', [0, 2], 131, 134), event('overtake', [2, 0], 131, 135),
    second, event('overtake', [1, 0], 134, 137), pass,
  ];
  const result = cleanPasses(events, grid, pastStart);
  assert.equal(result.length, 2);
  assert.equal(result[0], second);
  assert.equal(result[1], pass);
});

test('screen either driver from six seconds before the move to two seconds after confirmation', () => {
  for (const type of ['spin', 'barrier', 'off', 'rejoin', 'mistake']) {
    assert.equal(count(event(type, [0], 134), pass), 0);
    assert.equal(count(pass, event(type, [2], 147)), 0);
  }
  assert.equal(count(event('contact', [1, 2], 142), pass), 0);
  assert.equal(count(event('spin', [2], 134 - 1 / TICK_RATE), event('contact', [1, 3], 141),
    pass, event('contact', [0, 1], 147 + 1 / TICK_RATE)), 1);
});

test('long excursions and finishes before confirmation invalidate an otherwise clear pass', () => {
  const off = event('off', [0], 125);
  assert.equal(count(off, pass), 0);
  assert.equal(count(off, pass, event('rejoin', [0], 152)), 0);
  assert.equal(count(off, event('rejoin', [0], 130), pass), 1);
  assert.equal(count(event('finish', [2], 144), pass), 0);
  assert.equal(count(pass, event('finish', [0], 145)), 0);
  assert.equal(count(pass, event('finish', [0], 146)), 1);
});

test('pass jump respects the class filter, six-second approach and buffered incident window', () => {
  const events = [pass, event('overtake', [3, 1], 155, 158)];
  const next = (group: string, now: number, through = Infinity) =>
    nextClassPass(events, grid, pastStart, group, now, through);
  assert.equal(next('', 0, 150), undefined);
  assert.deepEqual(next('', 0, 151), { time: 134, car: 2 });
  assert.deepEqual(next('lmp900', 0), { time: 149, car: 3 });
  assert.deepEqual(next('', 134), { time: 149, car: 3 });
  assert.equal(next('gt1', 134), undefined);
  assert.equal(next('', 149), undefined);
  events.splice(1, 0, event('contact', [2, 0], 146));
  assert.deepEqual(next('', 0), { time: 149, car: 3 });
});
