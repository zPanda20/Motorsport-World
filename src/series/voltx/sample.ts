// A VoltX field and a race of it without the rest of the world, for the tests and the browser check.
import type { Ctx, RaceSetup, World, WorldData } from '../../universe/types.ts';
import { makeCtx } from '../../universe/build.ts';
import { DATA } from '../../universe/data/index.ts';
import { VOLTX_DATA } from './data.ts';
import { CLASS, SERIES } from './field.ts';
import { voltxModule } from './module.ts';

/** The foundation's data, with VoltX's own tracks, models, points and series in place of its stand-ins. */
const mine = <T extends { id: string }>(theirs: T[], ours: T[]): T[] => [...theirs.filter(t => !ours.some(o => o.id === t.id)), ...ours];
export const data: WorldData = {
  ...DATA,
  tracks: mine(DATA.tracks.filter(t => t.source?.catalogue !== 'voltx'), VOLTX_DATA.tracks), models: mine(DATA.models, VOLTX_DATA.models),
  points: mine(DATA.points, VOLTX_DATA.points), series: mine(DATA.series, VOLTX_DATA.series),
};

/** A world with nothing in it but what the module touches, in the winter before VoltX's first season. */
export function emptyWorld(): { world: World; ctx: Ctx } {
  const world = {
    seed: 7, date: { year: 2012, week: 49 }, phase: 'winter', counters: {}, news: [], inbox: [], modules: {},
    people: {}, orgs: {}, contracts: {}, entries: {},
    series: { [SERIES]: { id: SERIES, opens: 2013, cycleId: 'voltx-car-swap', health: 60, entryIds: [] } },
    history: { seasons: [], transfers: [], crowns: [], races: {}, results: {} },
  } as unknown as World;
  return { world, ctx: makeCtx(world, data) };
}

/** The race the world would make of that field. */
export function setupOf(world: World, trackId: string, laps: number, seed: number): RaceSetup {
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
