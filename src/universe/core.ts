// The core's own state and the pieces several of its files share: the hidden plan of the save,
// who is in a series, and how grids, seats and staff get filled.
import type { CalendarEvent, Ctx, Deal, Entry, Id, Org, Person, RegionId, SeasonSummary, SeriesDef, StopReason, World, WorldData, WorldDate } from './types.ts';
import { addEntry, addOrg, addPerson, covers, cycleOf, endContract, freeOf, makesIn, salaryFor, seasonOf, seriesDef, signDriver, signStaff, type CorePlan } from './build.ts';
import { valueOf } from './people.ts';
import { teamWords } from './data/names.ts';
import { drawCountry } from './people.ts';
import { shuffled } from './rng.ts';
import { seatOwners } from './stories.ts';

export type CoreState = {
  plan: CorePlan;
  summaries: Record<number, SeasonSummary>;
  asked: Id[];                          // events the player was already stopped at
  oneOffs: Record<Id, Id[]>;            // cars entered for one event only, by event
  pending: StopReason[];                // things that happened this week the player may want to stop for
  idle: Record<Id, number>;             // seasons a driver has gone without a drive
  moneyLow: Id[];
};
export const coreOf = (world: World) => world.modules.core as CoreState;

export const before = (a: WorldDate, b: WorldDate) => a.year < b.year || (a.year === b.year && a.week < b.week);
export const reached = (now: WorldDate, d: WorldDate) => !before(now, d);
export const weeksOn = (d: WorldDate, n: number): WorldDate => { const w = d.week + n; return w > 52 ? { year: d.year + 1, week: w - 52 } : { year: d.year, week: w }; };
export const isInjured = (world: World, p: Person) => !!p.injury && before(world.date, p.injury.until);
export const isPlayers = (world: World, orgId: Id) => world.player.orgIds.includes(orgId);

/** How much a series counts: used to order markets and to shape who drives where. */
export const prestige = (def: SeriesDef) => def.money.carCost + (def.kind === 'world' ? 2000 : 0) + (def.qualifies ? 3000 : 0);
export const byPrestige = (data: WorldData) => [...data.series].sort((a, b) => prestige(b) - prestige(a) || a.id.localeCompare(b.id));

export const entriesIn = (world: World, seriesId: Id, classId?: Id): Entry[] =>
  (world.series[seriesId]?.entryIds ?? []).map(id => world.entries[id]).filter(e => e && (!classId || e.classId === classId));
export const entriesOfOrg = (world: World, orgId: Id): Entry[] => Object.values(world.entries).filter(e => e.orgId === orgId);

const PALETTE = ['#d8232a', '#1f4fa3', '#f2c500', '#0f7b6c', '#f07a1a', '#6a2c91', '#111111', '#f4f4f1', '#7fc4ea', '#0f5132', '#b9bcc0', '#e6399b', '#14213d', '#b5623a', '#7a1f2b', '#4cc3ea'];

/** A made-up independent team. */
export function newTeam(world: World, ctx: Ctx, region: RegionId, reputation: number, key: string): Org {
  const rng = ctx.rng('team', key, Object.keys(world.orgs).length);
  const words = teamWords[region];
  const names = new Set(Object.values(world.orgs).map(o => o.name));
  let name = '';
  for (let i = 0; i < 60 && (!name || names.has(name)); i++) name = rng.pick(words.place) + ' ' + rng.pick(words.tail);
  if (names.has(name)) name += ' ' + (Object.keys(world.orgs).length + 1);
  const shorts = new Set(Object.values(world.orgs).map(o => o.short));
  const letters = name.replace(/[^A-Za-z ]/g, '').toUpperCase();
  let short = letters.replace(/ /g, '').slice(0, 3);
  const initials = letters.split(' ').map(w => w[0]).join('');
  for (const candidate of [short, (letters.slice(0, 2) + initials.slice(-1)), letters.replace(/[AEIOU ]/g, '').slice(0, 3), short.slice(0, 2) + 'R', short.slice(0, 2) + 'X'])
    if (candidate.length === 3 && !shorts.has(candidate)) { short = candidate; break; }
  const c1 = rng.pick(PALETTE), c2 = rng.pick(PALETTE.filter(c => c !== c1));
  const country = words.home.includes(drawCountry(rng, region)) ? drawCountry(rng, region) : rng.pick(words.home);
  return addOrg(world, ctx, { name, short, region, country, colours: [c1, c2], reputation: Math.round(Math.max(8, Math.min(75, reputation))), kind: 'team' });
}

const SUPPORT = (org: Org, makeId: Id) => org.makeId === makeId ? 3 : org.reputation >= 72 ? 2 : org.reputation >= 56 ? 1 : 0;

/** Bring a class of a series up to `target` cars with new independent teams. Returns the new entries. */
export function fillClass(world: World, ctx: Ctx, seriesId: Id, classId: Id, target: number, summary?: SeasonSummary): Entry[] {
  const def = seriesDef(ctx.data, seriesId), cycle = cycleOf(world, ctx.data, seriesId);
  const cls = cycle?.classes.find(c => c.classId === classId);
  if (!cycle || !cls || def.qualifies) return [];
  const made: Entry[] = [];
  const makes = makesIn(ctx.data, classId, world);
  if (!makes.length) return [];
  const rng = ctx.rng('fill', seriesId, classId, seasonOf(world));
  const level = def.kind === 'junior' ? 28 : def.kind === 'regional' ? 40 : 48;
  let guard = 0;
  while (entriesIn(world, seriesId, classId).length < target && guard++ < 200) {
    const room = target - entriesIn(world, seriesId, classId).length;
    const cars = Math.min(room, cls.carsPerTeam);
    const region = def.region ?? rng.pick(['europe', 'europe', 'americas', 'asia-pacific'] as const);
    const home = def.discipline === 'stock' || def.discipline === 'indy' ? (rng.next() < 0.85 ? 'americas' : region) : region;
    const org = newTeam(world, ctx, home, level + rng.normal(0, 9), seriesId + classId + guard);
    org.money = Math.round(def.money.carCost * cars * 0.5);
    const makeId = rng.pick(makes);
    for (let i = 0; i < cars; i++) made.push(addEntry(world, ctx, { orgId: org.id, seriesId, classId, makeId, status: 'independent', support: def.factoryTeams ? 0 : SUPPORT(org, makeId) }));
    summary?.movements.push({ orgId: org.id, classId, from: '', to: seriesId, kind: 'entered' });
    backing(world, ctx, org);
  }
  return made;
}
export const supportFor = SUPPORT;

/** What a season of an org's cars costs before effects. */
export const carCosts = (world: World, data: WorldData, orgId: Id) => entriesOfOrg(world, orgId).reduce((n, e) => n + seriesDef(data, e.seriesId).money.carCost, 0);

/**
 * Simple backing for a team the computer runs: a make pays for its factory cars, a sponsor pays
 * roughly what a team of its standing can raise. The owner lane's sponsors replace this for the player.
 */
export function backing(world: World, ctx: Ctx, org: Org) {
  const year = seasonOf(world), data = ctx.data;
  const live = Object.values(world.deals).filter(d => d.holder.kind === 'org' && d.holder.id === org.id && d.from <= year && d.until >= year);
  const entries = entriesOfOrg(world, org.id);
  const factory = entries.filter(e => e.status === 'factory');
  const rng = ctx.rng('backing', org.id, year);
  if (factory.length && !live.some(d => d.role === 'factory')) {
    const makeId = factory[0].makeId;
    const pay = Math.round(factory.reduce((n, e) => n + seriesDef(data, e.seriesId).money.carCost, 0) * 1.25);
    addDeal(world, ctx, { partnerId: 'make-' + makeId, holder: { kind: 'org', id: org.id }, role: 'factory', from: year, until: year + 2, pay, effects: [] });
  }
  if (isPlayers(world, org.id)) return;
  if (!live.some(d => d.role === 'sponsor' || d.role === 'title')) {
    const rest = entries.filter(e => e.status !== 'factory').reduce((n, e) => n + seriesDef(data, e.seriesId).money.carCost, 0);
    if (rest <= 0) return;
    const pay = Math.round(rest * (0.74 + org.reputation / 100 * 0.5) * rng.range(0.9, 1.1));
    const partnerId = sponsorFor(world, ctx, rng.int(1e6));
    addDeal(world, ctx, { partnerId, holder: { kind: 'org', id: org.id }, role: 'title', from: year, until: year + rng.int(3), pay, effects: [] });
  }
}
export function addDeal(world: World, ctx: Ctx, d: Omit<Deal, 'id'>): Deal {
  const deal = { ...d, id: ctx.id('deal') };
  return world.deals[deal.id] = deal;
}
const SPONSOR_A = 'Northwind Halcyon Vantor Meridian Castellan Orbis Kestrel Solace Brightwater Ironbridge Altamira Quantis Verdant Polaris Summit Harbor Nimbus Corvin Ardent Tessera Lumen Arbor Stratos Fennel Onyx Saffron Juniper Cobalt'.split(' ');
const SPONSOR_B = 'Bank Telecom Tools Energy Logistics Insurance Airlines Systems Foods Finance Mobile Freight Watches Software Paints Hotels'.split(' ');
function sponsorFor(world: World, ctx: Ctx, n: number): Id {
  const name = SPONSOR_A[n % SPONSOR_A.length] + ' ' + SPONSOR_B[Math.floor(n / SPONSOR_A.length) % SPONSOR_B.length];
  const id = 'sponsor-' + name.toLowerCase().replace(/ /g, '-');
  world.partners[id] ??= { id, kind: 'sponsor', name, size: 1 + (n % 5), active: true };
  void ctx;
  return id;
}

/** A support deal per supported car: cheaper cars. Rewritten whenever the level moves. */
export function setSupport(world: World, ctx: Ctx, entry: Entry, level: number) {
  entry.support = Math.max(0, Math.min(3, level));
  const id = 'support/' + entry.id;
  if (!entry.support || entry.status === 'factory') { delete world.deals[id]; return; }
  const year = seasonOf(world);
  world.deals[id] = { id, partnerId: 'make-' + entry.makeId, holder: { kind: 'entry', id: entry.id }, role: 'support', level: entry.support, from: year, until: year + 20, pay: 0,
    effects: [{ target: { kind: 'entry', id: entry.id }, stat: 'carCost', mul: 1 - 0.1 * entry.support, source: { kind: 'support', id } }] };
  void ctx;
}

/** A new driver for a seat when the world is made or a series opens: about as good as the seat deserves. */
export function seedDriver(world: World, ctx: Ctx, entry: Entry, org: Org, def: SeriesDef, key: string | number): Person {
  const rng = ctx.rng('seed-driver', entry.id, key);
  const top = def.kind === 'junior' ? 46 : def.kind === 'regional' ? 50 : def.money.carCost >= 15000 ? 80 : def.money.carCost >= 7000 ? 68 : 60;
  const junior = def.kind === 'junior';
  const age = Math.round(Math.max(17, Math.min(41, junior ? rng.normal(20.5, 2) : rng.normal(28, 4.5))));
  const talent = top + (org.reputation - 60) * 0.35 + rng.normal(0, 9) + (junior ? 12 : 0);
  const region = rng.next() < 0.6 ? org.region : undefined;
  const person = addPerson(world, ctx, { age, talent, ...(region ? { region } : {}) });
  person.debut = seasonOf(world) - Math.max(0, age - 19 - rng.int(3));
  person.experience[def.discipline] = Math.round(Math.min(100, Math.max(5, (age - 18) * 11 + rng.range(-8, 8))));
  return person;
}

/** How many main drivers each car has for a season, in one pass over the contracts. */
export function seatCount(world: World, year: number): Map<Id, number> {
  const count = new Map<Id, number>();
  for (const c of Object.values(world.contracts)) if (c.entryId && c.kind === 'driver' && !c.guest && covers(c, year)) count.set(c.entryId, (count.get(c.entryId) ?? 0) + 1);
  return count;
}

/**
 * The drivers' market for teams the computer runs, and the safety net for everyone: series by
 * series from the top, each empty seat goes to the best driver who would take it. A seat is filled
 * if any contract covers the coming season, so deals made by the player or another lane are kept.
 */
export function fillSeats(world: World, ctx: Ctx, mode: 'seed' | 'market', only?: Id[], summary?: SeasonSummary) {
  const data = ctx.data, year = seasonOf(world);
  const rank = new Map(byPrestige(data).map((s, i) => [s.id, i]));
  for (const def of byPrestige(data)) {
    if (only && !only.includes(def.id)) continue;
    if (!world.series[def.id]?.cycleId || def.qualifies) continue;
    const seated = seatCount(world, year);
    const need = (_w: World, _d: WorldData, e: Entry) => (data.classes.find(c => c.id === e.classId)?.driversPerCar ?? 1) - (seated.get(e.id) ?? 0);
    const entries = entriesIn(world, def.id).filter(e => need(world, data, e) > 0)
      .sort((a, b) => world.orgs[b.orgId].reputation - world.orgs[a.orgId].reputation || a.id.localeCompare(b.id));
    if (!entries.length) continue;
    if (mode === 'seed') {
      for (const entry of entries) for (let n = need(world, data, entry), i = 0; i < n; i++) {
        const person = seedDriver(world, ctx, entry, world.orgs[entry.orgId], def, i);
        const rng = ctx.rng('seed-contract', person.id);
        signDriver(world, ctx, { personId: person.id, entryId: entry.id, years: 1 + rng.int(3), kind: 'signed' });
      }
      world.history.transfers.length = 0;
      continue;
    }
    const cls = (e: Entry) => data.classes.find(c => c.id === e.classId)!.discipline;
    const free = freeOf(world, 'driver', year).filter(p => !isInjuredNextYear(world, p));
    const used = new Set<Id>();
    // Drivers in lesser series the computer's teams may buy out.
    const lesser = Object.values(world.contracts).filter(c => c.kind === 'driver' && !c.guest && covers(c, year) && c.seriesId && (rank.get(c.seriesId) ?? 0) > (rank.get(def.id) ?? 0)
      && !isPlayers(world, c.orgId) && c.from < year);
    for (const entry of entries) for (let n = need(world, data, entry); n > 0; n--) {
      const org = world.orgs[entry.orgId], discipline = cls(entry);
      const fits = (p: Person) => !used.has(p.id) && fitsRule(p, entry, year) && (def.kind !== 'junior' || year - p.born <= 25);
      const score = (p: Person) => valueOf(p, discipline, data, year) + ctx.rng('fancy', org.id, p.id, year).range(-2.5, 2.5);
      let best: Person | undefined, bestScore = -Infinity;
      for (const p of free) if (fits(p)) { const s = score(p); if (s > bestScore) { best = p; bestScore = s; } }
      let bought: typeof lesser[number] | undefined;
      if (!isPlayers(world, org.id) && def.kind !== 'junior' && org.reputation >= 45) for (const c of lesser) {
        const p = world.people[c.personId];
        if (!p || p.retired || !fits(p) || c.buyout > Math.max(org.money * 0.4, def.money.carCost * 0.4)) continue;
        const s = score(p) - 3;
        if (s > bestScore) { best = p; bestScore = s; bought = c; }
      }
      if (!best) {
        // Nobody left: a newcomer nobody had heard of.
        best = addPerson(world, ctx, { age: 18 + ctx.rng('filler', entry.id, year, n).int(5), region: org.region });
        summary?.rookies.push(best.id);
      }
      used.add(best.id);
      if (bought) {
        org.money -= bought.buyout; world.orgs[bought.orgId].money += bought.buyout;
        endContract(world, bought.id, 'bought-out');
      }
      const age = year - best.born;
      const years = isPlayers(world, org.id) ? 1 : age < 24 ? 2 + ctx.rng('years', best.id, year).int(2) : age > 34 ? 1 : 1 + ctx.rng('years', best.id, year).int(3);
      const first = !world.history.transfers.some(t => t.personId === best!.id && t.role === 'driver') && !Object.values(world.contracts).some(c => c.personId === best!.id && c.kind === 'driver');
      signDriver(world, ctx, { personId: best.id, entryId: entry.id, years, salary: salaryFor(best, def), kind: first ? 'debut' : 'signed' });
      const transfer = world.history.transfers[world.history.transfers.length - 1];
      if (bought) { transfer.kind = 'bought-out'; transfer.fee = bought.buyout; transfer.fromOrgId = bought.orgId; }
      if (first) best.debut = year;
      summary?.transfers.push(transfer);
    }
  }
}
const isInjuredNextYear = (world: World, p: Person) => !!p.injury && p.injury.until.year > world.date.year + (world.phase === 'winter' ? 1 : 0);
export function fitsRule(p: Person, entry: Entry, year: number): boolean {
  if (!entry.rule) return true;
  if (entry.rule === 'women') return p.gender === 'f';
  if (entry.rule === 'juniors') return year - p.born <= 23;
  return p.country === entry.rule.country;
}

/** A principal and a technical boss per team and an engineer per car, for teams the computer runs. */
export function fillStaff(world: World, ctx: Ctx, orgIds?: Id[], everyone = false) {
  seatOwners(world, ctx);
  const year = seasonOf(world);
  const staff = Object.values(world.contracts).filter(c => c.kind === 'staff' && covers(c, year));
  const has = new Set(staff.map(c => c.orgId + '|' + c.role + '|' + (c.entryId ?? '')));
  const pools = { principal: freeOf(world, 'principal', year), technical: freeOf(world, 'technical', year), engineer: freeOf(world, 'engineer', year) };
  for (const p of Object.values(pools)) p.sort((a, b) => (b.skill ?? 0) - (a.skill ?? 0) || a.id.localeCompare(b.id));
  const orgs = Object.values(world.orgs).filter(o => !o.folded && (!orgIds || orgIds.includes(o.id)) && (everyone || !isPlayers(world, o.id)))
    .sort((a, b) => b.reputation - a.reputation || a.id.localeCompare(b.id));
  const hire = (org: Org, role: 'principal' | 'technical' | 'engineer', entry?: Entry) => {
    if (has.has(org.id + '|' + role + '|' + (entry?.id ?? ''))) return;
    const pool = pools[role];
    // Good teams get first pick, but not always the very best on offer.
    const at = Math.min(pool.length - 1, ctx.rng('hire', org.id, role, entry?.id ?? '', year).int(4));
    let person = pool.splice(Math.max(0, at), 1)[0];
    if (!person) {
      const rng = ctx.rng('staff', org.id, role, entry?.id ?? '', year);
      person = addPerson(world, ctx, { age: 30 + rng.int(22), role, talent: 40 + org.reputation * 0.4 + rng.normal(0, 10), region: org.region });
    }
    signStaff(world, ctx, { personId: person.id, orgId: org.id, role, ...(entry ? { entryId: entry.id, seriesId: entry.seriesId } : {}), years: 2 + ctx.rng('staff-years', person.id, year).int(3) });
  };
  for (const org of orgs) {
    const entries = entriesOfOrg(world, org.id).filter(e => !ctx.data.series.find(s => s.id === e.seriesId)?.qualifies);
    if (!entries.length) continue;
    hire(org, 'principal'); hire(org, 'technical');
    for (const e of entries) hire(org, 'engineer', e);
  }
}

/** Who races an event: the series' cars and their drivers, stand-ins for the injured, one-off cars, or the qualifiers. */
export function fieldOf(world: World, data: WorldData, event: CalendarEvent, ctx?: Ctx): { entry: Entry; drivers: Person[] }[] {
  const def = seriesDef(data, event.seriesId);
  if (def.qualifies) {
    const out: { entry: Entry; drivers: Person[] }[] = [];
    for (const from of def.qualifies.from) {
      const rows = world.standings.find(s => s.seriesId === from)?.drivers ?? [];
      let n = 0;
      for (const row of rows) {
        if (n >= def.qualifies.drivers) break;
        const p = world.people[row.id];
        const seat = Object.values(world.contracts).find(c => c.personId === row.id && c.kind === 'driver' && !c.guest && c.seriesId === from && covers(c, event.year));
        const entry = seat?.entryId ? world.entries[seat.entryId] : undefined;
        if (!p || !entry || p.retired || isInjured(world, p)) continue;
        out.push({ entry, drivers: [p] }); n++;
      }
    }
    return out;
  }
  const out: { entry: Entry; drivers: Person[] }[] = [];
  const guests = Object.values(world.contracts).filter(c => c.kind === 'driver' && !c.ended && c.guest?.includes(event.id));
  const busy = new Set(guests.map(c => c.personId));
  const seats = new Map<Id, typeof guests>();
  for (const c of Object.values(world.contracts)) if (c.entryId && c.seriesId === event.seriesId && c.kind === 'driver' && !c.guest && covers(c, event.year)) seats.set(c.entryId, [...(seats.get(c.entryId) ?? []), c]);
  let free: Person[] | undefined;
  for (const entry of entriesIn(world, event.seriesId)) {
    const perCar = data.classes.find(c => c.id === entry.classId)?.driversPerCar ?? 1;
    const main = (seats.get(entry.id) ?? []).sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0)).map(c => world.people[c.personId]);
    let drivers = [...main, ...guests.filter(c => c.entryId === entry.id).map(c => world.people[c.personId])]
      .filter(p => p && !p.retired && !isInjured(world, p));
    if (!drivers.length && ctx) {
      // Everyone who drives this car is out: the best free driver stands in for the weekend.
      const discipline = data.classes.find(c => c.id === entry.classId)!.discipline;
      free ??= freeOf(world, 'driver', event.year).filter(p => !isInjured(world, p));
      const pick = free.filter(p => !busy.has(p.id) && fitsRule(p, entry, event.year)).sort((a, b) => valueOf(b, discipline, data, event.year) - valueOf(a, discipline, data, event.year) || a.id.localeCompare(b.id))[0];
      if (pick) {
        busy.add(pick.id);
        const id = ctx.id('c');
        world.contracts[id] = { id, kind: 'driver', personId: pick.id, orgId: entry.orgId, role: 'driver', seriesId: entry.seriesId, entryId: entry.id, guest: [event.id], from: event.year, until: event.year, salary: 0, buyout: 0 };
        world.history.transfers.push({ date: { ...world.date }, personId: pick.id, role: 'driver', toOrgId: entry.orgId, seriesId: entry.seriesId, kind: 'guest' });
        drivers = [pick];
      }
    }
    if (drivers.length) out.push({ entry, drivers: drivers.slice(0, perCar) });
  }
  return out;
}

/** Extra cars for a race with a bigger grid than the season's (Le Mans, the Indy 500): third factory cars, then the best teams. */
export function addOneOffs(world: World, ctx: Ctx, event: CalendarEvent) {
  const data = ctx.data, def = seriesDef(data, event.seriesId), core = coreOf(world);
  const jewel = def.jewels?.find(j => j.round === event.round);
  const cycle = cycleOf(world, data, event.seriesId);
  if (!jewel?.cars || !cycle || core.oneOffs[event.id]) return;
  const all = entriesIn(world, event.seriesId);
  let room = jewel.cars - all.length;
  if (room <= 0) return;
  const made: Id[] = [];
  const orgs = [...new Set(all.map(e => e.orgId))].map(id => world.orgs[id]).filter(o => !isPlayers(world, o.id))
    .sort((a, b) => Number(all.some(e => e.orgId === b.id && e.status === 'factory')) - Number(all.some(e => e.orgId === a.id && e.status === 'factory')) || b.reputation - a.reputation || a.id.localeCompare(b.id));
  const free = freeOf(world, 'driver', event.year).filter(p => !isInjured(world, p));
  const used = new Set<Id>();
  for (const org of orgs) {
    if (room <= 0) break;
    const like = all.find(e => e.orgId === org.id && e.status === 'factory') ?? all.find(e => e.orgId === org.id)!;
    const cls = data.classes.find(c => c.id === like.classId)!;
    const entry = addEntry(world, ctx, { orgId: org.id, seriesId: event.seriesId, classId: like.classId, makeId: like.makeId, status: like.status, support: like.support });
    made.push(entry.id); room--;
    const picks = free.filter(p => !used.has(p.id)).sort((a, b) => valueOf(b, cls.discipline, data, event.year) - valueOf(a, cls.discipline, data, event.year) || a.id.localeCompare(b.id)).slice(0, cls.driversPerCar);
    while (picks.length < cls.driversPerCar) picks.push(addPerson(world, ctx, { age: 19 + ctx.rng('one-off', entry.id, picks.length).int(8), region: org.region }));
    for (const p of picks) {
      used.add(p.id);
      const id = ctx.id('c');
      world.contracts[id] = { id, kind: 'driver', personId: p.id, orgId: org.id, role: 'driver', seriesId: event.seriesId, entryId: entry.id, guest: [event.id], from: event.year, until: event.year, salary: 0, buyout: 0 };
      world.history.transfers.push({ date: { ...world.date }, personId: p.id, role: 'driver', toOrgId: org.id, seriesId: event.seriesId, kind: 'guest' });
    }
  }
  core.oneOffs[event.id] = made;
}
/** Does the player want to watch this race: picked by itself, else as a Triple Crown race or by its series? */
export const toWatch = (world: World, event: CalendarEvent): boolean =>
  world.player.picks?.[event.id] ?? ((!!event.crown && world.player.stops['crown-jewel']) || world.player.follows.includes(event.seriesId));

export function removeOneOffs(world: World, event: CalendarEvent) {
  const core = coreOf(world), ids = core.oneOffs[event.id];
  if (!ids) return;
  for (const id of ids) {
    const entry = world.entries[id];
    if (!entry) continue;
    for (const c of Object.values(world.contracts)) if (c.entryId === id && !c.ended) endContract(world, c.id, 'expired');
    world.series[entry.seriesId].entryIds = world.series[entry.seriesId].entryIds.filter(e => e !== id);
    delete world.entries[id];
  }
  delete core.oneOffs[event.id];
}
export { shuffled };
