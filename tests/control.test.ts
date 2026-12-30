import type { DriveTarget } from 'race-manager-3d-engine';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE } from 'race-manager-3d-engine';
import { controlMode, inZone, marshal, raceControl } from '../src/rules/control.ts';
import { mixedRules } from '../src/rules/mixed.ts';

function example() {
  const cars = [40, 950, 300].map((s, idx) => ({
    idx, s, progress: idx ? s : s + 1000, lap: 2, state: 'drive', v: 50, path: 'main',
    off: 0, passSide: 1, passTarget: 1, defendTimer: 1, defendCooldown: 0, ext: { blue: 1 },
  }));
  const race = { cars, tick: 0, lapLength: 1000, order: [0, 1, 2],
    state: { zones: {}, phase: 0, until: 0, distance: 0, leader: 0, signals: [], flags: [], wanted: 0, asked: 0, moving: -1000 },
  } as unknown as Parameters<typeof marshal>[0];
  const at = (sec: number) => {
    race.tick = sec * TICK_RATE;
    marshal(race, false);
    return race.state.phase;
  };
  return { race, cars, at };
}

test('only cars approaching or passing a hazard slow under local yellows, including over the line', () => {
  assert.ok(inZone(740, 40, 1000));
  assert.ok(inZone(160, 40, 1000));
  assert.ok(!inZone(739, 40, 1000));
  assert.ok(!inZone(161, 40, 1000));
  const { race, cars, at } = example();
  cars[0].off = 1;
  at(10);
  const rules = raceControl('auto');
  assert.deepEqual(race.state.signals, [2, 2, 1]);
  assert.equal(rules.mayPass!(race, race.cars[1], race.cars[0]), false);
  assert.equal(rules.mayPass!(race, race.cars[2], race.cars[1]), false);
  assert.equal(cars[1].passSide, 0);
  assert.equal(cars[1].ext.blue, 0);
  assert.equal(cars[2].passSide, 1);
  const target = { v: 77, d: 1, follow: true } as DriveTarget;
  rules.drive!(race, race.cars[1], target);
  assert.equal(target.v, 120 / 3.6);
  cars[0].off = 0;
  at(13);
  assert.equal(race.state.signals[1], 2);
  at(14);
  assert.deepEqual(race.state.signals, [0, 0, 0]);
});

test('an obstruction escalates to full yellow then a safety car and a controlled restart', () => {
  const { race, cars, at } = example();
  cars[0].state = 'spin';
  cars[0].v = 1;
  assert.equal(at(10), 0);
  assert.equal(at(13), 3);
  assert.equal(race.state.signals[2], 3);
  const rules = raceControl('auto');
  const target = { v: 70, d: 1, follow: true } as DriveTarget;
  rules.drive!(race, race.cars[2], target);
  assert.equal(target.v, 80 / 3.6);
  assert.equal(at(17), 4);
  assert.ok(race.state.distance > cars[1].progress);
  assert.equal(at(73), 4);
  cars[0].state = 'drive';
  assert.equal(at(78), 5);
  assert.equal(rules.mayPass!(race, race.cars[1], race.cars[0]), false);
  assert.equal(at(85), 0);
  assert.equal(rules.mayPass!(race, race.cars[1], race.cars[0]), true);
});

test('a cleared incident can return to green without deploying the safety car', () => {
  const { cars, at } = example();
  for (const car of cars.slice(0, 2)) { car.state = 'recover'; car.v = 3; }
  assert.equal(at(10), 3);
  cars.forEach(c => { c.state = 'drive'; });
  assert.equal(at(29), 3);
  assert.equal(at(30), 0);
});

test('automatic control is the default and the green-only baseline stays available', () => {
  assert.equal(controlMode(new URLSearchParams()), 'auto');
  assert.equal(raceControl('off'), mixedRules);
  assert.throws(() => controlMode(new URLSearchParams('control=none')));
  assert.throws(() => controlMode(new URLSearchParams('control=auto&control=off')));
});

test('a pile-up at rest across the timing line deploys immediately and lapped cars follow by road distance', () => {
  const { race, cars, at } = example();
  for (const car of cars.slice(0, 2)) { car.state = 'spin'; car.v = 1; }
  assert.equal(at(20), 4);
  assert.equal(race.state.leader, 2);
  const gt = race.cars[2];
  race.state.distance = race.lapLength * 2 + gt.s + 18;
  const target = { v: 80, d: 0, follow: true } as DriveTarget;
  raceControl('auto').drive!(race, gt, target);
  assert.equal(target.v, 26);
});

test('local warning leaves battles beyond the approach unaffected', () => {
  const { race, cars, at } = example();
  cars[0].off = 1;
  cars[1].s = 340;
  at(10);
  assert.equal(raceControl('auto').mayPass!(race, race.cars[1], race.cars[2]), true);
  cars[1].s = 600;
  at(11);
  assert.equal(race.state.signals[1], 6);
  const target = { v: 90, d: 0, follow: true } as DriveTarget;
  raceControl('auto').drive!(race, race.cars[1], target);
  assert.ok(target.v < 90 && target.v > 120 / 3.6);
});

test('the safety car waits until a pile-up has stopped spinning, but not for ever', () => {
  const { race, cars, at } = example();
  for (const car of cars.slice(0, 2)) car.state = 'spin';
  assert.equal(at(20), 0);
  // Not even the marshals' own yellow while the cars are still going round,
  // though the drivers who can see it slow down.
  assert.deepEqual(race.state.flags, [0, 0, 0]);
  assert.deepEqual(race.state.signals, [2, 2, 1]);
  assert.equal(at(23), 0);
  for (const car of cars.slice(0, 2)) car.v = 0;
  assert.equal(at(24), 0);
  assert.deepEqual(race.state.flags, [0, 0, 0]);
  assert.equal(at(24.5), 4);

  const long = example();
  for (const car of long.cars.slice(0, 2)) car.state = 'spin';
  assert.equal(long.at(20), 0);
  for (let s = 21; s < 36; s++) assert.equal(long.at(s), 0);
  assert.equal(long.at(36), 4);
});

test('a call made while cars spin is kept when they have driven away', () => {
  const { cars, at } = example();
  for (const car of cars.slice(0, 2)) car.state = 'spin';
  assert.equal(at(20), 0);
  cars.forEach(c => { c.state = 'drive'; });
  assert.equal(at(21), 0);
  assert.equal(at(21.5), 4);
});

test('one car spinning brings the local yellow when it has stopped', () => {
  const { race, cars, at } = example();
  cars[0].state = 'spin';
  at(10);
  assert.deepEqual(race.state.flags, [0, 0, 0]);
  assert.deepEqual(race.state.signals, [2, 2, 1]);
  cars[0].v = 0.5;
  at(11);
  assert.deepEqual(race.state.flags, [0, 0, 0]);
  at(11.5);
  assert.deepEqual(race.state.flags, [2, 2, 1]);
  // It stays out if the car is hit and sent round again.
  cars[0].v = 20;
  at(12);
  assert.deepEqual(race.state.flags, [2, 2, 1]);
  assert.deepEqual(race.state.flags, race.state.signals);
});
