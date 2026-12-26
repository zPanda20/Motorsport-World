import test from 'node:test';
import assert from 'node:assert/strict';
import { createRace, step, TICK, type RulesPlugin } from 'race-manager-3d-engine';
import { prepareContext } from '../src/race/context.ts';
import { setup } from '../src/race/grid.ts';
import { c1Rules } from '../src/rules/c1/rules.ts';
import type { Draft } from '../src/rules/c1/slipstream.ts';
import { newPit, pitRules, scheduledStop, type Pit, type PitState } from '../src/rules/c1/pits.ts';

type Fixture = Draft & { wear: number; stop: number; pit: Pit };

// Isolate the pit lane costs from the changing pace of a worn tyre.
const rules: RulesPlugin<Fixture, PitState> = {
  ...c1Rules, ...pitRules,
  setupCar(ctx) {
    const car = c1Rules.setupCar(ctx);
    return { ...car, ext: { ...car.ext, stop: 1, wear: 0.5, pit: newPit() } };
  },
  beforeTick(race, dt) {
    c1Rules.beforeTick!(race, dt);
    pitRules.beforeTick(race, dt);
  },
  drive(race, car, target) {
    c1Rules.drive!(race, car, target);
    pitRules.drive(race, car, target);
  },
};

const ctx = await prepareContext(rules);

// Seed 1 arrives out of grid order and has two cars waiting simultaneously.
// Seed 27 places the unrelated car in fast-lane traffic during release.
for (const seed of [1, 27]) test('shared Mazda box and separate Peugeot release, seed ' + seed, () => {
  const entries = [0, 5, 10, 1].map(i => setup.entries[i]);
  const race = createRace<Fixture, PitState>(ctx, { ...setup, seed, laps: 2, entries }, { frames: 'none' });
  try {
    const { boxes, from, to } = race.state;
    assert.deepEqual(boxes, [450, 450, 450, 540]);
    let waiting = 0;
    while (race.t < 160 && !race.cars.every(c => c.ext.pit.stops && c.path === 'main')) {
      const { events } = step(race);
      const lane = race.cars.filter(c => c.path === 'pit');
      if (!lane.length) continue;
      assert(!events.some(e => e.type === 'contact'));
      waiting = Math.max(waiting, lane.filter(c => c.ext.pit.phase === 2).length);
      const busy = lane.filter(c => c.ext.pit.phase === 3);
      assert.equal(new Set(busy.map(c => boxes[c.idx])).size, busy.length);
      for (const c of lane) {
        if (c.s >= from && c.s <= to) assert(c.v <= 80 / 3.6 + 0.001);
        if (c.ext.pit.phase === 3) assert(Math.abs(c.s - boxes[c.idx]) < 0.5);
        assert(c.phaseT <= 0, 'jam escape must never be used as a queue');
      }
    }
    const order = (type: string) => race.events.filter(e => e.type === type && e.cars[0] !== 3).map(e => e.cars[0]);
    assert.deepEqual(order('pit-in'), seed === 1 ? [0, 2, 1] : [0, 1, 2]);
    assert.deepEqual(order('pit-stop'), order('pit-in'));
    assert.deepEqual(order('pit-release'), order('pit-in'));
    assert.deepEqual(order('pit-out'), order('pit-in'));
    assert.equal(waiting, seed === 1 ? 2 : 1);
    const [lead, second, third] = order('pit-in').map(i => race.cars[i].ext.pit);
    const rival = race.cars[3].ext.pit;
    assert.equal(lead.queue, 0);
    assert(second.queue > 1 && third.queue > second.queue);
    assert.equal(rival.queue, 0);
    if (seed === 27) assert(rival.hold > 0 && rival.hold < 1);
    else assert.equal(rival.hold, 0);
    assert(Math.abs(rival.lane - lead.lane) < 1);
    for (const car of race.cars) {
      const { pit, wear } = car.ext;
      assert.equal(pit.phase, 0);
      assert.equal(pit.stops, 1);
      assert.equal(wear, 0);
      assert(Math.abs(pit.service - 2.5) < 1e-8);
    }
  } finally { race.dispose(); }
});

test('a 20-team field shares 12 stalls unless the apron can fit more, with no scheduled heat stops', () => {
  const entries = Array.from({ length: 20 }, (_, i) => ({
    ...setup.entries[0], driver: { ...setup.entries[0].driver, team: 'test-team-' + i },
  }));
  const race = createRace<Fixture, PitState>(ctx, { ...setup, entries }, { frames: 'none' });
  try {
    const { boxes } = race.state;
    assert.equal(new Set(boxes).size, 12);
    assert.deepEqual(boxes.slice(12), boxes.slice(0, 8));
    // Hold a second team behind the occupied shared stall. Keep an unrelated
    // through car far enough back to prove the gap check before release.
    const [first, passing, second] = [0, 1, 12].map(i => race.cars[i]);
    for (const c of [first, passing, second]) {
      c.path = 'pit';
      c.ext.pit.arrival = c.idx + 1;
      c.ext.pit.phase = 1;
    }
    first.s = boxes[0];
    first.ext.pit.service = 2.5;
    second.s = first.s - 7;
    passing.s = first.s - 25;
    passing.v = 22;
    pitRules.beforeTick(race, TICK);
    assert.equal(first.ext.pit.hold, TICK);
    assert.equal(second.ext.pit.phase, 2);
    passing.s = first.s + 10;
    pitRules.beforeTick(race, TICK);
    assert.equal(first.ext.pit.stops, 1);
    assert.equal(second.ext.pit.phase, 1);
    // Compare synthetic apron data only. Do not change the imported circuit.
    const track = Object.create(ctx.track);
    track.def = structuredClone(ctx.track.def);
    track.def.data.pitBoxes.count = 20;
    const expanded = () => pitRules.createState({ track, setup: race.setup, rng: race.rng });
    assert.throws(expanded, /Not enough room/);
    track.def.data.pitLimit.to = 780;
    assert.equal(new Set(expanded().boxes).size, 20);
    for (let lap = 1; lap <= setup.laps; lap++) {
      assert(!scheduledStop('heat', lap, lap, setup.laps));
      assert.equal(scheduledStop('race', lap, lap, setup.laps), lap < setup.laps);
    }
  } finally { race.dispose(); }
});
