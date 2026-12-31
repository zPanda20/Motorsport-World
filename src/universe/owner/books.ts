// The team's books: what a season brings in and costs, and the budget under three headings.
import type { Id, World, WorldData } from '../types.ts';
import type { Heading, MoneyLine, MoneyView } from './types.ts';
import { contractsOf, def, entriesOf, money, peek, season } from './state.ts';
import { debtOf } from './debt.ts';
import { activeEffects, effectsOn } from '../effects.ts';

const HEADING: Partial<Record<MoneyLine['key'], Heading>> = { 'driver-pay': 'drivers', buyouts: 'drivers', 'staff-pay': 'staff', cars: 'car', upgrades: 'car', fees: 'car' };

/** Prize money a team can expect from a series this season, from what it has won so far or from its size. */
function prizeForecast(w: World, d: WorldData, orgId: Id, year: number, soFar: number): number {
  let total = 0, known = 0;
  for (const s of Object.values(w.series)) {
    const mine = entriesOf(w, orgId, s.id).length, all = s.entryIds.length, sd = def(d, s.id);
    if (!mine || !all || !sd) continue;
    const share = sd.money.prizeFund * mine / all;
    const events = w.calendar.filter(e => e.seriesId === s.id && e.year === year), done = events.filter(e => e.status === 'done').length;
    total += share; known += events.length ? share * done / events.length : 0;
  }
  // Blend: what was won for the part of the season that is over, the team's even share for the rest.
  return year === w.date.year && w.phase === 'season' ? soFar + (total - known) * (known > 0 ? Math.max(0.3, Math.min(2, soFar / known)) : 1) : total;
}

export function books(w: World, d: WorldData, orgId: Id, year = season(w)): MoneyView {
  const org = w.orgs[orgId], state = peek(w);
  const ledger = state.ledger.filter(l => l.orgId === orgId && l.year === year);
  const booked = (key: MoneyLine['key']) => ledger.filter(l => l.key === key).reduce((n, l) => n + l.amount, 0);
  // The core pays salaries, deals and running costs at the end of the season; until then they are only forecast.
  const settled = year < w.date.year || (year === w.date.year && w.phase === 'winter');
  const contracts = contractsOf(w, orgId, year);
  const pay = (kind: 'driver' | 'staff') => -contracts.filter(c => c.kind === kind).reduce((n, c) => n + c.salary, 0);
  const fx = activeEffects(w);
  const income = effectsOn(w, { kind: 'org', id: orgId }, 'income', fx).mul, cost = effectsOn(w, { kind: 'org', id: orgId }, 'cost', fx).mul;
  const deals = Object.values(w.deals).filter(x => x.holder.kind === 'org' && x.holder.id === orgId && x.from <= year && x.until >= year);
  const dealPay = (roles: string[]) => deals.filter(x => roles.includes(x.role)).reduce((n, x) => n + x.pay, 0) * income;
  const running = -entriesOf(w, orgId).reduce((n, e) => n + (def(d, e.seriesId)?.money.carCost ?? 0) * effectsOn(w, { kind: 'entry', id: e.id }, 'carCost', fx).mul, 0) * cost;
  const prize = booked('prize');

  const line = (key: MoneyLine['key'], soFar: number, forecast: number): MoneyLine => ({ key, heading: HEADING[key], soFar: Math.round(soFar), forecast: Math.round(forecast) });
  const due = (n: number) => settled ? n : 0;
  const lines: MoneyLine[] = [
    line('prize', prize, prizeForecast(w, d, orgId, year, prize)),
    line('sponsors', due(dealPay(['title', 'sponsor'])), dealPay(['title', 'sponsor'])),
    line('support', due(dealPay(['factory', 'support', 'supply', 'spec'])), dealPay(['factory', 'support', 'supply', 'spec'])),
    line('driver-pay', due(pay('driver')), pay('driver')),
    line('staff-pay', due(pay('staff')), pay('staff')),
    line('cars', booked('cars') + due(running), booked('cars') + running),
    ...(['upgrades', 'fees', 'buyouts', 'payoffs', 'teams', 'other'] as const).map(k => line(k, booked(k), booked(k))),
  ].filter(l => l.soFar || l.forecast || ['prize', 'sponsors', 'driver-pay', 'staff-pay', 'cars'].includes(l.key));

  const committed: Record<Heading, number> = { drivers: 0, car: 0, staff: 0 };
  for (const l of lines) if (l.heading) committed[l.heading] += -Math.min(0, l.forecast);
  committed.drivers += -Math.min(0, ledger.filter(l => l.key === 'payoffs' && l.heading === 'drivers').reduce((n, l) => n + l.amount, 0));
  committed.staff += -Math.min(0, ledger.filter(l => l.key === 'payoffs' && l.heading === 'staff').reduce((n, l) => n + l.amount, 0));
  const b = state.budgets[orgId], set = b && b.year === year ? b : null;
  const head = (h: Heading) => ({ set: set ? set[h] : 0, committed: Math.round(committed[h]), left: set ? Math.round(set[h] - committed[h]) : 0 });
  const endOfSeason = org.money + lines.reduce((n, l) => n + l.forecast - l.soFar, 0);
  return { orgId, year, money: org.money, lines, endOfSeason: Math.round(endOfSeason), budget: { drivers: head('drivers'), car: head('car'), staff: head('staff') }, budgetSet: !!set, debt: debtOf(w, d, orgId) };
}

/** Why a new cost does not fit the budget, or null when it does or no budget is set for that season. */
export function overBudget(w: World, d: WorldData, orgId: Id, heading: Heading, amount: number, year = season(w)): string | null {
  const b = peek(w).budgets[orgId];
  if (!b || b.year !== year || amount <= 0) return null;
  const left = books(w, d, orgId, year).budget[heading].left;
  const name = { drivers: 'drivers', car: 'car', staff: 'staff' }[heading];
  return amount > left ? `That is ${money(amount - left)} over the ${name} budget for ${year}. Move money in the budget first.` : null;
}
/** What the team can expect to have to spend in a season: money now plus what is still to come in. */
export function spendable(w: World, d: WorldData, orgId: Id, year = season(w)): number {
  const v = books(w, d, orgId, year);
  return Math.round(v.money + v.lines.filter(l => l.forecast > 0).reduce((n, l) => n + l.forecast - l.soFar, 0));
}
