import type { DriveTarget } from 'race-manager-3d-engine';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Car, Race } from 'race-manager-3d-engine';
import { approachCrossover, leaveRoom, raceSideBySide } from '../src/rules/passing.ts';

function car(classId: 'lmp900' | 'gt1', s: number, d: number) {
  return { entry: { classId }, s, d, progress: s + (classId === 'gt1' ? 0 : 1000),
    v: classId === 'gt1' ? 40 : 52, path: 'main', off: 0, state: 'drive',
    finished: false, passSide: 1, passTarget: 2, defendTimer: 1, defendCooldown: 0,
  } as unknown as Car;
}

function aim(subject: Car, others: Car[], v = 65, close = false) {
  const race = { cars: [subject, ...others], lapLength: 1000, pathOf: () => ({ halfAt: () => 5 }) };
  const target = { d: 0, v, follow: true } as DriveTarget;
  leaveRoom(race as unknown as Race, subject, target, close);
  return target;
}

test('full-grid lapping leaves the GT on line until the prototype commits and keeps the braking limit', () => {
  const proto = car('lmp900', 100, 0), gt = car('gt1', 112, 0);
  assert.equal(aim(proto, [gt], 25, true).v, 25);
  assert.equal(aim(proto, [gt], 65, true).d, 2.25);
  assert.equal(aim(gt, [proto], 40, true).d, 0);
  const near = car('lmp900', 108, 0);
  assert.equal(aim(gt, [near], 40, true).d, -2.25);
  assert.equal(aim(near, [gt], 65, true).d, 2.25);
  assert.equal(aim(proto, [car('gt1', 115, 0)], 65, true).follow, true);
});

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
  const target = { d, v: 25, follow: true } as DriveTarget;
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

function approach(subject: Car, others: Car[], from = 3.5, to = -3.5, v = 60) {
  const race = { cars: [subject, ...others], line: () => ({
    d: [from, to], path: { indexAt(s: number) { assert.equal(s, subject.s + 40); return 1; } },
  }) };
  const target = { d: 2, follow: true, v } as DriveTarget;
  approachCrossover(race as unknown as Race, subject, target);
  return target;
}

test('a trailing car gives way through a sharp crossover on either side, including lap one', () => {
  for (const sign of [-1, 1]) {
    const p = { ...car('lmp900', 998, sign * 2), i: 0, lap: 1 };
    const lead = { ...car('lmp900', 2, -sign), progress: p.progress + 4 };
    const plan = approach(p, [lead], sign * 3.5, -sign * 3.5);
    assert.ok(plan.v < lead.v);
    assert.equal(plan.d, 2);
    assert.ok(plan.follow);
    assert.equal(p.passSide, 1);
    assert.equal(p.v, 52);
    assert.equal(approach(p, [lead], sign * 3.5, -sign * 3.5, 22).v, 22);
  }
});

test('no crossover intervention once level, in open space or during lapping and recovery', () => {
  const p = { ...car('gt1', 101, 2), i: 0 };
  const lead = car('gt1', 105, -1);
  for (const other of [p, { ...lead, progress: 102 }, { ...lead, progress: 111 },
    { ...lead, d: 3 }, { ...lead, d: -4 }, { ...lead, progress: 1105 },
    { ...lead, off: 1 }, { ...lead, finished: true }, { ...lead, state: 'recover' as const },
    { ...car('lmp900', 105, -1), progress: 105 }]) {
    assert.equal(approach(p, [other]).v, 60);
  }
  assert.equal(approach(p, [lead], 2, -2).v, 60);
  assert.equal(approach(p, [lead], 7, 0.1).v, 60);
  assert.equal(approach({ ...p, off: 1 }, [lead]).v, 60);
});

test('the most restrictive target wins in traffic regardless of grid order', () => {
  const p = { ...car('gt1', 101, 2), i: 0 };
  const others = [car('gt1', 105, -1), { ...car('gt1', 109, 1), v: 20 }];
  assert.equal(approach(p, others).v, 21.3);
  assert.equal(approach(p, others.reverse()).v, 21.3);
  assert.equal(approach(p, [{ ...others[1], v: 1 }]).v, 0);
});

test('40-car grids leave a wider lane from ten metres for a committed attack only', () => {
  for (const id of ['gt1', 'lmp900'] as const) {
    for (const sign of [1, -1]) {
      const leader = { ...car(id, 110, 0), lap: 2, idx: 2 };
      const challenger = { ...car(id, 100, 2 * sign), lap: 2 };
      const rest = Array.from({ length: 38 }, (_, i) => car(id, 200 + i * 10, 0));
      const plan = (other: Car) => rival(leader, [other, ...rest]);
      assert.equal(plan({ ...challenger, passTarget: 1 }).follow, true);
      assert.equal(plan({ ...challenger, progress: challenger.progress - 0.1 }).follow, true);
      assert.equal(plan({ ...challenger, passSide: 0 }).follow, true);
      assert.equal(leader.defendTimer, 1);
      assert.equal(rival(leader, [challenger, ...rest.slice(0, 18)]).follow, true);
      assert.deepEqual(plan(challenger), { d: -1.35 * sign, follow: false, v: 25 });
      assert.equal(plan({ ...challenger, progress: challenger.progress + 9, d: sign }).d, -2.35 * sign);
      leader.lap = 1;
      assert.equal(plan(challenger).follow, true);
    }
  }
});
