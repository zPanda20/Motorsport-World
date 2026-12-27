import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRace } from 'race-manager-3d-engine';
import opening from '../docs/evidence/m5-opening.json' with { type: 'json' };
import { eventFor, raceContext, simulate } from '../src/race/championship.ts';
import { marketOptions } from '../src/world/market.ts';
import { entrants, lockPlan, needsPlan, resolve, restore, snapshot, type Report, type Season } from '../src/world/season.ts';
import { balances, newTour, transition } from '../src/world/years.ts';

function completed() {
  let s = newTour('independent', 'medium');
  for (const r of opening as Report[]) {
    if (needsPlan(s)) s = lockPlan(s, {});
    s = resolve(s, r);
  }
  return s;
}
const reload = (s: Season) => restore(JSON.parse(JSON.stringify(snapshot(s))));
const change = (s: Season) => marketOptions(s.tour!.winter!.state, 'independent').find(x =>
  x.decision.type === 'manufacturer' && x.decision.manufacturer === 'mazda')!.decision;

test('a job change applies before supplier negotiations and survives the next calendar', () => {
  const first = completed();
  const appointment = { type: 'open', plan: { job: 'factory', project: 'pace' } } as const;
  assert.throws(() => transition(newTour('factory', 'easy'), appointment), /season first/);
  const winter = reload(transition(first, appointment));
  assert.throws(() => transition(winter, appointment), /already/);
  assert.throws(() => transition(winter, { type: 'step', decision: change(winter) }), /authority/);
  const next = transition(winter, { type: 'delegate' });
  assert.deepEqual(next.tour!.history[0].closing, balances(first));
  assert.deepEqual(next.tour!.history[0].standings, first.standings);
  assert.equal(next.tour!.staff.engineers[0].history.length, 2);
  assert.throws(() => lockPlan(next, { customer: 'coach' }), /authority/);
  assert.throws(() => resolve(lockPlan(next, {}), first.log[0]), /order/);
  const ready = lockPlan(next, { factory: 'back' });
  assert.equal(ready.career!.role, 'factory');
  assert.deepEqual(reload(ready), ready);
});

test('a mismatched winter employer or calendar cannot authorize decisions on reload', () => {
  const s = transition(completed(), { type: 'open', plan: {} });
  const pending = s.tour!.winter!;
  pending.staff.role = 'factory';
  assert.throws(() => reload(s), /winter appointment/);
  pending.staff.role = 'independent';
  pending.state.season++;
  assert.throws(() => reload(s), /winter market/);
  pending.state.season--;
  pending.state.offSeason = null;
  assert.throws(() => reload(s), /winter market/);
});

test('mid-winter reload reproduces the next grid, oil and engineering effects apply once', async () => {
  const winter = transition(completed(), { type: 'open', plan: { project: 'pace' } });
  const suppliers = transition(winter, { type: 'step', decision: change(winter) });
  const oil = marketOptions(suppliers.tour!.winter!.state, 'independent')
    .find(x => x.decision.type === 'partner' && x.decision.partner === 'Arc')!;
  const partners = transition(suppliers, { type: 'step', decision: oil.decision });
  const next = transition(reload(partners), { type: 'delegate' });
  assert.deepEqual(next, transition(partners, { type: 'delegate' }));
  assert.equal(next.tour!.market.season, 2);
  assert.equal(next.standings.payments.length, 0);
  assert.equal(entrants(next).filter(e => e.organisationId === 'gipfel' && e.model === 'mazda').length, 2);
  assert.throws(() => lockPlan(next, { supplier: 'bmw' }), /off-season/);
  const s = lockPlan(next, { customer: 'base' });
  const h = eventFor(s, s.weekends[0], 'practice');
  const e = h.field.entries.find(e => e.organisationId === 'gipfel')!;
  assert.equal(e.calls.development, 1);
  assert.equal(e.calls.marketPace, 1.0015 * 0.997);
  const spa = eventFor({ ...s, career: { ...s.career!, plans: [{}, {}, { customer: 'coach' }] } },
    { id: 'test', track: 'spa' }, 'practice');
  const car = spa.field.entries.find(x => x.seatId === e.seatId)!;
  assert.equal(car.calls.development, 1.002);
  const race = createRace(await raceContext(spa), { ...spa.field, entries: [car] }, { frames: 'none' });
  try {
    const prepared = 1 + (car.driver.ratings.pace - 75) * 0.0008 + 0.003;
    assert.equal(race.cars[0].ext.base, prepared * (1.0015 * 0.997 * 1.002));
  } finally { race.dispose(); }
});

test('identical grid, seed and instructions give the same race across all finance presets', async () => {
  const trials = (['easy', 'medium', 'hard'] as const).map(preset => {
    const s = lockPlan(newTour('spectator', preset), {});
    const event = eventFor(s, s.weekends[0], 'practice');
    return { ...event, stage: 'a' as const, field: { ...event.field, laps: 1, entries: event.field.entries.slice(0, 12) } };
  });
  const base = await simulate(trials[0]);
  assert.ok(base.checksum);
  for (const event of trials.slice(1)) {
    assert.deepEqual(event, trials[0]);
    assert.deepEqual(await simulate(event), base);
  }
});
