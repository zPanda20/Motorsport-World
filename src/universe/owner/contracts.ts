// Offers to drivers and staff, renewals, releases, and what staff are worth to a team.
import type { Contract, Ctx, Id, Person, StaffRole, World, WorldData } from '../types.ts';
import type { MoveDriver, OfferDriver, OfferStaff, Release, Renew } from './types.ts';
import { TUNE } from './config.ts';
import { charge, covers, cycleFor, def, money, season, st } from './state.ts';
import { answers, askedLately, defaultBuyout, fitsRule, stance, type Stance } from './people.ts';
import { overBudget } from './books.ts';
import { debtBlock } from './debt.ts';
import { no, payoffOf, type Step } from './teams.ts';

const ROLE = { driver: 'driver', principal: 'team principal', engineer: 'race engineer', technical: 'technical boss', scout: 'scout' };
const termsOk = (salary: number, years: number) => !Number.isFinite(salary) || salary <= 0 ? 'Name a salary' : !Number.isInteger(years) || years < 1 || years > TUNE.maxYears ? `A contract runs 1 to ${TUNE.maxYears} seasons` : null;
const seatHolder = (w: World, entryId: Id, seat: number, year: number, except?: Id) =>
  Object.values(w.contracts).find(c => c.kind === 'driver' && !c.guest && c.entryId === entryId && (c.seat ?? 1) === seat && covers(c, year) && c.personId !== except);
const seatsOf = (w: World, d: WorldData, entryId: Id) => { const e = w.entries[entryId]; return d.classes.find(c => c.id === e?.classId)?.driversPerCar ?? 1; };
/** Someone else's contract for this job that shares a season with `from` to `until`: two people in one seat can't be. */
const taken = (w: World, except: Id, from: number, until: number, same: (c: Contract) => boolean) =>
  Object.values(w.contracts).find(c => c.personId !== except && !c.ended && !c.guest && c.from <= until && c.until >= from && same(c));
/** A deal of this person that starts later than the one they are in now: they have already said yes to somebody. */
const promised = (w: World, p: Person, kind: Contract['kind'], from: number, current?: Contract) =>
  Object.values(w.contracts).find(c => c.personId === p.id && c.kind === kind && !c.guest && !c.ended && c.id !== current?.id && c.until >= from);
const spoken = (w: World, p: Person, c: Contract) => `${p.name} has already signed with ${w.orgs[c.orgId]?.short ?? 'another team'} for ${c.from}`;
function freeSeat(w: World, d: WorldData, entryId: Id, year: number, except?: Id) {
  for (let s = 1; s <= seatsOf(w, d, entryId); s++) if (!seatHolder(w, entryId, s, year, except)) return s;
  return 0;
}
const note = (s: Stance) => `${{ keen: 'Keen', open: 'Open to it', reluctant: 'Reluctant', no: 'Not interested' }[s.willing]}${s.reasons.length ? ': ' + s.reasons.slice(0, 3).join('. ') : ''}`;

/** The shared end of every offer: ask, and on a yes move the person, pay the fee and write the contract. */
function settle(w: World, p: Person, s: Stance, orgId: Id, ctx: Ctx, make: () => Contract, heading: 'drivers' | 'staff') {
  const a = answers(w, p, s, orgId, ctx), state = st(w);
  state.answers.unshift({ date: { ...w.date }, orgId, personId: p.id, accepted: a.yes, reason: a.reason });
  state.answers.length = Math.min(state.answers.length, 60);
  if (!a.yes) { ctx.news({ type: 'owner/offer-refused', weight: 1, refs: { personId: p.id, orgId }, values: { reason: a.reason } }); return; }
  const old = s.current && s.current.orgId !== orgId ? s.current : undefined;
  if (old) {
    if (s.fee) { charge(w, orgId, 'buyouts', s.fee, heading, s.from); w.orgs[old.orgId].money += s.fee; }
    // In the season they see it out with their team; in the winter they move at once.
    if (s.from > w.date.year && w.phase === 'season') old.until = w.date.year; else { old.ended = { ...w.date }; old.endedBy = 'bought-out'; }
  }
  const c = make(); w.contracts[c.id] = c;
  w.history.transfers.push({ date: { ...w.date }, personId: p.id, role: c.role, fromOrgId: old?.orgId, toOrgId: orgId, seriesId: c.seriesId, kind: old ? 'bought-out' : 'signed', fee: s.fee || undefined });
  ctx.news({ type: old ? 'owner/bought-out' : 'owner/signed', weight: old ? 3 : 2, refs: { personId: p.id, orgId, otherOrgId: old?.orgId, seriesId: c.seriesId }, values: { from: c.from, until: c.until, fee: s.fee } });
  syncStaff(w);
}

export function offerDriver(w: World, d: WorldData, x: OfferDriver): Step {
  const org = w.orgs[x.orgId], p = w.people[x.personId], e = w.entries[x.entryId];
  if (!org || !p) return no('No such team or person');
  if (!e || e.orgId !== org.id || !w.series[e.seriesId]?.entryIds.includes(e.id)) return no('That is not one of your cars');
  if (!p.roles.includes('driver') || p.retired) return no(`${p.name} is not a racing driver${p.retired ? ' any more' : ''}`);
  const bad = termsOk(x.salary, x.years) ?? fitsRule(w, p, e);
  if (bad) return no(bad);
  const s = stance(w, d, p, { orgId: org.id, role: 'driver', salary: x.salary, years: x.years, seriesId: e.seriesId, entryId: e.id });
  if (s.current?.orgId === org.id) return no(`${p.name} already drives for ${org.short}. Renew the contract or move them to this car.`);
  const other = promised(w, p, 'driver', s.from, s.current);
  if (other) return no(spoken(w, p, other));
  if (!cycleFor(w, d, e.seriesId, s.from)) return no('That series is not running then');
  const seat = x.seat ?? freeSeat(w, d, e.id, s.from);
  if (seat < 1 || seat > seatsOf(w, d, e.id)) return no(x.seat ? 'That car has no such seat' : `Car ${e.number} is full for ${s.from}. Release or move a driver first.`);
  const holder = seatHolder(w, e.id, seat, s.from);
  if (holder) return no(`${w.people[holder.personId]?.name} has that seat until ${holder.until}. Release or move them first.`);
  const next = taken(w, p.id, s.from, s.from + x.years - 1, c => c.kind === 'driver' && c.entryId === e.id && (c.seat ?? 1) === seat);
  if (next) return no(`${w.people[next.personId]?.name} has that seat from ${next.from}. Offer a shorter contract or another car.`);
  const wait = askedLately(w, org.id, p.id);
  if (wait) return no(`${p.name} said no a short while ago. Ask again in ${wait} week${wait > 1 ? 's' : ''}.`);
  const owes = debtBlock(w, d, org);
  if (owes) return no(owes);
  if (s.fee && s.fee > org.money) return no(`The buyout is ${money(s.fee)} and ${org.short} has ${money(org.money)}`);
  const over = overBudget(w, d, org.id, 'drivers', x.salary + s.fee, s.from);
  if (over) return no(over);
  const starts = s.from > w.date.year ? ` Starts in ${s.from}.` : '';
  return { verdict: { ok: true, cost: s.fee, note: `${note(s)}.${s.fee ? ` Buyout ${money(s.fee)} to ${w.orgs[s.current!.orgId]?.short}.` : ''}${starts}` }, run: ctx =>
    settle(w, p, s, org.id, ctx, () => ({ id: ctx.id('contract'), kind: 'driver', personId: p.id, orgId: org.id, role: 'driver', seriesId: e.seriesId, entryId: e.id, seat,
      from: s.from, until: s.from + x.years - 1, salary: Math.round(x.salary), buyout: Math.round(x.buyout ?? defaultBuyout(x.salary, x.years)) }), 'drivers') };
}

export function offerStaff(w: World, d: WorldData, x: OfferStaff): Step {
  const org = w.orgs[x.orgId], p = w.people[x.personId];
  if (!org || !p) return no('No such team or person');
  if (x.role === ('driver' as StaffRole) || !ROLE[x.role]) return no('Not a staff job');
  if (!p.roles.includes(x.role) || p.retired) return no(`${p.name} does not work as a ${ROLE[x.role]}`);
  const bad = termsOk(x.salary, x.years);
  if (bad) return no(bad);
  const e = x.entryId ? w.entries[x.entryId] : undefined;
  if (x.role === 'engineer' && (!e || e.orgId !== org.id)) return no('Pick which of your cars the engineer runs');
  const s = stance(w, d, p, { orgId: org.id, role: x.role, salary: x.salary, years: x.years, seriesId: e?.seriesId });
  if (s.current?.orgId === org.id) return no(`${p.name} already works for ${org.short}`);
  const other = promised(w, p, 'staff', s.from, s.current);
  if (other) return no(spoken(w, p, other));
  const holder = Object.values(w.contracts).find(c => c.orgId === org.id && c.kind === 'staff' && c.role === x.role && covers(c, s.from) && (x.role !== 'engineer' || c.entryId === e!.id));
  if (holder) return no(`${w.people[holder.personId]?.name} is your ${ROLE[x.role]}${x.role === 'engineer' ? ' on that car' : ''} until ${holder.until}. Release them first.`);
  const next = taken(w, p.id, s.from, s.from + x.years - 1, c => c.orgId === org.id && c.kind === 'staff' && c.role === x.role && (x.role !== 'engineer' || c.entryId === e!.id));
  if (next) return no(`${w.people[next.personId]?.name} has that job from ${next.from}. Offer a shorter contract.`);
  const wait = askedLately(w, org.id, p.id);
  if (wait) return no(`${p.name} said no a short while ago. Ask again in ${wait} week${wait > 1 ? 's' : ''}.`);
  const owes = debtBlock(w, d, org);
  if (owes) return no(owes);
  if (s.fee && s.fee > org.money) return no(`The buyout is ${money(s.fee)} and ${org.short} has ${money(org.money)}`);
  const over = overBudget(w, d, org.id, 'staff', x.salary + s.fee, s.from);
  if (over) return no(over);
  return { verdict: { ok: true, cost: s.fee, note: `${note(s)}.${s.fee ? ` Buyout ${money(s.fee)}.` : ''}${s.from > w.date.year ? ` Starts in ${s.from}.` : ''}` }, run: ctx =>
    settle(w, p, s, org.id, ctx, () => ({ id: ctx.id('contract'), kind: 'staff', personId: p.id, orgId: org.id, role: x.role, seriesId: e?.seriesId, entryId: x.role === 'engineer' ? e!.id : undefined,
      from: s.from, until: s.from + x.years - 1, salary: Math.round(x.salary), buyout: defaultBuyout(x.salary, x.years) }), 'staff') };
}

function own(w: World, orgId: Id, contractId: Id): Contract | string {
  const c = w.contracts[contractId];
  return !c || c.orgId !== orgId ? 'That is not a contract of this team' : c.ended || c.until < w.date.year ? 'That contract is over' : c;
}
export function renew(w: World, d: WorldData, x: Renew): Step {
  const c = own(w, x.orgId, x.contractId);
  if (typeof c === 'string') return no(c);
  const bad = termsOk(x.salary, x.years);
  if (bad) return no(bad);
  const p = w.people[c.personId], org = w.orgs[x.orgId];
  if (p.retired) return no(`${p.name} has retired`);
  const from = Math.max(c.until + 1, season(w)), until = from + x.years - 1;
  const other = promised(w, p, c.kind, from, c);
  if (other) return no(other.orgId === org.id ? `${p.name} has already signed on until ${other.until}` : spoken(w, p, other));
  const next = taken(w, p.id, from, until, k => k.orgId === org.id && k.kind === c.kind && k.role === c.role && k.entryId === c.entryId && (c.kind === 'staff' || (k.seat ?? 1) === (c.seat ?? 1)));
  if (next) return no(`${w.people[next.personId]?.name} already has that ${c.kind === 'driver' ? 'seat' : 'job'} from ${next.from}`);
  if (c.until - w.date.year + x.years > TUNE.maxYears) return no(`That would tie ${p.name} down for more than ${TUNE.maxYears} seasons`);
  const s = stance(w, d, p, { orgId: org.id, role: c.role, salary: x.salary, years: x.years, seriesId: c.seriesId, entryId: c.entryId, renew: true });
  const wait = askedLately(w, org.id, p.id);
  if (wait) return no(`${p.name} said no a short while ago. Ask again in ${wait} week${wait > 1 ? 's' : ''}.`);
  const over = overBudget(w, d, org.id, c.kind === 'driver' ? 'drivers' : 'staff', x.salary - (covers(c, from) ? c.salary : 0), from);
  if (over) return no(over);
  return { verdict: { ok: true, cost: 0, note: `${note(s)}. The new salary applies from ${from}.` }, run: ctx => {
    const a = answers(w, p, s, org.id, ctx), state = st(w);
    state.answers.unshift({ date: { ...w.date }, orgId: org.id, personId: p.id, accepted: a.yes, reason: a.reason });
    if (!a.yes) { ctx.news({ type: 'owner/offer-refused', weight: 1, refs: { personId: p.id, orgId: org.id }, values: { reason: a.reason } }); return; }
    // The running contract keeps its terms; the extension is a new contract that follows it.
    const id = ctx.id('contract');
    w.contracts[id] = { ...c, id, from, until: from + x.years - 1, salary: Math.round(x.salary), buyout: defaultBuyout(x.salary, x.years), ended: undefined, endedBy: undefined };
    w.history.transfers.push({ date: { ...w.date }, personId: p.id, role: c.role, fromOrgId: org.id, toOrgId: org.id, seriesId: c.seriesId, kind: 'renewed' });
    ctx.news({ type: 'owner/renewed', weight: 1, refs: { personId: p.id, orgId: org.id, seriesId: c.seriesId }, values: { until: from + x.years - 1 } });
  } };
}

export function release(w: World, _d: WorldData, x: Release): Step {
  const c = own(w, x.orgId, x.contractId);
  if (typeof c === 'string') return no(c);
  const org = w.orgs[x.orgId], cost = payoffOf(w, c.salary, c.from, c.until);
  // A team without money may do this too: paying somebody off is a way out of debt.
  return { verdict: { ok: true, cost, note: `Half of what the contract still owes` }, run: ctx => {
    charge(w, org.id, 'payoffs', cost, c.kind === 'driver' ? 'drivers' : 'staff', season(w));
    c.ended = { ...w.date }; c.endedBy = 'released';
    // An extension that was already signed goes with it.
    for (const later of Object.values(w.contracts)) if (later.personId === c.personId && later.orgId === org.id && later.from > c.until && !later.ended) { later.ended = { ...w.date }; later.endedBy = 'released'; }
    w.history.transfers.push({ date: { ...w.date }, personId: c.personId, role: c.role, fromOrgId: org.id, seriesId: c.seriesId, kind: 'released' });
    ctx.news({ type: 'owner/released', weight: 2, refs: { personId: c.personId, orgId: org.id, seriesId: c.seriesId } });
    syncStaff(w);
  } };
}

export function moveDriver(w: World, d: WorldData, x: MoveDriver): Step {
  const c = own(w, x.orgId, x.contractId);
  if (typeof c === 'string') return no(c);
  const e = w.entries[x.entryId], p = w.people[c.personId];
  if (c.kind !== 'driver') return no('Only drivers move between cars');
  if (!e || e.orgId !== x.orgId || !w.series[e.seriesId]?.entryIds.includes(e.id)) return no('That is not one of your cars');
  const bad = fitsRule(w, p, e);
  if (bad) return no(bad);
  // Also when an extension is picked, the move starts with the deal that runs now: one driver, one car.
  const year = Math.max(season(w), Math.min(...Object.values(w.contracts).filter(k => k.personId === p.id && k.orgId === x.orgId && k.kind === 'driver' && !k.guest && !k.ended && k.until >= season(w)).map(k => k.from)));
  const seat = x.seat ?? freeSeat(w, d, e.id, year, p.id);
  if (seat < 1 || seat > seatsOf(w, d, e.id)) return no(`Car ${e.number} has no free seat. Release or move a driver first.`);
  const holder = seatHolder(w, e.id, seat, year, p.id);
  if (holder) return no(`${w.people[holder.personId]?.name} has that seat until ${holder.until}`);
  // The move takes any later deal of this driver along, so the seat has to be free for all of it.
  const last = Math.max(...Object.values(w.contracts).filter(k => k.personId === p.id && k.orgId === x.orgId && k.kind === 'driver' && !k.ended).map(k => k.until));
  const next = taken(w, p.id, year, last, k => k.kind === 'driver' && k.entryId === e.id && (k.seat ?? 1) === seat);
  if (next) return no(`${w.people[next.personId]?.name} has that seat from ${next.from}`);
  if (c.entryId === e.id && (c.seat ?? 1) === seat) return no(`${p.name} is already in that seat`);
  return { verdict: { ok: true, cost: 0 }, run: () => {
    for (const k of Object.values(w.contracts)) if (k.personId === p.id && k.orgId === x.orgId && k.kind === 'driver' && !k.ended && k.until >= year) { k.entryId = e.id; k.seriesId = e.seriesId; k.seat = seat; }
  } };
}

// ───────────────────────── what staff do ─────────────────────────

const MARK = 'owner/staff';
/** Rewrite the effects of every team's staff from the contracts that run this season. */
export function syncStaff(w: World) {
  w.effects = w.effects.filter(e => e.note !== MARK);
  const year = w.date.year;
  for (const c of Object.values(w.contracts)) {
    if (c.kind !== 'staff' || !covers(c, year)) continue;
    const skill = w.people[c.personId]?.skill ?? 50, k = (skill - 50) / 50, source = { kind: 'staff' as const, id: c.id };
    if (c.role === 'engineer' && c.entryId) {
      w.effects.push({ target: { kind: 'entry', id: c.entryId }, stat: 'pace', mul: 1 + k * TUNE.engineerPace, source, note: MARK });
      w.effects.push({ target: { kind: 'entry', id: c.entryId }, stat: 'reliability', mul: 1 + k * TUNE.engineerReliability, source, note: MARK });
    } else if (c.role === 'principal') {
      w.effects.push({ target: { kind: 'org', id: c.orgId }, stat: 'income', mul: 1 + k * TUNE.principalIncome, source, note: MARK });
    } else if (c.role === 'technical') {
      const t = TUNE.technical;
      w.effects.push({ target: { kind: 'org', id: c.orgId }, stat: 'development', mul: t.low + (t.high - t.low) * skill / 100, source, note: MARK });
    }
  }
}
export { def };
