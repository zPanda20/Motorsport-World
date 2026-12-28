import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK, TICK_RATE, type Race } from 'race-manager-3d-engine';
import { mixedRules } from '../src/rules/mixed.ts';

function field(size = 40, lap = 2) {
  const cars = Array.from({ length: size }, (_, idx) => ({
    idx, entry: { classId: idx < size / 2 ? 'lmp900' : 'gt1' }, ext: {},
    v: 50, lap, state: 'drive', off: 0,
  }));
  const race = { cars, track: { def: { id: 'daytona' } }, tick: 1000, events: [] } as unknown as Race;
  const pass = (a: number, b: number) => race.events.push({
    type: 'overtake', tick: race.tick, t: race.tick / TICK_RATE - 3, cars: [a, b],
  });
  const may = (a: number, b: number) => mixedRules.mayPass!(race, race.cars[a], race.cars[b]);
  const confirm = () => mixedRules.afterTick!(race, TICK);
  return { race, pass, may, confirm };
}

test('a counterattack needs a run only against the rival who just passed', () => {
  const { race, pass, may, confirm } = field();
  pass(1, 0);
  assert.equal(may(0, 1), true);
  confirm();
  assert.equal(may(0, 1), false);
  assert.equal(may(1, 0), true);
  assert.equal(may(0, 2), true);
  assert.equal(may(3, 1), true);
  race.cars[0].v += 4;
  assert.equal(may(0, 1), true);
  race.cars[0].v -= 4;
  race.cars[1].off = 1;
  assert.equal(may(0, 1), true);
  race.cars[1].off = 0;
  race.cars[1].state = 'spin';
  assert.equal(may(0, 1), true);
});

test('each confirmation is remembered once, even in a group', () => {
  const { race, pass, may, confirm } = field();
  pass(21, 20);
  pass(22, 20);
  race.events.push({ type: 'contact', cars: [23, 20], t: race.tick / TICK_RATE, tick: race.tick });
  confirm();
  assert.equal(may(20, 21), false);
  assert.equal(may(20, 22), false);
  assert.equal(may(20, 23), true);
  race.tick += 5 * TICK_RATE;
  confirm();
  race.cars[20].v += 0.6;
  assert.equal(may(20, 21), true);
  race.cars[20].v -= 0.6;
  assert.equal(may(20, 21), false);
  race.tick += 5 * TICK_RATE;
  assert.equal(may(20, 21), true);
  assert.equal(may(20, 22), true);
});

test('small grids, opening laps, cross-class moves and new sessions have no restriction', () => {
  for (const f of [field(20), field(40, 1)]) {
    f.pass(0, 1);
    f.confirm();
    assert.equal(f.may(1, 0), true);
  }
  const f = field();
  f.pass(0, 22);
  f.pass(0, 1);
  f.confirm();
  assert.equal(f.may(22, 0), true);
  assert.equal(f.may(1, 0), false);
  assert.equal(field().may(1, 0), true);
});
