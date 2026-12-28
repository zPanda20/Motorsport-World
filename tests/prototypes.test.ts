import assert from 'node:assert/strict';
import { test } from 'node:test';
import { circuits } from '../src/race/catalogue.ts';
import { parsePrototype, prototypeField, prototypeModels, validatePrototypes, type Prototype } from '../src/race/prototypes.ts';
import { roster } from '../src/world/roster.ts';

const models = Object.keys(prototypeModels) as Prototype[];
const trial = { track: 'le-mans', model: 'audi', format: 'lmp900' } as const;

test('LMP900 accepts only listed road circuits, models and the prototype format', () => {
  assert.equal(models.length, 10);
  for (const track of circuits) for (const model of models) {
    const input = { ...trial, track, model };
    assert.deepEqual(parsePrototype(new URLSearchParams(input)), input);
  }
  for (const change of [{ track: 'monaco' }, { track: 'daytona-oval' }, { track: '__proto__' },
    { model: 'mazda' }, { model: 'constructor' }, { model: '' }, { format: 'works' }, { format: '' }]) {
    assert.throws(() => parsePrototype(new URLSearchParams({ ...trial, ...change })));
  }
});

test('rotating the pole keeps all 20 prototype identities, driver assignments, numbers and paints', () => {
  const c1 = roster(54);
  const baseline = prototypeField(trial);
  const seats = baseline.entries;
  assert.deepEqual([baseline.seed, baseline.laps, baseline.weather], [27, 5, 'dry']);
  assert.equal(seats.length, 20);
  assert.deepEqual(seats.map(e => e.model), [...models, ...models]);
  assert.deepEqual(seats.filter(e => e.model === 'cadillac').map(e => [e.driver.number, e.livery]),
    [[5, 'cadillac-racing-lmp-02-1'], [6, 'cadillac-racing-lmp-02-2']]);
  assert.equal(new Set(seats.map(e => e.driver.id)).size, 20);
  assert.equal(new Set(seats.map(e => e.driver.number)).size, 20);
  assert.equal(new Set(seats.map(e => e.livery)).size, 20);
  for (const field of ['seatId', 'entryId', 'programmeId', 'seasonId', 'competitionId'] as const) {
    assert.ok(seats.every(e => !c1.some(c => c[field] === e[field])));
  }
  for (const seat of seats) {
    assert.equal(seat.classId, 'lmp900');
    assert.ok(c1.some(c => c.driver.id === seat.driver.id));
    const shared = c1.find(c => c.model === seat.model && !c.independent);
    if (shared) assert.equal(seat.organisationId, shared.organisationId);
  }
  for (const model of models) {
    const { entries } = prototypeField({ ...trial, model });
    assert.equal(entries[0].model, model);
    assert.equal(entries[10].model, model);
    for (const e of entries) assert.deepEqual(e, seats.find(s => s.entryId === e.entryId));
  }
});

test('prototype eligibility rejects C1 substitutions, duplicate people or seats and missing entries', () => {
  const baseline = prototypeField(trial);
  const seats = baseline.entries;
  const audi = roster(54).find(e => e.model === 'audi')!;
  for (const invalid of [audi, seats[1], { classId: 'c1' }, { seatId: seats[1].seatId }, { model: 'bmw' },
    { livery: seats[10].livery }, { organisationId: 'nismo' }, { teamName: 'Other' },
    { driver: { ...seats[0].driver, team: 'nismo' } }, { driver: { ...seats[0].driver, id: seats[1].driver.id } },
    { driver: { ...seats[0].driver, number: seats[1].driver.number } }]) {
    const field = structuredClone(baseline);
    Object.assign(field.entries[0], invalid);
    assert.throws(() => validatePrototypes(field), /Ineligible/);
  }
  assert.throws(() => validatePrototypes({ ...baseline, entries: seats.slice(1) }), /Incomplete/);
  validatePrototypes({ ...baseline, entries: [...seats].reverse() });
});
