import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mixedTracks, gtModels, mixedField, parseMixed, validateMixed, type GT } from '../src/race/multiclass.ts';
import { prototypeField, prototypeModels, type Prototype } from '../src/race/prototypes.ts';
import { roster } from '../src/world/roster.ts';

const trial = { format: 'mixed', track: 'daytona', model: 'audi', gt: 'viper', laps: 12, size: 40 } as const;
const prototypes = Object.keys(prototypeModels) as Prototype[];
const gt = Object.keys(gtModels) as GT[];

test('mixed links require an approved road course, one pole per class and an allowed distance and grid', () => {
  const input = { ...trial, size: '40', laps: '12' };
  for (const model of prototypes) for (const make of gt) for (const size of ['20', '40']) for (const laps of ['5', '12']) {
    const params = new URLSearchParams({ ...input, model, gt: make, size, laps });
    assert.deepEqual(parseMixed(params), { ...trial, model, gt: make, size: +size, laps: +laps });
  }
  for (const key of Object.keys(input)) {
    const params = new URLSearchParams(input);
    params.append(key, 'invalid');
    assert.throws(() => parseMixed(params));
    params.delete(key);
    assert.throws(() => parseMixed(params));
  }
  for (const change of [{ track: 'daytona-oval' }, { track: 'monaco-eprix' }, { seed: '0' }, { seed: '027' }, { format: 'works' }, { model: 'viper' },
    { gt: 'bentley' }, { gt: 'constructor' }, { model: '__proto__' }, { laps: '5.0' }, { size: '020' }])
    assert.throws(() => parseMixed(new URLSearchParams({ ...input, ...change } as Record<string, string>)));
});

for (const track of mixedTracks.filter(id => id !== 'daytona')) test(track + ' shares seats with Daytona but has a separate event and reproducible seed', () => {
  const params = new URLSearchParams('format=mixed&gt=viper&model=audi&size=40&laps=12&seed=51');
  params.set('track', track);
  const race = mixedField(parseMixed(params));
  assert.equal(race.seed, 51);
  validateMixed(race, track);
  const daytona = mixedField(trial);
  assert.equal(daytona.seed, 27);
  assert.deepEqual(race.entries.map(e => e.seatId), daytona.entries.map(e => e.seatId));
  assert.throws(() => validateMixed(race, 'daytona'));
  params.append('seed', '83');
  assert.throws(() => parseMixed(params));
});

test('shared teams have separate programmes, people and cars in the same competition', () => {
  const { entries } = mixedField(trial);
  assert.equal(entries.length, 40);
  assert.equal(gt.length, 10);
  for (const key of ['competitionId', 'seasonId'] as const) assert.equal(new Set(entries.map(e => e[key])).size, 1);
  for (const key of ['entryId', 'seatId'] as const) assert.equal(new Set(entries.map(e => e[key])).size, 40);
  assert.equal(new Set(entries.map(e => e.programmeId)).size, 20);
  assert.equal(new Set(entries.map(e => e.driver.number)).size, 40);
  assert.deepEqual(entries.map(e => e.driver.id).sort(), roster(54).slice(0, 40).map(e => e.driver.id).sort());
  const solo = prototypeField({ track: 'daytona', format: 'lmp900', model: 'audi' });
  for (const [i, e] of solo.entries.entries()) {
    assert.equal(entries[i].seatId, e.seatId);
    assert.notEqual(entries[i].entryId, e.entryId);
    assert.equal(entries[i].livery, e.livery);
  }
  for (const id of ['porsche-motorsport', 'nismo', 'phantom-talon']) {
    const team = entries.filter(e => e.organisationId === id);
    assert.deepEqual(team.map(e => e.classId), ['lmp900', 'lmp900', 'gt1', 'gt1']);
    assert.equal(new Set(team.map(e => e.programmeId)).size, 2);
  }
  const cars = entries.slice(20);
  assert.deepEqual(cars.map(e => e.model), [...gt, ...gt]);
  assert.deepEqual(cars.map(e => e.driver.number).sort((a, b) => a - b), Array.from({ length: 20 }, (_, i) => i + 31));
  assert.equal(new Set(cars.map(e => e.livery)).size, 20);
});

test('changing pole or field size never reassigns a driver, number or paint', () => {
  const baseline = new Map(mixedField(trial).entries.map(e => [e.entryId, e]));
  for (const size of [20, 40] as const) for (const [i, model] of prototypes.entries()) {
    const other = gt[9 - i];
    const field = mixedField({ ...trial, size, model, gt: other, laps: 5 });
    const { entries } = field;
    assert.equal(entries.length, size);
    assert.equal(entries[0].model, model);
    assert.equal(entries[size / 2].model, other);
    assert.equal(new Set(entries.map(e => e.programmeId)).size, 20);
    for (const e of entries) assert.deepEqual(e, baseline.get(e.entryId));
  }
});

test('reject malformed entries, duplicate assignments, mixed starting groups and invalid settings', () => {
  const baseline = mixedField(trial);
  const { entries } = baseline;
  for (const change of [entries[21], { classId: 'lmp900' }, { seatId: entries[0].seatId }, { model: 'audi' },
    { livery: entries[30].livery }, { driver: entries[0].driver }, { driver: { ...entries[20].driver, number: 1 } },
    { programmeId: entries[2].programmeId }, { organisationId: 'nismo' }, { seasonId: 'other' }]) {
    const field = structuredClone(baseline);
    Object.assign(field.entries[20], change);
    assert.throws(() => validateMixed(field, trial.track));
  }
  const crossed = [...entries];
  [crossed[19], crossed[20]] = [crossed[20], crossed[19]];
  for (const change of [{ entries: crossed }, { entries: entries.slice(0, 20) }, { entries: entries.slice(1) },
    { laps: 7 }, { seed: 99 }, { weather: 'wet' }]) assert.throws(() => validateMixed({ ...baseline, ...change }, trial.track));
});
