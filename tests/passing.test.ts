import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Car, Race } from 'race-manager-3d-engine';
import { leaveRoom, raceSideBySide } from '../src/rules/passing.ts';

function car(classId: 'lmp900' | 'gt1', s: number, d: number) {
  return { entry: { classId }, s, d, progress: s + (classId === 'gt1' ? 0 : 1000),
    v: classId === 'gt1' ? 40 : 52, path: 'main', off: 0, state: 'drive',
    finished: false, passSide: 1, passTarget: 2, defendTimer: 1, defendCooldown: 0,
  } as unknown as Car;
}

function aim(subject: Car, others: Car[], v = 65) {
  const race = { cars: [subject, ...others], lapLength: 1000, pathOf: () => ({ halfAt: () => 5 }) };
  const target = { d: 0, v, follow: true };
  leaveRoom(race as unknown as Race, subject, target);
  return target;
}

test('the approaching prototype picks open asphalt and leaves braking intact', () => {
  for (const sign of [1, -1]) {
    const p = car('lmp900', 100, 0), g = car('gt1', 111, sign * 0.4);
    const plan = aim(p, [g]);
    assert.ok(plan.d * sign < -2.8);
    assert.ok(plan.v < 45 && plan.v >= g.v);
    assert.equal(aim(p, [g], 24).v, 24);
    assert.equal(p.passSide, 0);
    assert.equal(p.defendTimer, 0);
    assert.equal(p.v, 52);
    assert.equal(g.v, 40);
    assert.equal(g.d, sign * 0.4);
  }
});

test('remain separated across the line until the whole car clears', () => {
  const p = car('lmp900', 998, 1.6), g = car('gt1', 2, -1.6);
  g.progress += 1000;
  assert.ok(aim(p, [g]).d > 1.6);
  assert.ok(aim(g, [p]).d < -1.6);
  p.s = 8;
  p.progress += 10;
  assert.ok(aim(g, [p]).d < 0);
  p.s = 16;
  p.progress += 8;
  assert.deepEqual(aim(g, [p]), { d: 0, v: 65, follow: true });
});

test('do not squeeze between two GTs or steer beyond the edge', () => {
  const p = car('lmp900', 100, 0.3);
  const pair = [car('gt1', 108, -1), car('gt1', 109, 1.6)];
  const target = aim(p, pair);
  assert.equal(target.d, p.d);
  assert.ok(target.v < 42);
  assert.deepEqual(aim(p, pair.reverse()), target);
  p.d = 3.4;
  assert.equal(aim(p, [car('gt1', 108, 2)]).d, 3.75);
});

test('do not interfere with same-lap starts, other battles, or engine recovery', () => {
  const p = car('lmp900', 100, 0), g = car('gt1', 108, 0);
  for (const other of [car('lmp900', 104, 1), { ...g, progress: 1108 }, { ...g, off: 1 },
    { ...g, finished: true }, { ...g, path: 'pit' }, { ...g, state: 'recover' as const },
    { ...g, state: 'spin' as const }, car('gt1', 131, 1)]) {
    assert.deepEqual(aim(p, [other]), { v: 65, d: 0, follow: true });
    assert.equal(p.passSide, 1);
    assert.equal(p.defendTimer, 1);
  }
});

function rival(subject: Car, others: Car[], d = 0) {
  const race = { cars: [subject, ...others], lapLength: 1000, pathOf: () => ({ halfAt: () => 5 }) };
  const target = { d, v: 25, follow: true };
  raceSideBySide(race as unknown as Race, subject, target);
  return target;
}

test('a committed attack stops a late block before the rival is alongside', () => {
  const leader = { ...car('gt1', 108, 0), lap: 2, idx: 2 };
  const rivalCar = { ...car('gt1', 99, 2), lap: 2 };
  assert.deepEqual(rival(leader, [{ ...rivalCar, passTarget: 1 }]), { d: 0, v: 25, follow: true });
  assert.equal(leader.defendTimer, 1);
  assert.equal(rival(leader, [rivalCar]).d, 0);
  assert.equal(leader.defendTimer, 0);
  rivalCar.progress += 2;
  const aim = rival(leader, [rivalCar], 2);
  assert.ok(aim.d < -0.8);
  assert.equal(aim.follow, false);
  assert.equal(aim.v, 25);
  assert.equal(leader.passSide, 1);
});

test('side-by-side room uses unwrapped position, holds a tight middle lane and stays on track', () => {
  const p = { ...car('lmp900', 998, 0), lap: 2 };
  const left = { ...car('lmp900', 2, -2), progress: 2002, lap: 3 };
  const right = { ...left, d: 2 };
  assert.ok(rival(p, [left]).d > 0.8);
  assert.equal(rival(p, [left, right], 2).d, p.d);
  assert.equal(rival(p, [right, left], -2).d, p.d);
  assert.equal(rival({ ...p, d: 3 }, [{ ...left, d: 1 }]).d, 3.75);
});

test('no extra lane request on lap one, in line, during recovery or when lapping', () => {
  const p = { ...car('lmp900', 100, 0), lap: 2 };
  const lead = { ...car('lmp900', 104, 2), lap: 2 };
  assert.equal(rival({ ...p, lap: 1 }, [lead]).follow, true);
  for (const other of [{ ...lead, d: 0.5 }, { ...lead, off: 1 }, { ...lead, progress: 104 },
    { ...lead, state: 'spin' as const }, { ...car('gt1', 104, 2), progress: lead.progress }]) {
    assert.equal(rival(p, [other]).follow, true);
    assert.equal(p.defendTimer, 1);
  }
});
