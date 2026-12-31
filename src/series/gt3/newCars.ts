// GT3 teams and the makes' new cars: a team follows its make to the new car by itself (seasonEnd.ts), and now and then
// one whose make has nothing new buys another make's. Which car arrives when: src/universe/data/gt3Cars.ts.
import type { Entry, Id, WorldModule } from '../../universe/types.ts';
import { badgeFor, drawGt3Cars, NEW_GT3 } from '../../universe/data/gt3Cars.ts';
import { makesIn, modelFor, planOf, seasonOf } from '../../universe/build.ts';
import { entriesIn, isPlayers, setSupport, supportFor } from '../../universe/core.ts';

export const SWITCH = {
  /** The chance each winter that a team with an old car buys a make that has a new one. */
  chance: 0.05,
  /** A make keeps at least this many teams over all of GT3. */
  keep: 2,
  /** What a new make costs in pace at first, as the crew learns the car. */
  learning: 0.997,
};

export const newCarsModule: WorldModule = {
  id: 'gt3-cars',
  // New careers have their plan already (create.ts). This is a career from before these cars. Those that should have arrived already come a few a year from the next season on.
  init(world) {
    const { evo } = planOf(world), next = world.date.year + 1;
    const late = Object.entries(drawGt3Cars(world.seed)).filter(([id]) => evo[id] === undefined).sort((a, b) => a[1] - b[1]);
    const order = [...new Set(late.map(([, year]) => year))];
    for (const [id, year] of late) evo[id] = Math.max(year, next + order.indexOf(year)) - 1;
  },
  winter(world, summary, ctx) {
    const { data } = ctx, next = seasonOf(world);
    const isNew = (makeId: Id) => NEW_GT3.has(modelFor(world, data, makeId, 'gt3', next, true)?.id ?? '');
    const fresh = makesIn(data, 'gt3', world, next).filter(isNew);
    if (!fresh.length) return;
    const all = Object.values(world.entries).filter(e => e.classId === 'gt3');
    const teamsOf = (makeId: Id) => new Set(all.filter(e => e.makeId === makeId).map(e => e.orgId)).size;
    const move = (cars: Entry[], to: Id) => {
      const org = world.orgs[cars[0].orgId], makeId = badgeFor('gt3', to, org.region), model = modelFor(world, data, makeId, 'gt3', next, true)!;
      const first = !all.some(e => e.modelId === model.id);
      for (const e of cars) {
        e.makeId = makeId; e.modelId = model.id; e.since = next;
        e.development = Math.round(e.development * SWITCH.learning * 1e5) / 1e5;
        setSupport(world, ctx, e, supportFor(org, makeId));
      }
      ctx.news({ type: first ? 'evo' : 'gt3/new-make', weight: first ? 2 : 1, refs: { makeId, seriesId: cars[0].seriesId, orgId: org.id }, values: { model: model.name, year: next } });
    };
    for (const def of data.series) {
      if (def.family !== 'gt3' || !world.series[def.id]?.cycleId) continue;
      const rng = ctx.rng('gt3-cars', def.id, summary.year);
      const teams = [...new Set(entriesIn(world, def.id, 'gt3').map(e => e.orgId))].filter(id => !isPlayers(world, id));
      const carsOf = (orgId: Id) => entriesIn(world, def.id, 'gt3').filter(e => e.orgId === orgId);
      const free = (orgId: Id) => { const { makeId } = carsOf(orgId)[0]; return !isNew(makeId) && world.orgs[orgId].makeId !== makeId && teamsOf(makeId) > SWITCH.keep; };
      // A make that is new to GT3 finds a first team in every championship.
      for (const makeId of fresh) {
        const model = modelFor(world, data, makeId, 'gt3', next, true)!;
        if (model.evoOf || planOf(world).evo[model.id] + 1 !== next) continue;
        const open = teams.filter(free);
        if (open.length) move(carsOf(rng.pick(open)), makeId);
      }
      for (const orgId of teams) if (rng.next() < SWITCH.chance && free(orgId)) move(carsOf(orgId), rng.pick(fresh));
    }
  },
};
