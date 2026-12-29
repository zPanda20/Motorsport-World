import assert from 'node:assert/strict';
import { test } from 'node:test';
import sources from '../content/sources.json' with { type: 'json' };
import { circuits, makes, models } from '../src/race/catalogue.ts';
import { formats, parseTrial, trialField, type Trial } from '../src/race/trial.ts';
import { marketOptions } from '../src/world/market.ts';
import { entrants, lockPlan, needsPlan, resolve, restore, snapshot, type Report } from '../src/world/season.ts';
import { newTour, transition } from '../src/world/years.ts';
import opening from '../docs/evidence/m5-opening.json' with { type: 'json' };

test('the C1 catalogue only uses verified road layouts, with a camera file for each', () => {
  const keys = Object.keys(sources.sha256);
  const paths = keys.filter(k => /^parc-ferme\/tracks\/[^/]+\.json$/.test(k));
  assert.equal(paths.length, circuits.length);
  for (const id of circuits) {
    for (const dir of ['', 'cameras/']) assert.ok(keys.includes('parc-ferme/tracks/' + dir + id + '.json'));
  }
  for (const id of ['bern', 'berlin', 'berlin-clockwise', 'new-york', 'rome', 'hong-kong', 'paris', 'seoul',
    'london', 'santiago', 'sao-paulo', 'marrakesh', 'montreal-street', 'punta-del-este', 'test-circuit',
    'daytona-oval', 'indianapolis-oval', 'charlotte-roval', 'monaco', 'constructor', '__proto__']) {
    assert.ok(!keys.some(key => key.startsWith('parc-ferme/') && key.endsWith('/' + id + '.json')));
    assert.throws(() => parseTrial(new URLSearchParams({ track: id, model: 'mazda', format: 'works' })));
  }
  assert.ok(!keys.some(key => key.startsWith('parc-ferme/') && key.endsWith('-oval.json')));
});

test('works and independent grids preserve each model, seat, person and livery assignment', () => {
  for (const format of Object.keys(formats) as Trial['format'][]) for (const model of models) {
    const params = new URLSearchParams({ track: 'fuji', model, format });
    const { entries } = trialField(parseTrial(params));
    const size = format === 'works' || format === 'customer' ? 24 : 20;
    assert.equal(entries.length, size);
    assert.equal(entries[0].model, model);
    for (const ids of [entries.map(e => e.driver.id), entries.map(e => e.driver.number),
      entries.map(e => e.seatId), entries.map(e => e.entryId)]) assert.equal(new Set<string | number>(ids).size, size);
    for (const car of entries) {
      assert.equal(car.driver.team, car.organisationId);
      assert.ok(Object.hasOwn(makes, car.model));
      if (!car.independent)
        assert.ok(Object.hasOwn(sources.sha256, 'livery-garage/liveries/class-1/' + car.livery + '.webp'));
    }
  }
  for (const arg of ['model', 'format'])
    assert.throws(() => parseTrial(new URLSearchParams({ track: 'fuji', model: 'lexus', format: 'works', [arg]: 'constructor' })));
});

test('each of the 37 suppliers delivers the chosen car after a saved winter without changing works entries', () => {
  let s = newTour('independent', 'medium');
  for (const report of opening as Report[]) {
    if (needsPlan(s)) s = lockPlan(s, {});
    s = resolve(s, report);
  }
  const winter = transition(s, { type: 'open', plan: {} });
  const offers = marketOptions(winter.tour!.winter!.state, 'independent');
  assert.equal(offers.length, 37);
  for (const model of models) {
    const offer = offers.find(o => o.decision.type === 'manufacturer' && o.decision.manufacturer === model)!;
    const change = transition(winter, { type: 'step', decision: offer.decision });
    const next = transition(restore(structuredClone(snapshot(change))), { type: 'delegate' });
    const ready = lockPlan(restore(snapshot(next)), { tyre54: 'late' });
    assert.equal(ready.career!.terms!.supplier, model);
    const list = entrants(ready);
    const team = list.filter(e => e.organisationId === 'gipfel');
    assert.equal(team.length, 2);
    assert.ok(team.every(e => e.model === model && e.make === makes[model] && e.livery.startsWith('test-gipfel-')));
    assert.equal(list.find(e => e.driver.number === 1)!.model, 'bmw');
  }
});
