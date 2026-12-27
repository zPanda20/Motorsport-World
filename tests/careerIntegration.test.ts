import assert from 'node:assert/strict';
import test from 'node:test';
import { eventFor } from '../src/race/championship.ts';
import { decisions } from '../src/world/career.ts';
import { entrants, lockPlan, needsPlan, resolve, restore, snapshot, startCareer, type Save } from '../src/world/season.ts';
import reference from '../docs/evidence/m3-season.json' with { type: 'json' };

// Reuse the official M3 classification as fixed inputs to isolate financial
// accounting and entry identity from the physical effects exercised by capture:m4.
const weekend = (reference as Save).log.slice(0, 5);

test('unowned roles, including every assignment in spectator mode, run the same field when delegated', () => {
  const events = (['factory', 'independent', 'manufacturer', 'spectator'] as const).map(role => {
    const s = lockPlan(startCareer(role), {});
    return eventFor(s, s.weekends[0], 'practice');
  });
  for (const event of events) assert.deepEqual(event, events[0]);
});

test('committed plans survive reload, are immutable through replay and spend only once', () => {
  let s = startCareer('factory');
  assert.throws(() => resolve(s, weekend[0]), /Confirm/);
  assert.throws(() => eventFor(s, s.weekends[0], 'practice'), /Missing/);
  const plan = { factory: 'back' as const };
  s = lockPlan(s, plan);
  assert.throws(() => lockPlan(s, {}), /locked/);
  const grid = eventFor(s, s.weekends[0], 'practice');
  assert.equal(grid.field.entries.length, 54);
  for (const e of grid.field.entries) {
    const prep = e.driver.number === 1 ? 0.004 : e.organisationId === 'gipfel' ? 0.005 : 0;
    assert.equal(('preparation' in e.calls && e.calls.preparation) || 0, prep);
  }
  for (const r of weekend) {
    s = resolve(s, r);
    assert.deepEqual(restore(snapshot(s)), s);
    assert.equal(resolve(s, r), s);
  }
  assert.equal(needsPlan(s), true);
  const next = lockPlan(s, { factory: 'request' });
  assert.deepEqual(eventFor(next, next.weekends[0], 'practice'), grid);
  const [first, second] = decisions(next.career!, next.standings.payments);
  assert.equal(first.cost.factory, 80);
  assert.equal(second.before.factory, 220 + first.income.factory);
  assert.equal(second.support, 'works');
  assert.deepEqual(restore(snapshot(next)), next);
});

test('supplier changes the correct cars, badges and make standings without moving seats or team points', () => {
  const run = (supplier: 'bmw' | 'mazda') => weekend.reduce(resolve, lockPlan(startCareer('independent'), { supplier }));
  const a = run('bmw'), b = run('mazda');
  assert.deepEqual(a.standings.teams, b.standings.teams);
  assert.deepEqual(a.standings.drivers, b.standings.drivers);
  assert.notDeepEqual(a.standings.manufacturers, b.standings.manufacturers);
  assert.deepEqual(entrants(a).map(e => e.entryId), entrants(b).map(e => e.entryId));
  const changed = entrants(b).filter((e, i) => e.model !== entrants(a)[i].model);
  assert.deepEqual(changed.map(e => [e.driver.number, e.make, e.model]), [[54, 'Mazda', 'mazda'], [55, 'Mazda', 'mazda']]);
  assert.throws(() => lockPlan(b, { supplier: 'bmw' }), /locked/);
  assert.deepEqual(restore(snapshot(b)), b);
});

test('restore validates the role, weekend boundary and supplier commitment', () => {
  const data = snapshot(startCareer('manufacturer'));
  assert.equal(data.version, 2);
  assert.throws(() => restore({ ...data, log: weekend }), /Confirm/);
  assert.throws(() => restore({ ...data, career: { role: 'spectator', plans: [{ support: 'works' }] } }), /authority/);
  assert.throws(() => restore({ ...data, career: { role: 'manufacturer', plans: [{}, {}] } }), /future/);
  assert.throws(() => restore({ ...data, log: weekend, career: {
    role: 'independent', plans: [{ supplier: 'bmw' }, { supplier: 'mazda' }],
  } }), /locked/);
});
