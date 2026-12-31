// GT3 teams and the makes' new cars: a team follows its make to the new car by itself (seasonEnd.ts), and now and then
// one whose make has nothing new buys another make's. Which car arrives when: src/universe/data/gt3Cars.ts.
import type { Ctx, Entry, Id, SeasonSummary, World, WorldModule } from '../../universe/types.ts';
import { badgeFor, drawGt3Cars, NEW_GT3 } from '../../universe/data/gt3Cars.ts';
import { GT3_JEWELS, GT3_NEWCOMERS, specialFor, type Gt3Newcomer } from '../../universe/data/gt3Teams.ts';
import { addEntry, addOrg, available, cycleOf, makesIn, modelFor, planOf, removeEntry, seasonOf } from '../../universe/build.ts';
import { backing, entriesIn, entriesOfOrg, isPlayers, setSupport, supportFor } from '../../universe/core.ts';

export const SWITCH = {
  /** The chance each winter that a team with an old car buys a make that has a new one. */
  chance: 0.05,
  /** A make keeps at least this many teams over all of GT3. */
  keep: 2,
  /** What a new make costs in pace at first, as the crew learns the car. */
  learning: 0.997,
};

const ID = 'gt3-cars';
/** Teams that have come in with their car already, by the season they did. They come once, and then stand or fall like any other. */
type State = { joined?: Record<Id, number> };
const joinedOf = (world: World) => (world.modules[ID] ??= {} as State, (world.modules[ID] as State).joined ??= {});
const homeOf = (team: Gt3Newcomer): Id => 'gt3-' + team.region;

/** The Garage's painted teams join GT3 at home, in the first season their make's new car is there. */
function bring(world: World, ctx: Ctx, team: Gt3Newcomer, summary?: SeasonSummary) {
  const { data } = ctx, next = seasonOf(world);
  const model = data.models.find(m => m.id === team.modelId)!, here = entriesOfOrg(world, team.id).filter(e => e.classId === 'gt3');
  const seriesId = here[0]?.seriesId ?? homeOf(team), spec = cycleOf(world, data, seriesId)?.classes.find(c => c.classId === 'gt3');
  if (!spec || joinedOf(world)[team.id] || !available(world, model, next)) return;
  const known = world.orgs[team.id] as World['orgs'][Id] | undefined;
  if (known?.folded || (known && isPlayers(world, team.id))) return;
  // Already in GT3 with another car: the car changes, the places stay, and a single car gets its second.
  const need = Math.max(0, 2 - here.length), room = () => spec.cars - entriesIn(world, seriesId, 'gt3').length;
  if (room() < need) {
    // On a full grid the weakest teams the computer runs make way.
    const weakest = [...new Set(entriesIn(world, seriesId, 'gt3').map(e => e.orgId))].filter(id => !isPlayers(world, id) && id !== team.id)
      .sort((a, b) => world.orgs[a].reputation - world.orgs[b].reputation || a.localeCompare(b));
    for (const orgId of weakest) {
      if (room() >= need) break;
      for (const e of entriesIn(world, seriesId, 'gt3').filter(x => x.orgId === orgId)) removeEntry(world, e.id);
      summary?.movements.push({ orgId, classId: 'gt3', from: seriesId, to: '', kind: 'left' });
      ctx.news({ type: 'tiers/left', weight: 1, refs: { orgId, seriesId }, values: { classId: 'gt3' } });
    }
    if (room() < need) return;
  }
  const first = !Object.values(world.entries).some(e => e.modelId === model.id);
  const org = known ?? addOrg(world, ctx, { id: team.id, name: team.name, short: team.short, region: team.region, country: team.country, colours: team.colours, reputation: team.rep });
  const cars = [...here, ...team.numbers.slice(2 - need).map(number => {
    // Their numbers are painted into the team's look, so whoever has one takes another.
    const holder = entriesIn(world, seriesId, 'gt3').find(e => e.number === number);
    if (holder && !isPlayers(world, holder.orgId)) {
      const used = new Set(entriesIn(world, seriesId).map(e => e.number));
      for (let n = 2; ; n++) if (!used.has(String(n)) && !team.numbers.includes(String(n))) { holder.number = String(n); break; }
    }
    return addEntry(world, ctx, { orgId: org.id, seriesId, classId: 'gt3', makeId: team.makeId, number });
  })];
  for (const e of cars) {
    if (e.modelId !== model.id) { e.makeId = team.makeId; e.modelId = model.id; e.since = next; }
    setSupport(world, ctx, e, supportFor(org, team.makeId));
  }
  joinedOf(world)[team.id] = next;
  if (!need) return;
  // Two seasons' money, and sponsors for the rest: with one, half of them were gone again after a year.
  org.money += 2 * need * data.series.find(s => s.id === seriesId)!.money.carCost;
  if (!summary) return; // a new career's core does the rest
  backing(world, ctx, org);
  if (here.length) return;
  summary.movements.push({ orgId: org.id, classId: 'gt3', from: '', to: seriesId, kind: 'entered' });
  if (first && !model.evoOf) ctx.news({ type: 'evo', weight: 2, refs: { makeId: team.makeId, seriesId, orgId: org.id }, values: { model: model.name, year: next } });
  ctx.news({ type: 'gt3/joins', weight: 3, refs: { orgId: org.id, seriesId }, values: { model: model.name } });
}

export const newCarsModule: WorldModule = {
  id: ID,
  // A career that starts when the cars are there already.
  seriesOpens(world, seriesId, ctx) {
    for (const team of GT3_NEWCOMERS) if (homeOf(team) === seriesId) bring(world, ctx, team);
  },
  // The specials come out at GT3's crown jewels and at each championship's last round.
  beforeEvent(world, event) {
    if (!event.seriesId.startsWith('gt3-')) return;
    const last = !world.calendar.some(e => e.seriesId === event.seriesId && e.year === event.year && e.round > event.round);
    for (const id of world.series[event.seriesId]?.entryIds ?? []) {
      const entry = world.entries[id], special = (last || event.crown || GT3_JEWELS.includes(event.trackId)) && specialFor(entry.orgId, entry.modelId, entry.car);
      if (special) entry.oneOff = special; else delete entry.oneOff;
    }
  },
  afterEvent(world, event) {
    if (event.seriesId.startsWith('gt3-')) for (const id of world.series[event.seriesId]?.entryIds ?? []) delete world.entries[id].oneOff;
  },
  // New careers have their plan already (create.ts). This is a career from before these cars. Those that should have arrived already come a few a year from the next season on.
  init(world) {
    const { evo } = planOf(world), next = world.date.year + 1;
    const late = Object.entries(drawGt3Cars(world.seed)).filter(([id]) => evo[id] === undefined).sort((a, b) => a[1] - b[1]);
    const order = [...new Set(late.map(([, year]) => year))];
    for (const [id, year] of late) evo[id] = Math.max(year, next + order.indexOf(year)) - 1;
  },
  winter(world, summary, ctx) {
    const { data } = ctx, next = seasonOf(world);
    for (const team of GT3_NEWCOMERS) bring(world, ctx, team, summary);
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
        if (model.evoOf || planOf(world).evo[model.id] + 1 !== next || entriesIn(world, def.id, 'gt3').some(e => e.modelId === model.id)) continue;
        const open = teams.filter(free);
        if (open.length) move(carsOf(rng.pick(open)), makeId);
      }
      for (const orgId of teams) if (rng.next() < SWITCH.chance && free(orgId)) move(carsOf(orgId), rng.pick(fresh));
    }
  },
};
