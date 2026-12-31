// The helpers every lane uses to change who is in the world, so ids, numbers and models stay consistent.
import type { CarModelDef, Contract, Ctx, Entry, Id, NewsItem, Org, Person, RegionId, SeriesDef, StaffRole, World, WorldData } from './types.ts';
import { rngOf } from './rng.ts';
import { badgeFor, isTwin, NEW_GT3 } from './data/gt3Cars.ts';
import { makePerson, refreshRatings, type NewPerson } from './people.ts';

export function makeCtx(world: World, data: WorldData): Ctx {
  const id = (prefix: string) => {
    world.counters[prefix] = (world.counters[prefix] ?? 0) + 1;
    return prefix + '-' + world.counters[prefix];
  };
  return {
    data, id,
    rng: (...keys) => rngOf(world.seed, ...keys),
    news: item => { world.news.push({ ...item, id: id('news'), date: { ...world.date } } as NewsItem); },
    ask: item => { world.inbox.push({ ...item, id: id('ask'), date: { ...world.date } }); },
  };
}

export type CorePlan = { opens: Record<Id, number>; cycles: Record<string, number>; evo: Record<Id, number> };
export const planOf = (world: World) => (world.modules.core as { plan: CorePlan }).plan;

export const seriesDef = (data: WorldData, id: Id): SeriesDef => {
  const def = data.series.find(s => s.id === id);
  if (!def) throw Error('Unknown series ' + id);
  return def;
};
export const cycleOf = (world: World, data: WorldData, seriesId: Id) => {
  const state = world.series[seriesId];
  return state?.cycleId ? seriesDef(data, seriesId).cycles.find(c => c.id === state.cycleId) ?? null : null;
};
export const isOpen = (world: World, seriesId: Id) => !!world.series[seriesId]?.cycleId;

/** Can a team race this model in a season? First cars always; an evo or a make's late first car once it has arrived in this save. */
export function available(world: World, m: CarModelDef, year = seasonOf(world), customer = true): boolean {
  // Customers get an evo a season after the factory.
  if (m.evoOf || NEW_GT3.has(m.id)) return (planOf(world).evo[m.id] ?? Infinity) + (customer ? 1 : 0) <= year;
  return (m.from ?? 0) <= year;
}
/** The car a make runs in a class this year: its evo once that has arrived in this save. */
export function modelFor(world: World, data: WorldData, makeId: Id, classId: Id, year = seasonOf(world), customer = false): CarModelDef | undefined {
  return data.models.filter(m => m.makeId === makeId && m.classId === classId && available(world, m, year, customer)).pop();
}
/** The makes a team can choose from in a class. */
export const makesIn = (data: WorldData, classId: Id, world: World, year = seasonOf(world)) =>
  [...new Set(data.models.filter(m => m.classId === classId && !isTwin(m) && available(world, m, year)).map(m => m.makeId))];

export function addOrg(world: World, _ctx: Ctx, o: { id?: Id; name: string; short: string; region: RegionId; country: string; colours: [string, string];
  kind?: Org['kind']; makeId?: Id; reputation?: number; money?: number; owner?: Org['owner'] }): Org {
  let id = o.id ?? o.name.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  while (world.orgs[id]) id += '-2';
  const org: Org = {
    id, name: o.name, short: o.short, region: o.region, country: o.country, colours: o.colours, kind: o.kind ?? (o.makeId ? 'factory' : 'team'),
    ...(o.makeId ? { makeId: o.makeId } : {}), owner: o.owner ?? 'ai', money: o.money ?? 0, reputation: o.reputation ?? 50, founded: world.date.year,
  };
  return world.orgs[id] = org;
}

const numbersIn = (world: World, seriesId: Id) => new Set(world.series[seriesId].entryIds.map(e => world.entries[e]?.number));

export function addEntry(world: World, ctx: Ctx, o: { orgId: Id; seriesId: Id; classId: Id; makeId: Id; status?: Entry['status']; support?: number; number?: string; rule?: Entry['rule'] }): Entry {
  const state = world.series[o.seriesId];
  if (!state) throw Error('Unknown series ' + o.seriesId);
  const org = world.orgs[o.orgId];
  if (!org) throw Error('Unknown team ' + o.orgId);
  const makeId = badgeFor(o.classId, o.makeId, org.region);
  const model = modelFor(world, ctx.data, makeId, o.classId, seasonOf(world), (o.status ?? 'independent') !== 'factory');
  if (!model) throw Error(makeId + ' has no car for ' + o.classId);
  let car = 1;
  while (world.entries[o.orgId + '/' + o.seriesId + '/' + car]) car++;
  const taken = numbersIn(world, o.seriesId);
  let number = o.number;
  if (!number || taken.has(number)) {
    const rng = ctx.rng('number', o.orgId, o.seriesId, car);
    // A team's cars sit together where they can: 7, 8 or 27, 28.
    const mate = state.entryIds.map(e => world.entries[e]).find(e => e.orgId === o.orgId);
    const near = mate ? [1, -1, 2, 10, 20].map(d => String(Number(mate.number) + d)).find(n => Number(n) > 0 && Number(n) < 100 && !taken.has(n)) : undefined;
    number = near;
    for (let i = 0; !number && i < 400; i++) { const n = String(1 + rng.int(i < 200 ? 99 : 999)); if (!taken.has(n)) number = n; }
  }
  const entry: Entry = {
    id: o.orgId + '/' + o.seriesId + '/' + car, orgId: o.orgId, seriesId: o.seriesId, classId: o.classId, car, number: number!,
    makeId, modelId: model.id, status: o.status ?? 'independent', support: o.support ?? 0, since: seasonOf(world), development: 1,
    ...(o.rule ? { rule: o.rule } : {}),
  };
  world.entries[entry.id] = entry;
  state.entryIds.push(entry.id);
  return entry;
}

export function endContract(world: World, contractId: Id, by: NonNullable<Contract['endedBy']>) {
  const c = world.contracts[contractId];
  if (c && !c.ended) { c.ended = { ...world.date }; c.endedBy = by; }
}

export function removeEntry(world: World, entryId: Id, by: NonNullable<Contract['endedBy']> = 'released') {
  const entry = world.entries[entryId];
  if (!entry) return;
  for (const c of Object.values(world.contracts)) if (c.entryId === entryId && !c.ended) endContract(world, c.id, by);
  const state = world.series[entry.seriesId];
  state.entryIds = state.entryIds.filter(e => e !== entryId);
  delete world.entries[entryId]; delete world.deals['support/' + entryId];
}

/** The season a thing done now is for: in the winter that is the coming one. */
export const seasonOf = (world: World) => world.phase === 'winter' ? world.date.year + 1 : world.date.year;
export const covers = (c: Contract, year: number) => !c.ended && c.from <= year && c.until >= year;
export const activeContracts = (world: World, year = seasonOf(world)) => Object.values(world.contracts).filter(c => covers(c, year));
/** The main drivers of a car in a season, in seat order. Guest drives are not seats. */
export function seatsOf(world: World, entryId: Id, year = seasonOf(world)): Contract[] {
  return Object.values(world.contracts).filter(c => c.entryId === entryId && c.kind === 'driver' && !c.guest && covers(c, year)).sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0));
}
export const driversOfEntry = (world: World, entryId: Id, year = seasonOf(world)): Person[] => seatsOf(world, entryId, year).map(c => world.people[c.personId]).filter(Boolean);
/** People with no main job in this role for the season: free agents. */
export function freeOf(world: World, role: StaffRole, year = seasonOf(world)): Person[] {
  const busy = new Set(Object.values(world.contracts).filter(c => !c.guest && covers(c, year)).map(c => c.personId));
  return Object.values(world.people).filter(p => !p.retired && p.roles.includes(role) && !busy.has(p.id) && p.id !== world.player.personId);
}

export function addPerson(world: World, ctx: Ctx, o: Omit<NewPerson, 'id' | 'year'> & { name?: string; code?: string; ratings?: Partial<Person['ratings']>; externalIds?: Record<string, string> }): Person {
  const id = ctx.id('p');
  const names = new Set(Object.values(world.people).map(p => p.name));
  const person = makePerson(ctx.rng('person', id), { ...o, id, year: world.date.year }, names);
  if (o.name) { person.name = o.name; person.code = o.code ?? person.code; }
  if (o.ratings?.pace) {
    // A named driver from one of the games: work back the talent that gives this pace at this age.
    const young = Math.max(0, person.peak - 5 - o.age), old = Math.max(0, o.age - person.peak - 4);
    person.talent = Math.round(Math.max(20, Math.min(99, (o.ratings.pace - 50 + young * 1.1 + old * 1.25) / 0.47)));
    refreshRatings(person, world.date.year);
  }
  if (o.externalIds) person.externalIds = o.externalIds;
  person.debut = seasonOf(world);
  return world.people[id] = person;
}

export function salaryFor(person: Person, def: SeriesDef): number {
  const level = Math.max(0, (person.ratings.pace - 58) / 36);
  return Math.round(def.money.carCost * (0.02 + 0.3 * level * level));
}

export function signDriver(world: World, ctx: Ctx, o: { personId: Id; entryId: Id; seat?: number; years?: number; salary?: number; kind?: 'signed' | 'renewed' | 'debut' }): Contract {
  const entry = world.entries[o.entryId], person = world.people[o.personId];
  if (!entry || !person) throw Error('Unknown seat or person');
  const def = seriesDef(ctx.data, entry.seriesId);
  const year = seasonOf(world);
  const before = Object.values(world.contracts).find(c => c.personId === person.id && c.kind === 'driver' && !c.guest && covers(c, year));
  if (before) endContract(world, before.id, 'released');
  const free = () => { const seats = seatsOf(world, entry.id, year); return [1, 2, 3, 4].find(n => !seats.some(c => c.seat === n)) ?? seats.length + 1; };
  const seat = o.seat ?? free();
  const salary = o.salary ?? salaryFor(person, def);
  const contract: Contract = {
    id: ctx.id('c'), kind: 'driver', personId: person.id, orgId: entry.orgId, role: 'driver', seriesId: entry.seriesId, entryId: entry.id, seat,
    from: year, until: year + (o.years ?? 1) - 1, salary, buyout: Math.round(salary * 1.5 * (o.years ?? 1)),
  };
  world.contracts[contract.id] = contract;
  if (def.numberOwner === 'driver' && !person.number) {
    const cars = new Set(world.series[entry.seriesId].entryIds);
    const used = new Set(Object.values(world.contracts).filter(c => c.entryId && cars.has(c.entryId) && c.kind === 'driver' && !c.guest && covers(c, year)).map(c => world.people[c.personId]?.number));
    const rng = ctx.rng('driver-number', person.id);
    for (let i = 0; !person.number && i < 300; i++) { const n = String(2 + rng.int(98)); if (!used.has(n)) person.number = n; }
  }
  world.history.transfers.push({ date: { ...world.date }, personId: person.id, role: 'driver', ...(before ? { fromOrgId: before.orgId } : {}), toOrgId: entry.orgId, seriesId: entry.seriesId,
    kind: o.kind ?? (before?.orgId === entry.orgId ? 'renewed' : person.debut === year && !before ? 'debut' : 'signed') });
  return contract;
}

export function signStaff(world: World, ctx: Ctx, o: { personId: Id; orgId: Id; role: StaffRole; seriesId?: Id; entryId?: Id; years?: number; salary?: number }): Contract {
  const person = world.people[o.personId];
  const year = seasonOf(world);
  const before = Object.values(world.contracts).find(c => c.personId === person.id && c.kind === 'staff' && covers(c, year));
  if (before) endContract(world, before.id, 'released');
  // Staff are paid by the size of the job: a share of what the cars they look after cost to run.
  const cars = o.entryId && world.entries[o.entryId] ? seriesDef(ctx.data, world.entries[o.entryId].seriesId).money.carCost
    : Object.values(world.entries).filter(e => e.orgId === o.orgId).reduce((n, e) => n + (ctx.data.series.find(s => s.id === e.seriesId)?.money.carCost ?? 0), 0) * 0.5;
  const salary = o.salary ?? Math.max(15, Math.round(cars * (0.008 + 0.022 * (person.skill ?? 50) / 100)));
  const contract: Contract = { id: ctx.id('c'), kind: 'staff', personId: person.id, orgId: o.orgId, role: o.role, ...(o.seriesId ? { seriesId: o.seriesId } : {}), ...(o.entryId ? { entryId: o.entryId } : {}),
    from: year, until: year + (o.years ?? 2) - 1, salary, buyout: salary * 2 };
  world.contracts[contract.id] = contract;
  world.history.transfers.push({ date: { ...world.date }, personId: person.id, role: o.role, ...(before ? { fromOrgId: before.orgId } : {}), toOrgId: o.orgId, kind: 'signed' });
  return contract;
}

/** An owner follows every series a team of theirs races in: called after anything that can add one. */
export function followOwn(world: World): void {
  if (!world.player.orgIds.length) return;
  for (const e of Object.values(world.entries)) if (world.player.orgIds.includes(e.orgId) && !world.player.follows.includes(e.seriesId)) world.player.follows.push(e.seriesId);
}
