import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createRace } from 'race-manager-3d-engine';
import { LMP1 } from '../content/generated/livery-garage-endurance/src/lmp1.ts';
import { GTE } from '../content/generated/livery-garage-endurance/src/gte.ts';
import { prepareContext } from '../src/race/context.ts';
import { enduranceField, enduranceLayout, firstModel, gteCars, lmp1Cars, parseEndurance } from '../src/race/lmp1.ts';
import { startSession } from '../src/race/session.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { enduranceLineRules, enduranceRules, isEnduranceRules, targets } from '../src/rules/lmp1.ts';
import { mixedRules } from '../src/rules/mixed.ts';

const stages = ['early', 'late'] as const;

test('every LMP1 and GTE car is in the Garage with its three paints', () => {
  for (const stage of stages) for (const [list, cars] of [[LMP1, lmp1Cars[stage]], [GTE, gteCars[stage]]] as const) {
    for (const [id, car] of Object.entries(cars)) {
      const garage = list.find(c => c.id === id);
      assert.ok(garage, id);
      assert.equal(garage.name, car.name);
      assert.deepEqual(garage.liveries.map(l => l.id), [1, 2, 3].map(n => car.paint + '-' + n));
      assert.ok(garage.liveries.every(l => l.name === car.team));
    }
  }
  assert.equal(Object.keys(lmp1Cars.early).length + Object.keys(lmp1Cars.late).length, LMP1.length);
  assert.equal(Object.keys(gteCars.early).length + Object.keys(gteCars.late).length, GTE.length);
});

test('a full grid is 21 prototypes ahead of 19 GTE cars, with no number twice', () => {
  for (const stage of stages) for (const size of [20, 40] as const) {
    const field = enduranceField({ format: 'lmp1', stage, track: 'spa', ...firstModel[stage], size, laps: 5 });
    const prototypes = size === 40 ? 21 : 10;
    assert.equal(field.entries.length, size);
    assert.ok(field.entries.every((e, i) => e.classId === (i < prototypes ? 'lmp1' : 'gte')));
    assert.equal(new Set(field.entries.map(e => e.driver.number)).size, size);
    assert.equal(new Set(field.entries.map(e => e.driver.id)).size, size);
    assert.equal(field.entries[0].model, firstModel[stage].model);
    assert.equal(field.entries.filter(e => !e.livery).length, size === 40 ? 1 : 0);
  }
});

test('the address of a race is checked', () => {
  const trial = parseEndurance(new URLSearchParams('lmp1=race&format=lmp1&track=fuji&stage=late&laps=10'));
  assert.deepEqual(trial, { format: 'lmp1', stage: 'late', track: 'fuji', seed: 27, model: 'audi-r18-evo', gt: 'ferrari-488', size: 40, laps: 10 });
  for (const bad of ['format=lmp1&track=nowhere', 'format=lmp1&track=fuji&stage=2014', 'format=lmp1&track=fuji&model=audi-r18-evo',
    'format=lmp1&track=fuji&laps=0', 'format=mixed&track=fuji'])
    assert.throws(() => parseEndurance(new URLSearchParams(bad)));
});

test('LMP1 and GTE lap alone inside the target times at Fuji, and a short race is the same twice', async () => {
  const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/fuji.json', 'utf8'));
  const base = await prepareContext(enduranceLineRules, enduranceLayout(def, 20));
  assert.ok(!isEnduranceRules(mixedRules));
  for (const stage of stages) {
    const rules = enduranceRules(stage, 'auto', 'fuji', 20);
    assert.ok(isEnduranceRules(rules));
    const ctx = { ...base, rules };
    const field = enduranceField({ format: 'lmp1', stage, track: 'fuji', ...firstModel[stage], size: 20, laps: 2 });
    for (const index of [0, 10]) {
      const solo = createRace(ctx, { ...field, entries: [field.entries[index]] }, { frames: 'none' });
      try {
        while (!solo.finished) solo.advance([]);
        const [low, high] = targets[stage][index ? 'gte' : 'lmp1'].fuji;
        const lap = solo.cars[0].lapTimes[1];
        assert.ok(lap >= low && lap <= high, `${stage} car ${index}: ${lap}`);
      } finally { solo.dispose(); }
    }
    const run = () => {
      const session = startSession(ctx, false, undefined, field);
      try { return session.advance(270 * 2 * 60).result!; } finally { session.dispose(); }
    };
    const first = run();
    assert.equal(first.classification.length, 20);
    assert.equal(field.entries[first.classification[0].car].classId, 'lmp1');
    assert.equal(run().checksum, first.checksum);
  }
});
