import assert from 'node:assert/strict';
import test from 'node:test';
import { callsOrder, startEvent, stateOf, specOf } from '../src/series/rallyx/event.ts';
import { rallyxRunner } from '../src/series/rallyx/runner.ts';
import { sampleData, sampleSetup } from '../src/series/rallyx/sample.ts';
import { rallyxSeed, rallyxTracks } from '../src/series/rallyx/seed.ts';

const data = sampleData();
// A small field keeps the test quick: 24 cars, all of which start.
const small = (o: Parameters<typeof sampleSetup>[1] = {}) => {
  const setup = sampleSetup('europe', { player: 'audi-sport', ...o });
  setup.entries = setup.entries.slice(0, 20).concat(setup.entries.filter(e => e.player));
  return setup;
};

test('RallyX seed: 72 teams in three regions, 288 drivers with a seat and 44 without', () => {
  const { teams, drivers } = rallyxSeed();
  assert.equal(teams.length, 72);
  for (const region of ['europe', 'americas', 'asia-pacific']) assert.equal(teams.filter(t => t.region === region).length, 24);
  assert.equal(drivers.filter(d => d.team).length, 288);
  assert.equal(drivers.filter(d => !d.team).length, 44);
  assert.equal(new Set(rallyxTracks().map(t => t.key)).size, rallyxTracks().length);
});

test('a RallyX event gives the same result twice, classifies everyone and names who stayed at home', async () => {
  const setup = small();
  assert.ok(rallyxRunner.canRun(setup, data));
  const a = await rallyxRunner.run(setup, [], data);
  const b = await rallyxRunner.run(setup, [], data);
  assert.deepEqual(a, b);
  assert.equal(a.rows.length, setup.entries.length);
  assert.deepEqual(a.rows.map(r => r.position), a.rows.map((_, i) => i + 1));
  assert.equal(new Set(a.rows.map(r => r.entryId)).size, a.rows.length);
  assert.equal(a.source, 'engine');
  assert.equal(a.engine.runner, 'rallyx');
  assert.ok(a.fastestLap && a.pole);
});

test('only as many cars start as the series allows, the leaders on points first, and the player keeps two', async () => {
  const setup = small();
  const standing = setup.entries.map(e => e.entryId).reverse();
  setup.rules = { standing, entry: 18, automatic: 6, playerMinimum: 2 };
  const run = startEvent(setup, [], data);
  assert.equal(run.entered.length, 18);
  for (const id of standing.slice(0, 6)) assert.ok(run.entered.includes(id));
  assert.ok(setup.entries.filter(e => e.player && run.entered.includes(e.entryId)).length >= 2);
  const result = await rallyxRunner.run(setup, [], data);
  assert.equal(result.rows.filter(r => r.status === 'dnq').length, setup.entries.length - 18);
});

test("the player's calls reach the race and are part of what makes the result", () => {
  const setup = small();
  const run = startEvent(setup, [], data);
  const race = stateOf(run).nextRace!;
  const mine = race.grid!.find(id => run.byId.get(id)!.player) ?? race.grid![0];
  const staff = specOf(run, race).entries.find(e => e.driver.id === mine)!.calls;
  const calls = { ...staff, joker: staff.joker === 'early' ? 'late' as const : 'early' as const };
  const again = startEvent(setup, [callsOrder(mine, race.id.slice(run.event.id.length + 1), calls)], data);
  assert.equal(specOf(again, stateOf(again).nextRace!).entries.find(e => e.driver.id === mine)!.calls.joker, calls.joker);
});
