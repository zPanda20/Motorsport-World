import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classify, prepareSmoke, runSmoke } from '../src/race/smoke.ts';
import { dimensions } from '../src/rules/c1/dimensions.ts';

const context = await prepareSmoke();

test('fresh Mazda C1 line fits the Hockenheim grid and slows for Nordkurve', () => {
  const { rules, track, lines } = context;
  assert.equal(track.def.id, 'hockenheim');
  assert.equal(track.gridSlots().length, 24);
  for (const key of ['length', 'width', 'wheelbase'] as const) {
    assert.equal(rules.vehicle[key], dimensions[key]);
  }
  const line = lines.main;
  assert.equal(line.path, track.paths.main);
  const start = line.path.indexAt(0);
  const turn = line.path.indexAt(232); // Nordkurve in the source turn list.
  assert.ok(line.vCap[start] > line.vCap[turn]);
  for (const i of [start, turn]) {
    assert.ok(Math.abs(line.d[i]) + dimensions.width / 2 < line.path.halves[i]);
  }
});

test('two independent seed 27 starts finish the same dry lap with both entries', () => {
  const first = runSmoke(context);
  assert.deepEqual(runSmoke(context), first);
  assert.equal(first.seed, 27);
  assert.equal(first.weather, 'dry');
  assert.deepEqual(first.commands, []);
  assert.equal(first.ticks, 6662);
  assert.equal(first.checksum, '656ef5da21ba05cb');
  const rows = first.classification;
  assert.deepEqual(rows.map(r => r.entryId).sort(), ['m0-mazda-27', 'm0-mazda-28']);
  assert.equal(new Set(rows.map(r => r.driverId)).size, 2);
  assert.ok(rows.every(r => r.status === 'finished' && r.lapTimes.length === 1));
  assert.throws(() => classify(rows.slice(1)), /Missing/);
  assert.throws(() => classify([rows[0], rows[0]]), /duplicate/);
  assert.throws(() => classify([{ ...rows[0], status: 'dnf' }, rows[1]]), /unfinished/);
  assert.throws(() => classify([{ ...rows[0], totalTime: Infinity }, rows[1]]), /Invalid/);
});

test('abort a stalled race or a transient non-finite tick before accepting results', () => {
  assert.throws(() => runSmoke(context, 2), /exceeded 2 ticks/);
  const rules = { ...context.rules };
  rules.afterTick = race => { race.cars[0].yaw = NaN; };
  assert.throws(() => runSmoke({ ...context, rules }), /Non-finite state.*tick 1/);
});
