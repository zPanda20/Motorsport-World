import type { DriveTarget } from 'race-manager-3d-engine';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Car, Race } from 'race-manager-3d-engine';
import { approachStreetCorner, gtBattle } from '../src/rules/passing.ts';
import { raceControl } from '../src/rules/control.ts';
import { mixedRules } from '../src/rules/mixed.ts';

function driver(idx: number, progress: number, classId = 'gt1') {
  return { idx, progress, entry: { classId }, path: 'main', d: 0, s: progress, i: 0,
    passSide: 0, passTarget: -1, defendCooldown: 0, state: 'drive', off: 0,
    v: 50, lap: 1, finished: false, style: 'clean' } as unknown as Car;
}

function road(cars: Car[], id = 'surfers-paradise', ahead = 30) {
  const path = { indexAt: (s: number) => s >= 180 ? 1 : 0 };
  return { cars, track: { def: { id } }, line: () => ({ path, vCap: [80, ahead] }) } as unknown as Race;
}

test('Surfers opening queue anticipates a slow corner and retains harder braking and steering', () => {
  const me = driver(0, 100), front = driver(1, 110);
  front.v = 30;
  const plan = (mixed = false, v = 65, speed = 30) => {
    const target = { v, d: 0.5, follow: true } as DriveTarget;
    approachStreetCorner(road([me, front], undefined, speed), me, target, mixed);
    return target;
  };
  assert.deepEqual(plan(), { v: 29.28, d: 0.5, follow: true });
  assert.equal(plan(false, 18).v, 18);
  assert.equal(plan(false, 65, 62).v, 65);
  front.d = 5;
  assert.equal(plan().v, 65);
  assert.equal(plan(true).v, 30);
  front.d = 0;
  front.progress = 103;
  assert.equal(plan().v, 65);
  front.progress = 110;
  front.off = 1;
  assert.equal(plan().v, 65);
  front.off = 0;
  me.lap = 2;
  assert.equal(plan().v, 65);
});

test('GT1 can race closer after lap one and avoids a late block against a committed rival', () => {
  const lead = driver(0, 100), rival = driver(1, 89);
  const track = road([lead, rival]);
  gtBattle(track, lead, true, false);
  assert.equal(lead.style, 'clean');
  lead.lap = 2;
  gtBattle(track, lead, true, false);
  assert.equal(lead.style, 'balanced');
  assert.equal(lead.defendCooldown, 0);
  rival.passTarget = 0;
  rival.passSide = 1;
  gtBattle(road([lead, rival], 'long-beach'), lead, true, false);
  assert.equal(lead.defendCooldown, 0);
  gtBattle(track, lead, true, false);
  assert.equal(lead.defendCooldown, 0.5);
  gtBattle(track, lead, true, true);
  assert.equal(lead.style, 'clean');
  gtBattle(track, lead, true, false);
  gtBattle(track, lead, false, false);
  assert.equal(lead.style, 'clean');
  const prototype = driver(2, 101, 'lmp900');
  prototype.lap = 2;
  gtBattle(track, prototype, true, false);
  assert.equal(prototype.style, 'clean');
});

test('tight circuit rules preserve vehicle limits, class setup, and green-only comparisons', () => {
  for (const id of ['laguna-seca', 'long-beach', 'surfers-paradise']) {
    assert.equal(raceControl('off', id, 40), mixedRules);
    const rules = raceControl('auto', id, 40);
    assert.equal(rules.setupCar, mixedRules.setupCar);
    assert.equal(rules.vehicle, mixedRules.vehicle);
  }
});
