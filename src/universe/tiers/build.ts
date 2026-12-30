// Making and removing teams, cars and contracts. The foundation brings the same helpers in
// src/universe/build.ts; these stand in with the same names until that file is on alpha.
import type { Contract, Ctx, Entry, Id, Org, Person, RegionId, Rng, SeasonSummary, World, WorldData } from '../types.ts';
import { classSpec, defOf, freeNumber } from './util.ts';

const PLACES: Record<RegionId, string[]> = {
  europe: ['Ardennes', 'Brenner', 'Solent', 'Lombard', 'Zolder', 'Taunus', 'Camargue', 'Karelia', 'Estoril', 'Tatra', 'Jutland', 'Chiltern', 'Vosges', 'Sorrento', 'Galway', 'Styria'],
  americas: ['Mojave', 'Cascade', 'Ozark', 'Pampas', 'Yucatan', 'Niagara', 'Sonora', 'Bayou', 'Sierra', 'Interlagos', 'Catskill', 'Laurentian', 'Mesa', 'Tidewater', 'Andes', 'Redwood'],
  'asia-pacific': ['Hakone', 'Karoo', 'Pilbara', 'Sepang', 'Otago', 'Kyalami', 'Deccan', 'Busan', 'Atlas', 'Tasman', 'Suzuka', 'Luzon', 'Zambezi', 'Sunda', 'Kansai', 'Nullarbor'],
};
const KINDS = ['Racing', 'Motorsport', 'Competition', 'Autosport', 'Racing Team', 'Engineering', 'Performance', 'Speed'];
const COUNTRIES: Record<RegionId, string[]> = {
  europe: ['GB', 'DE', 'FR', 'IT', 'ES', 'NL', 'BE', 'AT', 'SE', 'PT'],
  americas: ['US', 'US', 'CA', 'BR', 'AR', 'MX'],
  'asia-pacific': ['JP', 'AU', 'ZA', 'CN', 'KR', 'NZ', 'IN', 'MY'],
};
const hex = (rng: Rng) => '#' + [0, 0, 0].map(() => (40 + rng.int(200)).toString(16).padStart(2, '0')).join('');

export type NewOrg = { name?: string; short?: string; region: RegionId; country?: string; colours?: [string, string]; kind: Org['kind']; makeId?: Id; money: number; reputation: number };
export function addOrg(world: World, ctx: Ctx, o: NewOrg): Org {
  const id = ctx.id('org');
  const rng = ctx.rng('tiers', 'new-org', id);
  let name = o.name;
  const used = new Set(Object.values(world.orgs).map(x => x.name));
  for (let i = 0; !name && i < 40; i++) {
    const n = `${rng.pick(PLACES[o.region])} ${rng.pick(KINDS)}`;
    if (!used.has(n)) name = n;
  }
  name ??= `Team ${id}`;
  const org: Org = {
    id, name, short: o.short ?? name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), region: o.region,
    country: o.country ?? rng.pick(COUNTRIES[o.region]), colours: o.colours ?? [hex(rng), hex(rng)],
    kind: o.kind, makeId: o.makeId, owner: 'ai', money: Math.round(o.money), reputation: o.reputation, founded: world.date.year + 1,
  };
  world.orgs[id] = org;
  return org;
}

export type NewEntry = { orgId: Id; seriesId: Id; classId: Id; makeId: Id; status: Entry['status'] };
export function addEntry(world: World, ctx: Ctx, e: NewEntry): Entry {
  const id = ctx.id('entry');
  const year = world.date.year + 1;
  const models = ctx.data.models.filter(m => m.classId === e.classId && m.makeId === e.makeId && (m.from ?? 0) <= year).sort((a, b) => (b.from ?? 0) - (a.from ?? 0));
  const mine = Object.values(world.entries).filter(x => x.orgId === e.orgId && x.seriesId === e.seriesId && x.classId === e.classId);
  const rng = ctx.rng('tiers', 'new-entry', id);
  const entry: Entry = {
    id, orgId: e.orgId, seriesId: e.seriesId, classId: e.classId, car: mine.length + 1,
    number: freeNumber(world, e.seriesId, String(2 + rng.int(97))),
    makeId: e.makeId, modelId: models[0]?.id ?? `${e.makeId}-${e.classId}`, status: e.status,
    support: e.status === 'factory' ? 3 : 0, since: year, development: 1,
  };
  world.entries[id] = entry;
  world.series[e.seriesId]?.entryIds.push(id);
  return entry;
}

export function removeEntry(world: World, entryId: Id, by: Contract['endedBy'] = 'released') {
  const entry = world.entries[entryId];
  if (!entry) return;
  for (const st of Object.values(world.series)) st.entryIds = st.entryIds.filter(id => id !== entryId);
  for (const c of Object.values(world.contracts)) {
    if (c.entryId === entryId && !c.ended) { c.ended = { ...world.date }; c.endedBy = by; }
  }
  delete world.entries[entryId];
}

export type Signing = { personId: Id; entryId: Id; seat: number; from: number; until: number; salary: number; kind: 'signed' | 'renewed' | 'bought-out'; fromOrgId?: Id; fee?: number };
export function signDriver(world: World, ctx: Ctx, s: Signing, summary?: SeasonSummary): Contract {
  const entry = world.entries[s.entryId]!;
  const c: Contract = {
    id: ctx.id('contract'), kind: 'driver', personId: s.personId, orgId: entry.orgId, role: 'driver',
    seriesId: entry.seriesId, entryId: entry.id, seat: s.seat, from: s.from, until: s.until,
    salary: s.salary, buyout: s.salary * (s.until - s.from + 2),
  };
  world.contracts[c.id] = c;
  const t = { date: { ...world.date }, personId: s.personId, role: 'driver' as const, fromOrgId: s.fromOrgId, toOrgId: entry.orgId, seriesId: entry.seriesId, kind: s.kind, fee: s.fee };
  world.history.transfers.push(t);
  summary?.transfers.push(t);
  return c;
}

/** The makes that have a car for a class in a given season. */
export function makesFor(data: WorldData, classId: Id, year: number): Id[] {
  return [...new Set(data.models.filter(m => m.classId === classId && (m.from ?? 0) <= year).map(m => m.makeId))];
}
export const driversPerCar = (data: WorldData, classId: Id) => data.classes.find(c => c.id === classId)?.driversPerCar ?? 1;
export const roomIn = (world: World, data: WorldData, seriesId: Id, classId: Id) => {
  const spec = classSpec(world, data, seriesId, classId);
  return spec ? spec.cars - Object.values(world.entries).filter(e => e.seriesId === seriesId && e.classId === classId).length : 0;
};
export const personAge = (p: Person, year: number) => year - p.born;
export { defOf };
