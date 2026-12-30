// The owner module: everything a team owner decides, for the player and for any AI team that
// uses the same decisions. One line in ../modules.ts adds it to the world.
import type { Ctx, Decision, Verdict, World, WorldModule } from '../types.ts';
import { OWNER, type OwnerDecision, type SetBudget } from './types.ts';
import { st, season, isPlayers, money } from './state.ts';
import { aiDevelopPlan } from './policy.ts';
import { books, spendable } from './books.ts';
import { buyTeam, enterSeries, foundTeam, leaveNow, leaveSeries, no, setCars, type Step } from './teams.ts';
import { moveDriver, offerDriver, offerStaff, release, renew, syncStaff } from './contracts.ts';
import { expireOffers, judge, makeOffers, signSponsor } from './sponsors.ts';
import { develop, fitUpgrades } from './upgrades.ts';
import { creditCrown } from './crown.ts';

function setBudget(w: World, d: Ctx['data'], x: SetBudget): Step {
  const org = w.orgs[x.orgId];
  if (!org) return no('No such team');
  const parts = [x.drivers, x.car, x.staff];
  if (parts.some(n => !Number.isFinite(n) || n < 0)) return no('Each heading needs an amount of 0 or more');
  const year = season(w), v = books(w, d, org.id, year);
  for (const h of ['drivers', 'car', 'staff'] as const) if (x[h] < v.budget[h].committed)
    return no(`${money(v.budget[h].committed)} is already committed to ${h === 'car' ? 'the car' : h} in ${year}`);
  const spent = -v.lines.reduce((n, l) => n + Math.min(0, l.soFar), 0), can = spendable(w, d, org.id, year) + spent, total = parts.reduce((a, b) => a + b, 0);
  if (total > can) return no(`That is ${money(total - can)} more than the team can expect to have in ${year} (${money(can)})`);
  return { verdict: { ok: true, cost: 0, note: `${money(can - total)} is left unplanned` }, run: () => {
    st(w).budgets[org.id] = { year, drivers: Math.round(x.drivers), car: Math.round(x.car), staff: Math.round(x.staff) };
  } };
}

function step(w: World, x: OwnerDecision, ctx: Ctx): Step {
  const d = ctx.data;
  switch (x.type) {
    case 'owner/buy-team': return buyTeam(w, d, x);
    case 'owner/found-team': return foundTeam(w, d, x);
    case 'owner/enter-series': return enterSeries(w, d, x);
    case 'owner/set-cars': return setCars(w, d, x);
    case 'owner/leave-series': return leaveSeries(w, d, x);
    case 'owner/offer-driver': return offerDriver(w, d, x);
    case 'owner/offer-staff': return offerStaff(w, d, x);
    case 'owner/renew': return renew(w, d, x);
    case 'owner/release': return release(w, d, x);
    case 'owner/move-driver': return moveDriver(w, d, x);
    case 'owner/set-budget': return setBudget(w, d, x);
    case 'owner/sign-sponsor': return signSponsor(w, d, x);
    case 'owner/develop': return develop(w, d, x);
  }
}
const TYPES: OwnerDecision['type'][] = ['owner/buy-team', 'owner/found-team', 'owner/enter-series', 'owner/set-cars', 'owner/leave-series', 'owner/offer-driver',
  'owner/offer-staff', 'owner/renew', 'owner/release', 'owner/move-driver', 'owner/set-budget', 'owner/sign-sponsor', 'owner/develop'];
const check: NonNullable<WorldModule['check']> = {}, apply: NonNullable<WorldModule['apply']> = {};
for (const type of TYPES) {
  check[type] = (w: World, x: Decision, ctx: Ctx): Verdict => step(w, x as OwnerDecision, ctx).verdict;
  apply[type] = (w: World, x: Decision, ctx: Ctx) => {
    const s = step(w, x as OwnerDecision, ctx);
    if (!s.verdict.ok) throw Error(s.verdict.reason);
    s.run?.(ctx);
    // A team that just became the player's, or just got its first cars, hears from sponsors at once.
    if (x.type === 'owner/buy-team' || x.type === 'owner/enter-series') { const id = x.orgId; if (id && isPlayers(w, id)) makeOffers(w, ctx.data, id, ctx); }
  };
}

/** Every AI team with cars develops them where its series allows, three times a season and once in the winter. */
function aiDevelop(w: World, ctx: Ctx) {
  for (const org of Object.values(w.orgs).sort((a, b) => a.id.localeCompare(b.id))) {
    if (org.owner !== 'ai' || org.folded || isPlayers(w, org)) continue;
    for (const x of aiDevelopPlan(w, ctx.data, org.id)) {
      if (x.type !== 'owner/develop') continue;
      const step = develop(w, ctx.data, x);
      if (step.verdict.ok) step.run?.(ctx);
    }
  }
}

export const ownerModule: WorldModule = {
  id: OWNER,
  init(w, ctx) { st(w); syncStaff(w); for (const id of w.player.orgIds) makeOffers(w, ctx.data, id, ctx); },
  seasonStart(w, ctx) {
    const s = st(w);
    s.ledger = s.ledger.filter(l => l.year >= w.date.year - 1);
    s.seen = {};
    fitUpgrades(w, ctx.data, ctx, true);
    syncStaff(w);
  },
  beforeEvent(w) { const s = st(w); for (const id of w.player.orgIds) s.seen[id] = w.orgs[id].money; },
  afterEvent(w, event, result) {
    const s = st(w);
    // The core pays prize money when a race is finished; what a team's money grew by is its prize.
    for (const id of w.player.orgIds) {
      const before = s.seen[id], won = before === undefined ? 0 : w.orgs[id].money - before;
      if (won > 0) s.ledger.push({ year: event.year, orgId: id, key: 'prize', amount: won });
      delete s.seen[id];
    }
    creditCrown(w, event, result);
  },
  week(w, ctx) { fitUpgrades(w, ctx.data, ctx); expireOffers(w); if (w.phase !== 'winter' && [8, 20, 32].includes(w.date.week)) aiDevelop(w, ctx); },
  seasonEnd(w, summary) { judge(w, summary.year); },
  winter(w, _summary, ctx) { leaveNow(w, ctx); for (const id of w.player.orgIds) makeOffers(w, ctx.data, id, ctx); aiDevelop(w, ctx); },
  check, apply,
};

export * from './types.ts';
export * as ownerViews from './views.ts';
export { ownerText } from './text.ts';
export { plan as ownerPlan, aiDevelopPlan } from './policy.ts';
