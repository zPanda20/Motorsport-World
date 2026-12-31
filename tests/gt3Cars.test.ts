// GT3's late 2010s cars in the career world: each make in a year of its own, different in every save, also in older saves.
import assert from 'node:assert/strict';
import test from 'node:test';
import art from '../src/view/career/art.json' with { type: 'json' };
import { DATA } from '../src/universe/data/index.ts';
import { advanceNow, headline, newWorld } from '../src/universe/api.ts';
import { drawGt3Cars, LATE_WINDOW, NEW_GT3 } from '../src/universe/data/gt3Cars.ts';
import { makesIn, planOf } from '../src/universe/build.ts';
import { newCarsModule } from '../src/series/gt3/newCars.ts';
import { toSave, upgrade } from '../src/storage/careers.ts';
import type { World } from '../src/universe/types.ts';

const start = (seed: number): World => {
  const w = newWorld({ seed, start: 2015, name: 'Watcher', mode: 'spectator' });
  for (const k of Object.keys(w.player.stops) as (keyof World['player']['stops'])[]) w.player.stops[k] = false;
  return w;
};
const nextYear = (w: World) => advanceNow(w, { until: 'date', date: { year: w.date.year + 1, week: 1 } }).world;
const cars = (w: World) => Object.values(w.entries).filter(e => e.classId === 'gt3');
/** The save as it was before these cars were in the game. */
const before = (w: World) => {
  const old: World = JSON.parse(JSON.stringify(w));
  for (const id of NEW_GT3) delete planOf(old).evo[id];
  delete old.modules['gt3-cars'];
  return old;
};

test('the cars arrive one or a few a year, in another order in every save', () => {
  const plans = Array.from({ length: 40 }, (_, seed) => drawGt3Cars(seed));
  for (const plan of plans) {
    assert.deepEqual(new Set(Object.keys(plan)), NEW_GT3);
    assert.equal(new Set(Object.values(plan)).size, LATE_WINDOW[1] - LATE_WINDOW[0] + 1);
    assert.equal(plan['gt3/honda-nsx'], plan['gt3/acura-nsx']);
  }
  assert.ok(new Set(plans.map(p => JSON.stringify(p))).size > 35);
  for (const id of NEW_GT3) {
    assert.ok(DATA.models.some(m => m.id === id), id);
    assert.ok((art.blank as string[]).includes(id), id + ' has no career picture');
  }
});

test('teams get a car in its year and not before, and makes without one race on', () => {
  let w = start(3);
  const plan = drawGt3Cars(3);
  for (let year = 2015; year <= 2017; year++, w = nextYear(w)) {
    const running = new Set(cars(w).map(e => e.modelId));
    for (const id of NEW_GT3) if (plan[id] > year) assert.ok(!running.has(id), id + ' races in ' + year);
    for (const [id, y] of Object.entries(plan)) if (y === year && y > 2015) assert.ok(running.has(id), id + ' is missing in ' + year);
    for (const make of ['ferrari', 'bmw', 'mclaren', 'aston-martin', 'bentley']) assert.ok(cars(w).some(e => e.makeId === make), make + ' in ' + year);
    assert.equal(makesIn(DATA, 'gt3', w).includes('cadillac'), plan['gt3/cadillac-ats-v-gt3'] <= year);
    for (const e of cars(w)) if (e.modelId.endsWith('-nsx')) assert.equal(e.makeId, w.orgs[e.orgId].region === 'americas' ? 'acura' : 'honda');
  }
  for (const n of w.news.filter(x => x.type === 'gt3/new-make' || x.type === 'evo')) assert.doesNotMatch(headline(w, n).text, /undefined|gt3\//);
});

test('a career from before the cars loads, keeps its grid this season and gets them from the next', () => {
  const old = before(start(3)), now = cars(old).map(e => e.modelId);
  const w = upgrade(toSave('Old', old));
  assert.deepEqual(cars(w).map(e => e.modelId), now);
  assert.ok([...NEW_GT3].every(id => planOf(w).evo[id] + 1 > 2015));
  const later = nextYear(w);
  assert.equal(later.date.year, 2016);
  assert.ok(cars(later).some(e => NEW_GT3.has(e.modelId)));
  // A career that is past the window already: still not all in one year.
  const far = before(start(3)); far.date.year = 2024;
  newCarsModule.init!(far, undefined as never);
  const years = [...NEW_GT3].map(id => planOf(far).evo[id] + 1);
  assert.equal(Math.min(...years), 2025);
  assert.equal(new Set(years).size, 5);
});
