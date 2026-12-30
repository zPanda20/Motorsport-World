import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRace, createRaceContext, initPhysics, raceChecksum, step, Track } from 'stock-engine';
import drivers from '../content/generated/voltx/data/drivers.json' with { type: 'json' };
import makes from '../content/generated/voltx/data/makes.json' with { type: 'json' };
import season from '../content/generated/voltx/data/season.json' with { type: 'json' };
import { field } from '../content/generated/voltx/data/drivers.ts';
import { street } from '../content/generated/voltx/rules/street/index.ts';
import { PARC } from '../content/generated/voltx/tracks/parc.ts';
import { VOLTX_DATA } from '../src/series/voltx/data.ts';
import { CLASS, DRIVERS, SERIES, TEAMS } from '../src/series/voltx/field.ts';
import { voltxModule } from '../src/series/voltx/module.ts';
import { trackKeys, voltxRunner } from '../src/series/voltx/runner.ts';
import type { Ctx, RaceSetup, World, WorldData } from '../src/universe/types.ts';

const data = { ...VOLTX_DATA, eras: [] } as WorldData;

/** A world with nothing in it but what the module touches. */
function emptyWorld(): { world: World; ctx: Ctx } {
  const world = {
    date: { year: 2013, week: 1 }, people: {}, orgs: {}, contracts: {}, entries: {},
    series: { [SERIES]: { id: SERIES, opens: 2013, cycleId: 'voltx-car-swap', health: 60, entryIds: [] } },
    history: { seasons: [], transfers: [], crowns: [], races: {}, results: {} },
  } as unknown as World;
  let n = 0;
  const ctx = { data, id: (prefix: string) => `${prefix}-${++n}`, rng: () => ({ int: (k: number) => n % k, next: () => 0.5 }), news() {}, ask() {} } as unknown as Ctx;
  return { world, ctx };
}

/** The race the world would make of that field. */
function setupOf(world: World, trackId: string, laps: number, seed: number): RaceSetup {
  const setup: RaceSetup = {
    id: `2013-voltx-r1/race`, eventId: '2013-voltx-r1', session: 'race', seriesId: SERIES, cycleId: 'voltx-car-swap', trackId, year: 2013,
    seed, laps, weather: 'dry', rules: { standing: [] },
    entries: Object.values(world.entries).map(entry => {
      const contract = Object.values(world.contracts).find(c => c.entryId === entry.id)!;
      const person = world.people[contract.personId]!;
      const org = world.orgs[entry.orgId]!;
      return {
        entryId: entry.id, orgId: org.id, classId: CLASS, car: entry.car, number: entry.number, makeId: entry.makeId, modelId: entry.modelId,
        driverIds: [person.id], ratings: [person.ratings], pace: 1, reliability: 1,
        team: { name: org.name, short: org.short, colours: org.colours, externalId: org.externalIds?.voltx }, drivers: [{ name: person.name, code: person.code }],
      };
    }),
  };
  voltxModule.setup!(world, setup, {} as Ctx);
  return setup;
}

test('the world\'s copy of the VoltX field is VoltX\'s own', () => {
  assert.deepEqual(DRIVERS.map(([id, name, code, country, age, , [pace, starts, racecraft, consistency, aggression]]) => ({ id, name, code, country, age, ratings: { pace, racecraft, aggression, consistency, starts } })), drivers.drivers);
  assert.deepEqual(TEAMS.flatMap(team => team.cars.map(([number, driver]) => ({ team: team.id, number: Number(number), driver }))), drivers.seats);
  assert.deepEqual(TEAMS.map(({ id, make, chassis, colours }) => ({ id, name: make, chassis, colors: colours })), makes.makes.map(({ id, name, chassis, colors }) => ({ id, name, chassis, colors })));
  const [table] = VOLTX_DATA.points;
  assert.deepEqual([table!.race, table!.pole, table!.fastestLap], [season.points, season.pole, season.fastestLap]);
});

test('every VoltX circuit is in the world, and every one of the world\'s can be raced', () => {
  const keys = VOLTX_DATA.tracks.map(track => track.source!.key);
  assert.equal(keys.length, 15);
  assert.deepEqual([...keys].sort(), [...trackKeys].sort());
  const [series] = VOLTX_DATA.series;
  for (const id of [...series!.pool, ...series!.jewels!.map(jewel => jewel.trackId)]) assert.ok(VOLTX_DATA.tracks.some(track => track.id === id), id);
  assert.deepEqual(series!.opens, { from: 2012, to: 2014 });
});

test('the series opens with VoltX\'s field, and a team the world already has stays one team', () => {
  const { world, ctx } = emptyWorld();
  world.orgs.audi = { id: 'audi', name: 'Audi Sport', short: 'AUD', region: 'europe', country: 'GER', colours: ['#fff', '#000'], kind: 'factory', makeId: 'audi', owner: 'ai', money: 1, reputation: 90, founded: 1999 };
  assert.equal(voltxModule.seriesOpens!(world, SERIES, ctx), true);
  assert.equal(voltxModule.seriesOpens!(world, 'other', ctx), undefined);
  assert.equal(Object.keys(world.orgs).length, 12);
  assert.equal(world.orgs.audi!.externalIds!.voltx, 'eisenwald');
  assert.equal(world.series[SERIES]!.entryIds.length, 24);
  assert.equal(Object.keys(world.people).length, 34);
  const seated = new Set(Object.values(world.contracts).map(contract => contract.personId));
  assert.equal(seated.size, 24);
  assert.equal(new Set(Object.values(world.people).map(person => person.externalIds!.voltx)).size, 34);
});

test('VoltX\'s reference race comes out as its handover says', async () => {
  await initPhysics();
  const race = createRace(createRaceContext(new Track(PARC['hong-kong'].def), street), { seed: 1001, laps: 5, entries: field() }, { frames: 'none' });
  while (!race.finished) step(race);
  // Changes with the engine: then compare with VoltX on the same engine, and say so in docs/voltx.md.
  assert.equal(raceChecksum(race), '8c888b4e24fdf1bc');
});

test('a weekend without a picture gives the world a whole result, the same every time and again with its orders', async () => {
  const { world, ctx } = emptyWorld();
  voltxModule.seriesOpens!(world, SERIES, ctx);
  const setup = setupOf(world, 'voltx-hong-kong', 4, 77);
  assert.deepEqual(setup.rules.voltx, { series: { carSwap: true }, conditions: { yellows: true, safetyCar: true, wear: true } });
  assert.ok(voltxRunner.canRun(setup, data));
  assert.ok(!voltxRunner.canRun({ ...setup, trackId: 'monza' }, data));

  const first = await voltxRunner.run(setup, [], data);
  assert.equal(first.rows.length, 24);
  assert.deepEqual(first.rows.map(row => row.position), Array.from({ length: 24 }, (_, i) => i + 1));
  assert.equal(new Set(first.rows.map(row => row.entryId)).size, 24);
  assert.deepEqual(first.rows.map(row => row.grid).sort((a, b) => a! - b!), Array.from({ length: 24 }, (_, i) => i + 1));
  assert.equal(first.rows.find(row => row.entryId === first.pole)!.grid, 1);
  assert.ok(first.rows[0]!.status === 'finished' && first.rows[0]!.laps === 4 && first.rows[0]!.timeMs! > 0);
  assert.ok(first.fastestLap && first.rows.some(row => row.entryId === first.fastestLap!.entryId && row.bestLapMs === first.fastestLap!.ms));
  assert.deepEqual(first.engine, { runner: 'voltx', rules: 27, engine: '0.7.0' });
  assert.deepEqual(first.orders, []);

  const again = await voltxRunner.run(structuredClone(setup), [], data);
  assert.equal(again.checksum, first.checksum);
  assert.deepEqual(again.rows, first.rows);

  // A plan and a live call change the race, come back as its orders, and give the same race when handed in again.
  const mine = setup.entries[0]!.entryId;
  const orders = [{ tick: 0, entryId: mine, kind: 'plan', value: { plan: 'early', aggression: 'hard' } }, { tick: 900, entryId: mine, kind: 'energy', value: 'save' }];
  const played = await voltxRunner.run(setup, orders, data);
  assert.notEqual(played.checksum, first.checksum);
  assert.deepEqual(played.orders, orders);
  assert.equal((await voltxRunner.run(setup, played.orders, data)).checksum, played.checksum);
});
