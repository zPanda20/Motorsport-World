// Automated owners. `plan` looks at a team and returns the decisions that kind of owner would make
// now, best first. The caller sends each through check and decide, so a plan can never cheat.
// 'good' runs a balanced team, 'bad' makes the classic mistakes, 'idle' does nothing.
// AI teams can use 'good' or 'thrifty' as their default.
import type { Id, World, WorldData } from '../types.ts';
import type { OwnerDecision, UpgradeOffer } from './types.ts';
import { books } from './books.ts';
import { carsView, upgradeOffers } from './upgrades.ts';
import { sponsorsView } from './sponsors.ts';
import { rowFor } from './people.ts';
import { age, contractsOf, covers, def, entriesOf, peek, reading, season, staffOf, value } from './state.ts';

export type Style = 'good' | 'thrifty' | 'bad' | 'idle';

export const plan = (w: World, d: WorldData, orgId: Id, style: Style): OwnerDecision[] => reading(w, () => planFor(w, d, orgId, style));
function planFor(w: World, d: WorldData, orgId: Id, style: Style): OwnerDecision[] {
  const org = w.orgs[orgId];
  if (!org || org.folded || style === 'idle') return [];
  const out: OwnerDecision[] = [], year = season(w), mine = entriesOf(w, orgId);
  if (!mine.length) return [];
  const running = mine.reduce((n, e) => n + (def(d, e.seriesId)?.money.carCost ?? 0), 0);
  const view = books(w, d, orgId, year);
  const prize = view.lines.find(l => l.key === 'prize');
  let room = view.endOfSeason - 0.25 * Math.max(0, (prize?.forecast ?? 0) - (prize?.soFar ?? 0));   // what the season should leave, counting on less prize money than forecast

  // Sponsors. A good owner weighs the bonus by the chance of earning it; a bad one chases the big number.
  const sp = sponsorsView(w, d, orgId), taken = { title: 0, sponsor: 0 };
  const worth = (o: (typeof sp.offers)[number]) => style === 'bad' ? o.goals.reduce((n, g) => n + g.bonus, o.pay * 0.5)
    : o.pay + o.goals.reduce((n, g) => n + g.bonus * (o.style === 'steady' ? 0.6 : g.kind === 'wins' ? 0.1 : 0.2), 0);
  for (const o of [...sp.offers].sort((a, b) => worth(b) - worth(a))) {
    if (taken[o.role] >= sp.slots[o.role]) continue;
    taken[o.role]++; room += o.pay;
    out.push({ type: 'owner/sign-sponsor', orgId, offerId: o.id });
  }

  // Staff. Good: the technical boss first, then engineers, a principal, a scout, each within a share of the running costs.
  if (style !== 'bad') {
    const want: { role: 'technical' | 'engineer' | 'principal' | 'scout'; entryId?: Id; share: number }[] = [
      { role: 'technical', share: 0.05 }, ...mine.map(e => ({ role: 'engineer' as const, entryId: e.id, share: 0.02 })), { role: 'principal', share: 0.03 }, { role: 'scout', share: 0.01 }];
    const asked = new Set<Id>();
    for (const job of style === 'thrifty' ? want.slice(0, 1) : want) {
      if (staffOf(w, orgId, job.role, year, job.entryId)) continue;
      const cap = Math.min(running * job.share, room * 0.25);
      const pick = Object.values(w.people).filter(p => p.roles.includes(job.role) && !p.retired && !asked.has(p.id))
        .map(p => rowFor(w, d, orgId, p, job.role, job.entryId ? w.entries[job.entryId] : undefined))
        .filter(r => r.status === 'free' && r.asking.salary * 1.1 <= cap && (r.willing === 'keen' || r.willing === 'open') && !r.reasons.some(x => /Said no/.test(x)))
        .sort((a, b) => (b.rating.low + b.rating.high) - (a.rating.low + a.rating.high) || a.personId.localeCompare(b.personId))[0];
      if (!pick) continue;
      asked.add(pick.personId); room -= pick.asking.salary * 1.1;
      out.push({ type: 'owner/offer-staff', orgId, personId: pick.personId, role: job.role, entryId: job.entryId, salary: Math.round(pick.asking.salary * 1.1), years: 2 });
    }
  }

  // Drivers. Fill empty seats; renew the ones worth keeping when their contract runs out.
  const offered = new Set<Id>();
  for (const e of mine) {
    const seats = d.classes.find(c => c.id === e.classId)?.driversPerCar ?? 1, sd = def(d, e.seriesId)!;
    for (let seat = 1; seat <= seats; seat++) {
      const holder = Object.values(w.contracts).find(c => c.kind === 'driver' && !c.guest && c.entryId === e.id && (c.seat ?? 1) === seat && covers(c, year));
      if (holder) {
        const p = w.people[holder.personId], ending = holder.until <= w.date.year && !contractsOf(w, orgId, holder.until + 1).some(c => c.personId === p.id);
        if (ending && style !== 'bad' && w.date.week >= 30 && age(w, p) < 36 && value(p, sd.discipline) >= 40 + org.reputation * 0.4) {
          const r = rowFor(w, d, orgId, p, 'driver', e);
          out.push({ type: 'owner/renew', orgId, contractId: holder.id, salary: Math.round(r.asking.salary * 1.05), years: r.asking.years });
        }
        continue;
      }
      const rows = Object.values(w.people).filter(p => p.roles.includes('driver') && !p.retired && !offered.has(p.id))
        .map(p => rowFor(w, d, orgId, p, 'driver', e)).filter(r => r.status === 'free' && r.willing !== 'no' && !r.reasons.some(x => /Said no/.test(x)));
      const mid = (r: (typeof rows)[number]) => (r.rating.low + r.rating.high) / 2;
      let pick, salary = 0, years = 2;
      if (style === 'bad') {
        // The biggest name who will listen, whatever it costs, on a long contract.
        pick = rows.sort((a, b) => mid(b) - mid(a) || a.personId.localeCompare(b.personId))[0];
        if (pick) { salary = Math.round(pick.asking.salary * 1.5); years = 5; }
      } else {
        // The best driver whose salary leaves the season in the black, paid a little over the asking price.
        const cap = Math.max(sd.money.carCost * 0.03, Math.min(sd.money.carCost * (style === 'thrifty' ? 0.1 : 0.18), room * 0.4));
        pick = rows.filter(r => r.asking.salary * 1.1 <= cap && (r.willing === 'keen' || r.willing === 'open')).sort((a, b) => mid(b) - mid(a) || a.personId.localeCompare(b.personId))[0]
          ?? rows.filter(r => r.willing === 'keen' || r.willing === 'open').sort((a, b) => a.asking.salary - b.asking.salary || a.personId.localeCompare(b.personId))[0];
        if (pick) { salary = Math.round(pick.asking.salary * 1.1); years = pick.asking.years; }
      }
      if (!pick) continue;
      offered.add(pick.personId); room -= salary;
      out.push({ type: 'owner/offer-driver', orgId, personId: pick.personId, entryId: e.id, seat, salary, years });
    }
  }

  // The car. A good owner buys the best gain for the money and keeps a reserve; a bad one spends nothing on it.
  if (style === 'good' || style === 'thrifty')
    out.push(...developPlan(w, d, orgId, { room, reserve: running * (style === 'thrifty' ? 0.25 : 0.08), cap: running * (style === 'thrifty' ? 0.15 : 0.3) }));
  return out;
}

/** The upgrades worth buying now: the best gain for the money first, while the season still ends with
 *  `reserve` in hand and the season's upgrade bill stays within `cap`. */
export function developPlan(w: World, d: WorldData, orgId: Id, o: { room: number; reserve: number; cap: number; offers?: UpgradeOffer[]; spent?: number }): OwnerDecision[] {
  const out: OwnerDecision[] = [], org = w.orgs[orgId];
  const worth = (x: { gain: { stat: string; low: number; high: number }; cost: number }) => (x.gain.low + x.gain.high) * (x.gain.stat === 'pace' ? 1 : 0.15) / Math.max(1, x.cost);
  const offers = (o.offers ?? carsView(w, d, orgId).flatMap(c => c.offers)).filter(x => !x.blocked).sort((x, y) => worth(y) - worth(x) || x.id.localeCompare(y.id));
  let room = o.room, cash = org.money;
  let spent = o.spent ?? peek(w).ledger.filter(l => l.orgId === orgId && l.key === 'upgrades' && l.year === w.date.year).reduce((n, l) => n - l.amount, 0);
  for (const x of offers) {
    if (room - x.cost < o.reserve || cash - x.cost < 0 || spent + x.cost > o.cap) continue;
    room -= x.cost; cash -= x.cost; spent += x.cost;
    out.push({ type: 'owner/develop', orgId, seriesId: x.seriesId, classId: x.classId, upgradeId: x.id });
  }
  return out;
}

/** What every AI team spends on its cars now: more with reputation, a factory more again, never its last money.
 *  One pass over the world for all teams, because this runs for hundreds of them. */
export function aiDevelopPlans(w: World, d: WorldData): OwnerDecision[] {
  const cars = new Map<Id, { running: number; keys: Map<string, { seriesId: Id; classId: Id }> }>();
  for (const e of Object.values(w.entries)) {
    const sd = def(d, e.seriesId);
    if (!sd || sd.development === 'spec' || !w.series[e.seriesId]?.entryIds.includes(e.id)) continue;
    const c = cars.get(e.orgId) ?? { running: 0, keys: new Map() };
    c.running += sd.money.carCost; c.keys.set(`${e.seriesId}/${e.classId}`, { seriesId: e.seriesId, classId: e.classId });
    cars.set(e.orgId, c);
  }
  const boss = new Map<Id, number>(), spent = new Map<Id, number>();
  for (const c of Object.values(w.contracts)) if (c.kind === 'staff' && c.role === 'technical' && covers(c, w.date.year)) boss.set(c.orgId, w.people[c.personId]?.skill ?? 50);
  for (const l of peek(w).ledger) if (l.key === 'upgrades' && l.year === w.date.year) spent.set(l.orgId, (spent.get(l.orgId) ?? 0) - l.amount);
  const out: OwnerDecision[] = [];
  for (const orgId of [...cars.keys()].sort()) {
    const org = w.orgs[orgId], c = cars.get(orgId)!;
    if (!org || org.folded || org.owner !== 'ai' || w.player.orgIds.includes(orgId)) continue;
    const known = { boss: boss.get(orgId) };
    const offers = [...c.keys.values()].flatMap(k => upgradeOffers(w, d, orgId, k.seriesId, k.classId, known));
    const share = 0.08 + 0.26 * org.reputation / 100 + (org.kind === 'factory' ? 0.1 : 0);
    out.push(...developPlan(w, d, orgId, { room: org.money, reserve: c.running * 0.3, cap: c.running * share, offers, spent: spent.get(orgId) ?? 0 }));
  }
  return out;
}
