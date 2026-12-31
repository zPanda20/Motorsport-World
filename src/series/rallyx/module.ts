// RallyX's part of the world. It keeps what only RallyX knows about a person (gravel, tarmac and
// jump skill) and hands it to every RallyX race, and it draws RallyX's own field into the world
// when the series opens. Its state is world.modules.rallyx and nowhere else.
import type { Ctx, Id, RaceSetup, World, WorldModule } from '../../universe/types.ts';
import { addEntry, addOrg, addPerson, signDriver } from '../../universe/build.ts';
import { teams } from '../../universe/data/teams.ts';
import type { RallyxRules } from './event.ts';
import { refreshRatings } from '../../universe/people.ts';
import { BUDGET, rallyxSeed, type Surfaces } from './seed.ts';

export type RallyxState = { surfaces: Record<string, Surfaces>; opened?: number; freeAgents?: boolean };
export const isRallyx = (seriesId: string) => seriesId.startsWith('rallyx-');
export const stateOf = (world: World): RallyxState => (world.modules.rallyx ??= { surfaces: {} }) as RallyxState;

export const rallyxModule: WorldModule = {
  id: 'rallyx',
  init(world) { stateOf(world); },
  seriesOpens(world, seriesId, ctx) {
    if (!isRallyx(seriesId)) return;
    // The World Championship has no field of its own: who qualified in the regions races it.
    if (seriesId !== 'rallyx-world') openRegion(world, seriesId, ctx);
    return true;
  },
  setup(world: World, setup: RaceSetup) {
    if (!isRallyx(setup.seriesId)) return;
    const known = stateOf(world).surfaces;
    const surfaces: Record<string, Surfaces> = {};
    for (const e of setup.entries) for (const id of e.driverIds) if (known[id]) surfaces[id] = known[id];
    const rules = setup.rules as RallyxRules;
    rules.surfaces = surfaces;
    // The World Championship's field is exactly who qualified: everyone starts.
    if (setup.seriesId === 'rallyx-world') rules.entry = setup.entries.length;
  },
};

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '');

/** The world's car for one of RallyX's: the same model, else one of the same make, else any rallycross car.
 *  Only what the world's screens show: RallyX itself puts each of its teams in its own car. */
function modelOf(ctx: Ctx, car: { id: string; make: string }) {
  const all = ctx.data.models.filter(m => m.classId === 'rallyx' && !m.evoOf);
  return all.find(m => m.asset?.key === car.id) ?? all.find(m => m.makeId === plain(car.make) || m.makeId === car.make.toLowerCase().replace(/[^a-z0-9]+/g, '-')) ?? all[0];
}

/** RallyX's own 24 teams of a region, their four cars each and their drivers, as RallyX has them. */
function openRegion(world: World, seriesId: Id, ctx: Ctx) {
  const state = stateOf(world), seed = rallyxSeed();
  const region = seriesId.slice('rallyx-'.length);
  const carCost = ctx.data.series.find(s => s.id === seriesId)?.money.carCost ?? 0;
  const known = new Map(Object.values(world.people).filter(p => p.externalIds?.rallyx).map(p => [p.externalIds!.rallyx, p]));
  const person = (d: (typeof seed.drivers)[number]) => {
    const before = known.get(d.rallyx);
    if (before) return before;
    // Born so that their age in RallyX is their age in the year it opens.
    const p = addPerson(world, ctx, { age: d.age, region: d.region, country: d.country, name: d.name, code: d.code, ratings: d.ratings, externalIds: { rallyx: d.rallyx } });
    p.country = d.country;
    refreshRatings(p, world.date.year);   // pace as in RallyX; the other ratings are the world's own from here on
    p.number = d.number;
    state.surfaces[p.id] = d.surfaces;
    return p;
  };
  // One of Luke's teams that isn't racing yet keeps its own id, home, colours and name for quality.
  const identity = (name: string) => {
    const t = teams.find(x => plain(x.name) === plain(name) && !world.orgs[x.id]);
    return t && { id: t.id, short: t.short, region: t.region, country: t.country, colours: t.colours, reputation: t.rep, ...(t.makeId ? { makeId: t.makeId } : {}) };
  };
  // One that closed earlier comes back as itself, without its old debts.
  const back = (name: string) => {
    const org = world.orgs[teams.find(x => plain(x.name) === plain(name))?.id ?? ''];
    if (!org?.folded || org.owner !== 'ai') return undefined;
    delete org.folded; org.money = Math.max(0, org.money);
    return org;
  };
  for (const team of seed.teams.filter(t => t.region === region)) {
    const drivers = seed.drivers.filter(d => d.team === team.rallyx).sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0));
    // A team the world already has under this name races here too, as the same team.
    const org = back(team.name) ?? Object.values(world.orgs).find(o => !o.folded && (o.externalIds?.rallyx === team.rallyx || plain(o.name) === plain(team.name)))
      ?? addOrg(world, ctx, { name: team.name, short: team.short, region: team.region, country: drivers[0]?.country ?? '', colours: team.colours, ...identity(team.name) });
    org.externalIds = { ...org.externalIds, rallyx: team.rallyx };
    const model = modelOf(ctx, team.car);
    org.money += Math.round(drivers.length * carCost * BUDGET[team.budget]);
    for (const d of drivers) {
      const entry = addEntry(world, ctx, { orgId: org.id, seriesId, classId: 'rallyx', makeId: model.makeId, number: d.number });
      signDriver(world, ctx, { personId: person(d).id, entryId: entry.id, seat: 1, years: 1 + ctx.rng('rallyx-deal', d.rallyx).int(3), kind: 'signed' });
    }
  }
  // The drivers without a team wait in the shared market.
  for (const d of seed.drivers.filter(d => !d.team && d.region === region)) person(d);
  state.opened ??= world.date.year;
}
