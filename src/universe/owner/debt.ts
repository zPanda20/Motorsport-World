// Debt. A team may owe up to three quarters of what its cars cost in a season. Past that it can't hire or buy,
// and when two seasons in a row end past it, a backer pays the debts and takes the team over.
import type { Ctx, Id, Org, World, WorldData } from '../types.ts';
import type { DebtView } from './types.ts';
import { TUNE } from './config.ts';
import { def, entriesOf, money, peek, st } from './state.ts';

const runningOf = (w: World, d: WorldData, orgId: Id) => entriesOf(w, orgId).reduce((n, e) => n + (def(d, e.seriesId)?.money.carCost ?? 0), 0);

/** How far into the red a team may go, and where it stands. Handing back cars doesn't pull the limit in before the next season has ended. */
export function debtOf(w: World, d: WorldData, orgId: Id): DebtView {
  const kept = peek(w).debt[orgId], running = Math.max(runningOf(w, d, orgId), kept?.running ?? 0);
  const limit = Math.max(TUNE.debt.least, Math.round(running * TUNE.debt.limit / 500) * 500);
  const now = w.orgs[orgId]?.money ?? 0;
  return { limit, past: now < -limit, lastChance: kept?.since === undefined ? undefined : kept.since + 1 };
}
/** Why this team can't hire or buy, or null when it can. */
export function debtBlock(w: World, d: WorldData, org: Org): string | null {
  const v = debtOf(w, d, org.id);
  return v.past ? `${org.short} owes ${money(-org.money)}. Past ${money(v.limit)} of debt a team can't hire or buy.` : null;
}

/** Stop the clock here, ahead of the plain news that the season is over. */
function stop(w: World, kind: 'decision' | 'money-low', text: string) {
  (w.modules.core as { pending?: { kind: string; date: World['date']; text: string }[] } | undefined)?.pending?.push({ kind, date: { ...w.date }, text });
}

/** After the season's bills: warn a team that is past its limit, and hand it to a backer the second time. */
export function judgeDebt(w: World, ctx: Ctx, year: number) {
  const s = st(w), d = ctx.data;
  for (const id of [...w.player.orgIds]) {
    const org = w.orgs[id], v = debtOf(w, d, id), running = runningOf(w, d, id);
    if (!v.past) { s.debt[id] = { running }; continue; }
    if (v.lastChance === undefined) {
      s.debt[id] = { running, since: year };
      ctx.news({ type: 'owner/debt-warning', weight: 3, refs: { orgId: id }, values: { limit: v.limit, year: year + 1 } });
      stop(w, 'money-low', `${org.name} owes ${money(-org.money)}. If it still owes more than ${money(v.limit)} when the ${year + 1} season ends, a backer takes the team over`);
      continue;
    }
    takeOver(w, ctx, org, running, year);
  }
}

function takeOver(w: World, ctx: Ctx, org: Org, running: number, year: number) {
  const s = st(w), owed = -org.money;
  org.owner = 'ai';
  org.money = Math.round(running * TUNE.debt.backer);
  w.player.orgIds = w.player.orgIds.filter(id => id !== org.id);
  delete s.debt[org.id]; delete s.budgets[org.id];
  s.offers = s.offers.filter(o => o.orgId !== org.id);
  s.lost.push({ orgId: org.id, year });
  for (const i of w.inbox) if (i.refs.orgId === org.id) i.answered = true;
  ctx.news({ type: 'owner/taken-over', weight: 3, refs: { orgId: org.id }, values: { owed } });
  stop(w, 'decision', `A backer pays the ${money(owed)} ${org.name} owes and takes the team over.${w.player.orgIds.length ? '' : ' Your career goes on: pick a new team'}`);
}

/** After losing a team, a team that costs nothing is a small one, and not the one that was lost. */
export function trustBlock(w: World, target: Org): string | null {
  const lost = peek(w).lost;
  if (!lost.length || w.player.orgIds.length) return null;
  if (lost.some(l => l.orgId === target.id)) return `The backer keeps ${target.name}`;
  return target.reputation > TUNE.debt.trust ? `${target.name} won't trust you after ${w.orgs[lost[lost.length - 1].orgId]?.name}. Start again with a smaller team.` : null;
}
