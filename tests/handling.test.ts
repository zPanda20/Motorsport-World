import assert from 'node:assert/strict';
import test from 'node:test';
import { barriersOf, createRace, step, TICK, TICK_RATE } from 'race-manager-3d-engine';
import { runoff } from '../content/generated/parc-ferme/rules/openwheel/runoff.ts';
import { prepareContext } from '../src/race/context.ts';
import { setup } from '../src/race/grid.ts';
import { applyTow } from '../src/rules/c1/slipstream.ts';

const ctx = await prepareContext();

test('a car can spin deep into grass, stop, turn and rejoin without touching a wall', () => {
  const race = createRace(ctx, { ...setup, entries: setup.entries.slice(0, 1) }, { frames: 'none' });
  try {
    const car = race.cars[0];
    while (race.tick < 6.5 * TICK_RATE) step(race);
    // Repeatable shove towards the empty left verge of the pit straight.
    car.vx = car.tx * 30 + car.tz * 8;
    car.vz = car.tz * 30 - car.tx * 8;
    race.startSpin(car, 5);
    let depth = 0, stopped = 0;
    for (let i = 0; i < TICK_RATE * 15; i++) {
      step(race);
      depth = Math.max(depth, car.off);
      if (car.off > 0) assert.equal(race.surface(car), 'grass');
      if (car.state === 'recover' && Math.hypot(car.vx, car.vz) < 0.2) stopped++;
    }
    assert(depth > 8);
    assert(stopped > TICK_RATE / 2);
    assert.equal(car.state, 'drive');
    assert.equal(car.off, 0);
    assert.deepEqual(race.events.filter(e => ['off', 'barrier', 'rejoin'].includes(e.type))
      .map(e => e.type), ['off', 'rejoin']);
  } finally { race.dispose(); }
});

test('a harder shove reaches the scenery barrier only after crossing the grass', () => {
  // A forced incident keeps the barrier check independent of who overtakes whom.
  const race = createRace(ctx, { ...setup, entries: setup.entries.slice(0, 1) }, { frames: 'none' });
  try {
    const car = race.cars[0];
    const walls = barriersOf(ctx.track, runoff.width);
    while (race.tick < 6.5 * TICK_RATE) step(race);
    car.vx = car.tx * 30 + car.tz * 12;
    car.vz = car.tz * 30 - car.tx * 12;
    race.startSpin(car, 5);
    for (let i = 0; i < TICK_RATE * 15; i++) {
      for (const e of step(race).events) {
        if (e.type === 'barrier') {
          const wall = (car.d > 0 ? walls.right : walls.left)[car.i];
          const { length, width } = race.rules.vehicle;
          assert(car.off > 10);
          assert(Math.abs(car.d) <= wall && wall - Math.abs(car.d) <= Math.hypot(length, width) / 2);
        }
      }
    }
    const incident = race.events.filter(e => ['off', 'barrier', 'rejoin'].includes(e.type));
    assert.deepEqual(incident.map(e => e.type), ['off', 'barrier', 'rejoin']);
    assert(incident[2].t - incident[0].t > 9);
    assert.equal(car.state, 'drive');
  } finally { race.dispose(); }
});

test('tow follows the leader across the line, fades on pullout and never boosts a bend or grass', () => {
  const race = createRace(ctx, { ...setup, entries: setup.entries.slice(0, 2) }, { frames: 'none' });
  try {
    const [leader, car] = race.cars;
    const path = ctx.track.paths.main;
    const line = race.line(car);
    car.s = path.length - 10;
    car.i = path.indexAt(car.s);
    car.d = leader.d = 0;
    car.v = leader.v = 75;
    leader.s = 20;
    const base = car.pace.asphalt;
    applyTow(race, TICK);
    const peak = car.ext.tow;
    assert(peak > 0.08 && peak <= 0.12);
    leader.d = 1.5;
    car.ext.tow = 0;
    applyTow(race, TICK);
    assert(Math.abs(car.ext.tow / peak - 0.75) < 1e-10);
    leader.d = 0;
    assert.equal(leader.ext.tow, 0);
    for (let i = 0; i < 10; i++) applyTow(race, TICK);
    assert.equal(car.pace.asphalt, base * (1 + peak));
    leader.d = 4;
    applyTow(race, TICK);
    assert(car.ext.tow > 0 && car.ext.tow < peak);
    for (let i = 0; i < 3 * TICK_RATE; i++) applyTow(race, TICK);
    assert.equal(car.pace.asphalt, base);
    leader.d = 0;
    leader.s = 170;
    applyTow(race, TICK);
    assert.equal(car.ext.tow, 0);
    leader.s = 20;
    leader.off = 1;
    applyTow(race, TICK);
    assert.equal(car.ext.tow, 0);
    leader.off = 0;
    applyTow(race, TICK);
    assert(car.ext.tow > 0);
    car.i = line.k.findIndex(k => Math.abs(k) > 0.02);
    car.s = path.ss[car.i];
    leader.s = car.s + 20;
    applyTow(race, TICK);
    assert.equal(car.pace.asphalt, base);
  } finally { race.dispose(); }
});
