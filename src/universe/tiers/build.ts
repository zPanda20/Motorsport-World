// Making teams, cars and contracts the way this lane needs them, on top of the foundation's
// helpers in src/universe/build.ts, so ids, numbers and car models stay the same everywhere.
import type { Contract, Ctx, Entry, Id, Org, Person, RegionId, Rng, SeasonSummary, World, WorldData } from '../types.ts';
import * as core from '../build.ts';
import { teamWords } from '../data/names.ts';
import { classSpec, defOf } from './util.ts';

export { removeEntry } from '../build.ts';
const hex = (rng: Rng) => '#' + [0, 0, 0].map(() => (40 + rng.int(200)).toString(16).padStart(2, '0')).join('');

export type NewOrg = { name?: string; short?: string; region: RegionId; country?: string; colours?: [string, string]; kind: Org['kind']; makeId?: Id; money: number; reputation: number };
/** A new team. Without a name it gets one from its region's words that no team has had. */
export function addOrg(world: World, ctx: Ctx, o: NewOrg): Org {
  const rng = ctx.rng('tiers', 'new-org', ctx.id('org'));
  const words = teamWords[o.region];
  const used = new Set(Object.values(world.orgs).map(x => x.name));
  let name = o.name;
  for (let i = 0; !name && i < 60; i++) {
    const n = `${rng.pick(words.place)} ${rng.pick(words.tail)}`;
    if (!used.has(n)) name = n;
  }
  name ??= `${rng.pick(words.place)} ${rng.pick(words.tail)} ${world.date.year + 1}`;
  const org = core.addOrg(world, ctx, {
    name, short: o.short ?? name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), region: o.region,
    country: o.country ?? rng.pick(words.home), colours: o.colours ?? [hex(rng), hex(rng)],
    kind: o.kind, makeId: o.makeId, money: Math.round(o.money), reputation: o.reputation,
  });
  if (world.phase === 'winter') org.founded = world.date.year + 1;
  return org;
}

export type NewEntry = { orgId: Id; seriesId: Id; classId: Id; makeId: Id; status: Entry['status'] };
/** A new car. One made in the winter belongs to the season that follows. */
export function addEntry(world: World, ctx: Ctx, e: NewEntry): Entry {
  const entry = core.addEntry(world, ctx, { ...e, support: e.status === 'factory' ? 3 : 0 });
  if (world.phase === 'winter') entry.since = world.date.year + 1;
  return entry;
}

export type Signing = { personId: Id; entryId: Id; seat: number; years: number; salary: number; kind: 'signed' | 'renewed' | 'bought-out'; fromOrgId?: Id; fee?: number };
/** Sign a driver for a seat (1 is the lead seat) and put the move in the season's summary. */
export function signDriver(world: World, ctx: Ctx, s: Signing, summary?: SeasonSummary): Contract {
  const c = core.signDriver(world, ctx, { personId: s.personId, entryId: s.entryId, seat: s.seat, years: s.years, salary: s.salary, kind: s.kind === 'renewed' ? 'renewed' : 'signed' });
  const t = world.history.transfers[world.history.transfers.length - 1]!;
  t.kind = s.kind;
  if (s.fromOrgId) t.fromOrgId = s.fromOrgId;
  if (s.fee) t.fee = s.fee;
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
