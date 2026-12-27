import test from 'node:test';
import assert from 'node:assert/strict';
import { decisions, opening, type Career, type Plan, type Role } from '../src/world/career.ts';
import { restore, type Save } from '../src/world/season.ts';
import reference from '../docs/evidence/m3-season.json' with { type: 'json' };

const payments = restore(reference as Save).standings.payments;
const run = (role: Role, ...plans: Plan[]) => decisions({ role, plans }, payments);

test('delegation and spectator AI make identical affordable decisions for all roles', () => {
  const ai = run('spectator', {}, {}, {});
  assert.deepEqual(ai.map(d => d.support), ['gipfel', 'gipfel', 'none']);
  assert.equal(ai[2].after.manufacturer, 60);
  for (const role of ['factory', 'independent', 'manufacturer'] as const) {
    assert.deepEqual(run(role, {}, {}, {}), ai);
  }
  for (const d of ai) assert.ok(Object.values(d.after).every(balance => balance >= 0));
  assert.equal(ai[0].cost.independent, 360);
  assert.deepEqual(ai[0].before, opening);
  assert.deepEqual(ai[1].before, ai[0].after);
});

test('one request redirects BMW support, and only the director can save it for Spa', () => {
  const [request] = run('factory', { factory: 'request' });
  assert.equal(request.cost.factory, 40);
  assert.equal(request.support, 'works');
  assert.equal(request.cost.manufacturer, 120);
  assert.equal(run('factory', { factory: 'back' })[0].cost.factory, 80);
  assert.throws(() => run('factory', {}, {}, { factory: 'request' }), /no support/);
  const director = run('manufacturer', { support: 'none' }, {}, { support: 'works' });
  assert.deepEqual(director.map(d => d.cost.manufacturer), [0, 120, 120]);
  assert.throws(() => run('manufacturer', {}, {}, { support: 'gipfel' }), /budget/);
});

test('season supplier is paid once and constrains the AI allocation', () => {
  const deal = run('independent', { supplier: 'mazda', customer: 'coach' }, { customer: 'base' });
  assert.deepEqual(deal.map(d => d.cost.independent), [280, 0]);
  assert.deepEqual(deal.map(d => d.support), ['works', 'works']);
  assert.equal(deal[1].supplier, 'mazda');
  assert.throws(() => run('independent', {}, { supplier: 'mazda' }), /locked/);
});

test('changing the viewed account, mixing keys, or injecting invalid saved choices fails', () => {
  const choices: Plan[] = [{ factory: 'back' }, { supplier: 'bmw' }, { customer: 'coach' }, { support: 'works' }];
  const owners = ['factory', 'independent', 'independent', 'manufacturer'];
  for (const role of ['factory', 'independent', 'manufacturer', 'spectator'] as const) {
    choices.forEach((plan, i) => {
      if (role !== owners[i]) assert.throws(() => run(role, plan), /authority/);
    });
  }
  for (const plan of [{ supplier: 'bmw', support: 'gipfel' }, { role: 'manufacturer' }, { supplier: 'free' },
    { customer: null }, Object.create({ support: 'works' }), [], null]) {
    assert.throws(() => run('independent', plan));
  }
  assert.throws(() => decisions({ role: 'constructor', plans: [] } as unknown as Career, []));
  assert.throws(() => run('factory', {}, {}, {}, {}));
});

test('settlement credits each team once and cannot pay for a decision retroactively', () => {
  const c: Career = { role: 'independent', plans: [{ customer: 'coach' }, { customer: 'coach' }, { customer: 'coach' }] };
  const hock = payments.filter(p => p.roundId === 'c1-trial-54-hockenheim');
  const spa = payments.filter(p => p.roundId === 'c1-trial-54-spa');
  assert.throws(() => decisions(c, spa), /budget/);
  assert.throws(() => decisions(c, [...payments, payments[0]]), /Duplicate/);
  const tally = decisions(c, payments);
  const expected = Math.floor(hock.filter(p => p.entryId.includes('gipfel')).reduce((n, p) => n + p.amount, 0) / 20);
  assert.equal(tally[0].after.independent, 600 - 360 - 100 + expected);
  assert.deepEqual(decisions(structuredClone(c), payments), tally);
});
