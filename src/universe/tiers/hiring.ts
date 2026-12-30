// The other teams' driver market. Better teams choose first, a driver can say no to a team
// that is beneath them, and a rich team sometimes buys a driver out of a smaller one.
import type { Contract, Ctx, Entry, Id, Person, SeasonSummary, World, WorldData } from '../types.ts';
import { driversPerCar, personAge, signDriver } from './build.ts';
import { TUNING } from './state.ts';
import { activeIn, alive, carCost, defOf } from './util.ts';

/** How good a driver is in a discipline, 0 to 100. */
export function driverValue(p: Person, discipline: string): number {
  const r = p.ratings;
  const base = 0.55 * r.pace + 0.2 * r.racecraft + 0.15 * r.consistency + 0.1 * r.starts;
  return base * (0.86 + 0.14 * Math.min(100, p.experience[discipline] ?? 0) / 100);
}
const fits = (p: Person, e: Entry, year: number) => !e.rule || (e.rule === 'women' ? p.gender === 'f' : e.rule === 'juniors' ? personAge(p, year) <= 23 : p.country === e.rule.country);
const injuredFor = (p: Person, year: number) => !!p.injury && p.injury.until.year >= year && p.injury.until.week > 26;

export function salaryFor(value: number, perCar: number): number {
  return Math.max(20, Math.round(perCar * 0.22 * Math.pow(Math.max(30, value) / 80, 4)));
}

type Seat = { entry: Entry; seat: number };

export function runHiring(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  const next = summary.year + 1;
  const contracts = () => Object.values(world.contracts).filter(c => c.kind === 'driver' && activeIn(c, next));
  const main = (c: Contract) => !!c.entryId && !c.guest?.length;

  const emptySeats = (): Seat[] => {
    const held = new Set(contracts().filter(main).map(c => `${c.entryId}:${c.seat ?? 0}`));
    const seats: Seat[] = [];
    for (const entry of Object.values(world.entries)) {
      const org = world.orgs[entry.orgId];
      if (!alive(org) || org.owner !== 'ai') continue;
      for (let s = 0; s < driversPerCar(data, entry.classId); s++) if (!held.has(`${entry.id}:${s}`)) seats.push({ entry, seat: s });
    }
    // Lead seats first, the best teams first, and a team's first car before its second.
    return seats.sort((a, b) => a.seat - b.seat || world.orgs[b.entry.orgId]!.reputation - world.orgs[a.entry.orgId]!.reputation
      || a.entry.car - b.entry.car || (a.entry.id < b.entry.id ? -1 : 1));
  };
  // Who each driver raced for in the season just finished, unless that team let them go or folded.
  const lastOrg = new Map<Id, Id>();
  for (const c of Object.values(world.contracts)) {
    if (c.kind === 'driver' && main(c) && c.until >= summary.year && c.from <= summary.year && c.endedBy !== 'released' && c.endedBy !== 'folded') lastOrg.set(c.personId, c.orgId);
  }
  const crew = new Map<Id, Set<Id>>();
  for (const c of contracts()) if (c.entryId) (crew.get(c.entryId) ?? crew.set(c.entryId, new Set()).get(c.entryId)!).add(c.personId);
  const join = (entryId: Id, personId: Id) => { (crew.get(entryId) ?? crew.set(entryId, new Set()).get(entryId)!).add(personId); };

  for (let round = 0; round < 6; round++) {
    const seats = emptySeats();
    if (!seats.length) break;
    const busy = new Set(contracts().filter(main).map(c => c.personId));
    const free = new Set(Object.values(world.people).filter(p => p.roles.includes('driver') && p.retired === undefined && !busy.has(p.id) && !injuredFor(p, next)).map(p => p.id));
    for (const { entry, seat } of seats) {
      const org = world.orgs[entry.orgId]!, def = defOf(data, entry.seriesId);
      if (!def) continue;
      const rng = ctx.rng('tiers', 'hire', next, entry.id, seat, round);
      const perCar = carCost(def);
      const teammates = crew.get(entry.id) ?? new Set<Id>();
      const wants = (p: Person) => {
        const v = driverValue(p, def.discipline), age = personAge(p, next);
        // Young talent is worth a bet; a driver the team knows is worth keeping.
        return v + (age < 24 ? Math.max(0, p.talent - v) * 0.25 : 0) - (age > p.peak + 5 ? (age - p.peak - 5) * 1.5 : 0)
          + (lastOrg.get(p.id) === org.id ? 3 : 0) + rng.range(-3, 3);
      };
      const pool = [...free].map(id => world.people[id]!).filter(p => fits(p, entry, next) && !teammates.has(p.id))
        .map(p => ({ p, score: wants(p) })).sort((a, b) => b.score - a.score || (a.p.id < b.p.id ? -1 : 1));
      let signed = false;

      // Now and then a strong team buys a driver out of a weaker one instead.
      if (seat === 0 && round === 0 && org.reputation > 60 && rng.next() < TUNING.poach) {
        const best = pool[0]?.score ?? 0;
        const target = contracts().filter(c => main(c) && c.until > next - 1 && c.orgId !== org.id)
          .map(c => ({ c, p: world.people[c.personId]!, from: world.orgs[c.orgId]! }))
          .filter(x => x.p && alive(x.from) && x.from.owner === 'ai' && x.from.reputation < org.reputation - 8 && fits(x.p, entry, next) && !injuredFor(x.p, next))
          .map(x => ({ ...x, score: driverValue(x.p, def.discipline) }))
          .filter(x => x.score > best + 4 && x.c.buyout + salaryFor(x.score, perCar) < org.money * 0.35)
          .sort((a, b) => b.score - a.score || (a.p.id < b.p.id ? -1 : 1))[0];
        if (target) {
          target.c.ended = { ...world.date }; target.c.endedBy = 'bought-out';
          org.money -= target.c.buyout; target.from.money += target.c.buyout;
          signDriver(world, ctx, { personId: target.p.id, entryId: entry.id, seat, from: next, until: next + 1 + rng.int(2), salary: salaryFor(target.score, perCar), kind: 'bought-out', fromOrgId: target.from.id, fee: target.c.buyout }, summary);
          ctx.news({ type: 'tiers/bought-out', weight: 2, refs: { personId: target.p.id, orgId: org.id, otherOrgId: target.from.id, seriesId: entry.seriesId }, values: { fee: target.c.buyout } });
          for (const set of crew.values()) set.delete(target.p.id);
          join(entry.id, target.p.id);
          signed = true;
        }
      }
      for (const { p } of signed ? [] : pool) {
        const v = driverValue(p, def.discipline);
        // A driver says no to a team well beneath their level, unless the market has passed them by.
        if (round < 2 && org.reputation < v - 22 - round * 8 + rng.range(-4, 4)) continue;
        const salary = salaryFor(v, perCar);
        if (round < 3 && salary > Math.max(perCar * 0.08, org.money * 0.3)) continue;
        const before = lastOrg.get(p.id);
        signDriver(world, ctx, { personId: p.id, entryId: entry.id, seat, from: next, until: next + rng.int(3), salary: round < 3 ? salary : Math.min(salary, 40),
          kind: before === org.id ? 'renewed' : 'signed', fromOrgId: before === org.id ? undefined : before }, summary);
        free.delete(p.id); join(entry.id, p.id);
        break;
      }
    }
  }
}
