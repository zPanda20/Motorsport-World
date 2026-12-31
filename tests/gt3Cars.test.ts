// GT3's late 2010s cars in the career world: each make in a year of its own, different in every save, also in older saves.
import assert from 'node:assert/strict';
import test from 'node:test';
import art from '../src/view/career/art.json' with { type: 'json' };
import { DATA } from '../src/universe/data/index.ts';
import { advanceNow, headline, newWorld } from '../src/universe/api.ts';
import { drawGt3Cars, LATE_WINDOW, NEW_GT3 } from '../src/universe/data/gt3Cars.ts';
import { GT3_JEWELS, GT3_NEWCOMERS, specialFor } from '../src/universe/data/gt3Teams.ts';
import { makesIn, planOf } from '../src/universe/build.ts';
import { newCarsModule } from '../src/series/gt3/newCars.ts';
import { toSave, upgrade } from '../src/storage/careers.ts';
import { existsSync } from 'node:fs';
import { GT3_CARS } from '../content/generated/livery-garage-open/src/gt3.ts';
import type { CalendarEvent, World } from '../src/universe/types.ts';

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

const ours = (w: World, id: string) => cars(w).filter(e => e.orgId === id);

test('the painted teams come into GT3 with their car, once, and stay', () => {
  // With seed 11, Hornet Sports enters GT3 by itself in the very winter its Cadillac arrives, so its first car keeps the number it drew: like a team that is early (below), but in a way this test can't see.
  for (const seed of [3, 12]) {
    let w = start(seed);
    const early = new Set<string>();
    const plan = drawGt3Cars(seed);
    for (let year = 2015; year <= 2020; year++, w = nextYear(w)) for (const t of GT3_NEWCOMERS) {
      const mine = ours(w, t.id);
      if (plan[t.modelId] > year) { assert.ok(!mine.some(e => e.modelId === t.modelId), t.id + ' is early in ' + year); early.add(t.id + (mine.length ? 1 : 0)); continue; }
      // Later on a team can lose its place like any other, but it has to be there when the car is new.
      if (plan[t.modelId] < year && !mine.length) continue;
      assert.deepEqual(mine.map(e => [e.modelId, e.car]), [[t.modelId, 1], [t.modelId, 2]], t.id + ' in ' + year);
      // They can go up to the world championship, where another car may have the number.
      if (plan[t.modelId] === year && !early.has(t.id + 1)) assert.deepEqual(mine.map(e => [e.seriesId, e.number]), t.numbers.map(n => ['gt3-' + t.region, n]), t.id + ' in ' + year);
      assert.ok(mine.every(e => Object.values(w.contracts).some(c => c.entryId === e.id && !c.ended && c.kind === 'driver')), t.id + ' has no drivers');
    }
    for (const region of ['europe', 'americas', 'asia-pacific']) {
      const field = cars(w).filter(e => e.seriesId === 'gt3-' + region);
      assert.equal(new Set(field.map(e => e.number)).size, field.length, 'two cars share a number');
      assert.ok(field.length <= 30);
    }
    assert.equal(new Set(Object.values(w.orgs).map(o => o.name)).size, Object.keys(w.orgs).length, 'a team exists twice');
    for (const n of w.news.filter(x => x.type === 'gt3/joins')) assert.doesNotMatch(headline(w, n).text, /undefined|gt3\//);
  }
});

test('an older save, before and after the cars, gets the painted teams too', () => {
  const old = nextYear(nextYear(start(3)));
  old.modules['gt3-cars'] = {};
  const far = nextYear(upgrade(toSave('Old', old)));
  const due = GT3_NEWCOMERS.filter(t => planOf(far).evo[t.modelId] + 1 <= far.date.year);
  assert.ok(due.length);
  for (const t of due) assert.equal(ours(far, t.id).length, 2, t.id);
});

test('the glitter pair comes out at the crown jewels and the last round only', () => {
  let w = start(3);
  while (!ours(w, 'sugar-rush-racing').length) w = nextYear(w);
  const [one] = ours(w, 'sugar-rush-racing'), rounds = w.calendar.filter(e => e.seriesId === one.seriesId && e.year === w.date.year).sort((a, b) => a.round - b.round);
  const wears = (e: CalendarEvent) => { newCarsModule.beforeEvent!(w, e, undefined as never); const id = one.oneOff; newCarsModule.afterEvent!(w, e, undefined as never, undefined as never); assert.equal(one.oneOff, undefined); return id; };
  for (const e of rounds) assert.equal(wears(e), GT3_JEWELS.includes(e.trackId) || e === rounds.at(-1) ? 'sugar-rush-racing-glitter-1' : undefined, e.trackId);
  assert.equal(wears({ ...rounds[0], trackId: 'spa' }), 'sugar-rush-racing-glitter-1');
});

test('every painted team has its painting, its numbers and its pictures', () => {
  for (const t of GT3_NEWCOMERS) {
    const liveries = GT3_CARS.find(c => 'gt3/' + c.id === t.modelId)!.liveries, own = liveries.filter(l => l.name === t.name && !l.oneOff);
    assert.deepEqual(own.map(l => l.race), t.numbers);
    const specials = [1, 2].flatMap(n => specialFor(t.id, t.modelId, n) ?? []);
    for (const id of specials) assert.ok(liveries.some(l => l.id === id && l.oneOff) && art.specials.includes(id));
    for (const id of [...own.map(l => l.id), ...specials]) for (const view of ['front', 'side']) assert.ok(existsSync('public/career/cars/gt3/' + id + '-' + view + '.webp'), id);
  }
});
