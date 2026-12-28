import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DriveTarget, Race, RaceContext } from 'race-manager-3d-engine';
import { trialContext, type Trial } from '../src/race/trial.ts';
import { c1Rules } from '../src/rules/c1/rules.ts';
import { strategyRules } from '../src/rules/c1/management.ts';

const rulesFor = (format: Trial['format']) =>
  trialContext({} as RaceContext, { track: 'hockenheim', model: 'lexus', format }).rules;

test('C1 heats leave room once alongside after lap one and preserve the braking target', () => {
  for (const format of ['works', 'customer'] as const) {
    const rules = rulesFor(format);
    const cars = [1, -1].map((d, idx) => ({
      idx, path: 'main', state: 'drive', lap: 1, progress: 500 + idx, d, off: 0, v: 40,
      ext: { base: 1 }, entry: { classId: 'c1' },
    }));
    const race = { cars, rules, pathOf: () => ({ halfAt: () => 6 }) } as unknown as Race;
    const target = { d: 0, v: 30, follow: true } as DriveTarget;
    rules.drive!(race, race.cars[0], target);
    assert.equal(target.d, 0);
    for (const car of cars) car.lap++;
    rules.drive!(race, race.cars[0], target);
    assert.equal(target.d - cars[1].d, 3.1);
    assert.equal(target.v, 30);
    assert.equal(target.follow, false);
    assert.ok(rules.knobs.spinChance > 0 && rules.knobs.spinChance < c1Rules.knobs.spinChance);
  }
  for (const format of ['feature', 'pit'] as const) assert.equal(rulesFor(format).knobs, strategyRules.knobs);
});
