import assert from 'node:assert/strict';
import test from 'node:test';
import { decisions } from '../src/world/career.ts';
import {
  appointments, initialStaff, presets, progressStaff, projectFor, staffSummary, type WinterPlan,
} from '../src/world/staff.ts';

test('an employee changes authority and the new team receives the project', () => {
  const previous = initialStaff('factory');
  const next = progressStaff(previous, 2, { job: 'independent', project: 'pace' });
  assert.equal(previous.role, 'factory');
  assert.deepEqual(next.employment, [{ year: 1, role: 'factory' }, { year: 2, role: 'independent' }]);
  assert.throws(() => decisions({ role: next.role, plans: [{ factory: 'back' }] }, []), /authority/);
  assert.doesNotThrow(() => decisions({ role: next.role, plans: [{ customer: 'coach' }] }, []));
  assert.deepEqual(projectFor(next), {
    team: 'gipfel', kind: 'pace', cost: 40, round: 2, pace: 1.002, wear: 1,
  });
  const director = progressStaff(next, 3, { job: 'manufacturer', project: 'durability' });
  assert.deepEqual(projectFor(director), {
    team: 'bmw-works-racing', kind: 'durability', cost: 25, round: 1, pace: 1, wear: 0.95,
  });
  assert.throws(() => decisions({ role: director.role, plans: [{ customer: 'coach' }] }, []), /authority/);
  assert.equal(projectFor(progressStaff(director, 4, { project: 'none' })), null);
});

test('a promoted engineer retains personal history through ten winter saves', () => {
  const initial = initialStaff('factory');
  let staff = initial;
  for (let year = 2; year <= 11; year++) {
    const loaded = JSON.parse(JSON.stringify(staff));
    const next = progressStaff(loaded, year, {});
    assert.deepEqual(next, progressStaff(staff, year, {}));
    assert.deepEqual(loaded, staff);
    for (const e of next.engineers) {
      const before = staff.engineers.find(x => x.id === e.id)!;
      assert.deepEqual(e.history.slice(0, -1), before.history);
      assert.equal(e.history.at(-1)!.year, year);
    }
    staff = next;
  }
  assert.equal(initial.engineers[0].history.length, 1);
  assert.match(staffSummary(staff).join(' '), /Y1 Race engineer → Y2 Lead engineer → Y\d Technical director/);
});

test('appointments enforce one valid role and one design slot per winter', () => {
  const staff = initialStaff('independent');
  assert.deepEqual(appointments(staff), ['independent', 'factory', 'manufacturer']);
  for (const invalid of [{ job: 'spectator' }, { job: 'unknown' }, { project: 'all' },
    { project: 'pace', team: 'bmw-works-racing' }, { project: ['pace', 'durability'] }])
    assert.throws(() => progressStaff(staff, 2, invalid as WinterPlan));
  assert.throws(() => progressStaff(staff, 3, {}), /year/);
  assert.throws(() => progressStaff(progressStaff(staff, 2, {}), 2, {}), /year/);
  const spectator = initialStaff('spectator');
  assert.deepEqual(appointments(spectator), ['spectator']);
  assert.throws(() => progressStaff(spectator, 2, { job: 'manufacturer' }), /delegate/);
  assert.throws(() => progressStaff(spectator, 2, { project: 'none' }), /delegate/);
  assert.equal(progressStaff(spectator, 2, {}).role, 'spectator');
});

test('finance presets expose only opening cash and guaranteed sponsorship', () => {
  assert.deepEqual(presets, {
    easy: { funds: 400, sponsor: 100 },
    medium: { funds: 320, sponsor: 80 },
    hard: { funds: 240, sponsor: 60 },
  });
});
