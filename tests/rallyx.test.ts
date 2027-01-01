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

test('RallyX draws its own field into the world when it opens', async () => {
  const { rallyxModule } = await import('../src/series/rallyx/module.ts');
  const { makeCtx } = await import('../src/universe/build.ts');
  const { DATA } = await import('../src/universe/data/index.ts');
  const series = Object.fromEntries(DATA.series.filter(s => s.family === 'rallyx').map(s => [s.id, { id: s.id, opens: 2013, cycleId: 'rallyx-1', health: 60, entryIds: [] as string[] }]));
  const world = {
    version: 1, seed: 5, revision: 0, date: { year: 2013, week: 1 }, start: 2000, player: { mode: 'spectator' },
    people: {}, contracts: {}, partners: {}, deals: {}, entries: {}, series, effects: [], calendar: [], standings: [], races: {},
    orgs: { 'phantom-talon': { id: 'phantom-talon', name: 'Phantom Talon', short: 'PHT', region: 'europe', country: 'GBR', colours: ['#5b2a86', '#111111'], kind: 'team', owner: 'ai', money: 0, reputation: 80, founded: 2000 } },
    history: { seasons: [], transfers: [], crowns: [], races: {}, results: {} }, news: [], inbox: [], phase: 'season', modules: {}, counters: {},
  } as unknown as import('../src/universe/types.ts').World;
  const ctx = makeCtx(world, DATA);
  rallyxModule.init!(world, ctx);
  for (const id of Object.keys(series)) assert.equal(rallyxModule.seriesOpens!(world, id, ctx), true);
  assert.equal(rallyxModule.seriesOpens!(world, 'gp1', ctx), undefined);
  for (const region of ['europe', 'americas', 'asia-pacific']) {
    const ids = world.series['rallyx-' + region].entryIds;
    assert.equal(ids.length, 96);
    assert.equal(new Set(ids.map(id => world.entries[id].orgId)).size, 24);
    assert.equal(new Set(ids.map(id => world.entries[id].number)).size, 96);
  }
  assert.equal(world.series['rallyx-world'].entryIds.length, 0);
  const people = Object.values(world.people);
  assert.equal(people.length, 332);
  assert.equal(Object.values(world.contracts).length, 288);
  // A team the world already had is the same team here, and a driver is as old as RallyX says.
  assert.equal(world.orgs['phantom-talon'].externalIds?.rallyx, 'phantom-circuit-racing');
  assert.equal(Object.keys(world.orgs).length, 72);
  const thiago = people.find(p => p.name === 'Thiago Vasconcelos')!;
  assert.equal(thiago.born, 2013 - 28);
  assert.equal(thiago.country, 'BRA');
  assert.ok(Math.abs(thiago.ratings.pace - 88) <= 4, 'pace ' + thiago.ratings.pace);
  assert.equal(Object.keys((world.modules.rallyx as { surfaces: object }).surfaces).length, 332);
});

test("the world has every RallyX track, in its own region and under RallyX's name", async () => {
  const { DATA } = await import('../src/universe/data/index.ts');
  for (const t of rallyxTracks()) {
    const ours = DATA.tracks.find(x => x.id === 'rallyx-' + t.key);
    assert.deepEqual([ours?.name, ours?.region], [t.name, t.region], t.key);
    // A season draws its rounds from the region's pool, and One race offers every track.
    for (const id of ['rallyx-' + t.region, 'rallyx-world']) assert.ok(DATA.series.find(s => s.id === id)!.pool.includes('rallyx-' + t.key), t.key + ' in ' + id);
  }
  assert.equal(DATA.tracks.filter(x => x.source?.catalogue === 'rallyx').length, rallyxTracks().length);
});

test('a career that starts after RallyX and VoltX opened has their own teams, and a team RallyX never had keeps its name', async () => {
  const { newWorld, openRace } = await import('../src/universe/api.ts');
  const world = newWorld({ seed: 7, name: 'Late', mode: 'spectator', start: 2015 });
  for (const [id, cars, teams, key] of [['rallyx-europe', 96, 24, 'rallyx'], ['rallyx-americas', 96, 24, 'rallyx'], ['rallyx-asia-pacific', 96, 24, 'rallyx'], ['voltx', 24, 12, 'voltx']] as const) {
    const orgs = new Set(world.series[id].entryIds.map(e => world.entries[e].orgId));
    assert.equal(world.series[id].entryIds.length, cars, id);
    assert.equal([...orgs].filter(o => world.orgs[o].externalIds?.[key]).length, teams, id);
  }
  const event = world.calendar.find(e => e.seriesId === 'rallyx-europe')!;
  event.status = 'open';
  const { setup } = openRace(world, event.id, 'watch');
  const stranger = setup.entries[0].orgId;
  for (const e of setup.entries) if (e.orgId === stranger) { e.team = { name: 'New Team', short: 'NEW', colours: ['#112233', '#ddeeff'] }; e.modelId = 'rallyx/nissan-z'; }
  const run = startEvent(setup, [], data);
  assert.deepEqual(run.drivers[0].ownTeam, { id: 'mw-' + stranger, name: 'New Team', short: 'NEW', colours: ['#112233', '#ddeeff'], car: 'nissan-z' });
  assert.ok(run.drivers.slice(8).every(d => !d.ownTeam), 'teams RallyX knows stay its own');
});
