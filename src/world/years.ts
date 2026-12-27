import type { MarketDecision, MarketNews, MarketState } from 'race-manager-3d-engine/market';
import { advanceMarket, beginMarket, createMarket } from './market.ts';
import { decisions, type Role } from './career.ts';
import { initialStaff, presets, progressStaff, projectFor, type Finance, type Staff, type WinterPlan } from './staff.ts';
import { startYear, type Season } from './season.ts';

type Winter = { state: MarketState; staff: Staff; news: MarketNews[] };
type Archive = { year: number; role: Role; standings: Season['standings']; closing: Record<string, number> };
export type Tour = {
  finance: Finance; market: MarketState; staff: Staff; history: Archive[];
  news: MarketNews[]; winter?: Winter;
};
export type Transition = { type: 'open'; plan: WinterPlan } | { type: 'step'; decision?: MarketDecision }
  | { type: 'delegate' };

export function newTour(role: Role, finance: Finance, seed = 27) {
  if (!Object.hasOwn(presets, finance)) throw Error('Unknown finance preset');
  const market = createMarket(seed, presets[finance].funds);
  return startYear({ market, finance, staff: initialStaff(role), history: [], news: [] });
}

// The two focal teams already received their prize shares via the career
// ledger. Apply the same share to the other teams before winter settlement.
export function balances(s: Season): Record<string, number> {
  const teams = s.tour!.market.teams;
  const credits = decisions(s.career!, s.standings.payments).at(-1)?.after;
  return Object.fromEntries(teams.map(t => {
    if (t.id === 'bmw-works-racing' && credits) return [t.id, credits.factory];
    if (t.id === 'gipfel' && credits) return [t.id, credits.independent];
    let cash = t.money;
    for (const w of s.weekends) {
      const earned = s.standings.payments.filter(p => p.roundId === w.id && t.seats.some(x => p.entryId === 'c1-test-' + x.id));
      cash += Math.floor(earned.reduce((n, p) => n + p.amount, 0) / 20);
    }
    return [t.id, cash];
  }));
}

function open(s: Season, tour: Tour, plan: WinterPlan): Season {
  if (tour.winter) throw Error('Winter already started');
  const staff = progressStaff(tour.staff, tour.market.season + 1, plan);
  const project = projectFor(staff);
  const sponsor = presets[tour.finance].sponsor;
  const closing = balances(s);
  const teams = tour.market.teams.map(t => {
    const money = closing[t.id] + sponsor - (project?.team === t.id ? project.cost : 0);
    if (money < 0) throw Error('Insufficient engineering budget');
    return { ...t, money };
  });
  const state = beginMarket({ ...tour.market, teams }, s.standings.teams.map(t => t.id));
  return { ...s, tour: { ...tour, winter: { state, staff, news: [] } } };
}

export function transition(s: Season, action: Transition): Season {
  const tour = s.tour;
  if (!tour || s.next) throw Error('Complete the season first');
  if (action.type === 'open') return open(s, tour, action.plan);
  if (!tour.winter || (action.type !== 'delegate' && action.type !== 'step')) throw Error('Invalid winter step');
  const { staff } = tour.winter;
  let { state, news } = tour.winter;
  for (let i = 0; i < 32; i++) {
    const step = advanceMarket(state, staff.role, action.type === 'step' ? action.decision : undefined);
    state = step.state;
    news = news.concat(step.news);
    if (!state.offSeason) {
      const completed = { year: tour.market.season, role: tour.staff.role, standings: s.standings, closing: balances(s) };
      return startYear({ market: state, staff, news, finance: tour.finance, history: [...tour.history, completed] });
    }
    if (action.type === 'step') return { ...s, tour: { ...tour, winter: { state, staff, news } } };
  }
  throw Error('Unfinished market');
}
