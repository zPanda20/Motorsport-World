import type { Make } from '../race/catalogue.ts';
import { selectFeature, type HeatResult } from './eligibility.ts';
import { decisions, type Career, type Role, type Plan } from './career.ts';
import { auditMarket, marketEntries } from './market.ts';
import { presets, progressStaff } from './staff.ts';
import type { Tour } from './years.ts';
import { roster } from './roster.ts';
import { score, type Finish, type Round } from './scoring.ts';

export const calendar = ['hockenheim', 'fuji', 'spa'] as const;
export type TrackId = typeof calendar[number];
export const stages = ['practice', 'qualifying', 'a', 'b', 'feature'] as const;
export type Stage = typeof stages[number];
export type RaceStage = Exclude<Stage, 'practice' | 'qualifying'>;
export type Row = Finish & { timeMs: number | null; penaltyMs?: number; lapsDown?: number; pit?: { queue: number; service: number; stops: number; mode: string } };
export type Report = { id: string; stage: Stage; rows: Row[]; checksum?: string };
export type Weekend = {
  id: string; track: TrackId; automatic?: string[]; transfers?: string[];
} & Partial<Record<Stage, Row[]>>;
export type Season = {
  tour?: Tour; career?: Career; size: 24 | 54; weekends: Weekend[]; next: Stage | null;
  standings: ReturnType<typeof score>; log: Report[];
};

function weekend(size: number, i: number, year?: number): Weekend {
  const track = calendar[i];
  return { id: 'c1-trial-' + size + '-' + track + (year ? '-y' + year : ''), track };
}

export function newSeason(size: Season['size'] = 54): Season {
  if (size !== 24 && size !== 54) throw Error('Invalid season size');
  return { size, weekends: [weekend(size, 0)], next: 'practice', standings: score(roster(size), []), log: [] };
}

export function startCareer(role: Role): Season {
  const career = { role, plans: [] };
  decisions(career, []);
  return { ...newSeason(), career };
}

export function startYear(tour: Tour): Season {
  const { market, staff, history } = tour;
  auditMarket(market);
  const year = market.season;
  if (year !== history.length + 1 || staff.employment.at(-1)?.year !== year ||
      staff.role !== staff.employment.at(-1)?.role) throw Error('Invalid career year');
  if (!Object.hasOwn(presets, tour.finance)) throw Error('Unknown finance preset');
  if (tour.winter) {
    const { state, staff: hired } = tour.winter;
    if (!state.offSeason || state.season !== year || state.seed !== market.seed)
      throw Error('Invalid winter market');
    // A pending appointment takes authority immediately. Validate its complete
    // progression against the prior employer before exposing any winter options.
    const expected = progressStaff(staff, year + 1, staff.role === 'spectator' ? {} :
      { job: hired.role, project: hired.project?.kind ?? 'none' });
    if (JSON.stringify(expected) !== JSON.stringify(hired)) throw Error('Invalid winter appointment');
  }
  const works = market.teams.find(t => t.id === 'bmw-works-racing')!;
  const customer = market.teams.find(t => t.id === 'gipfel')!;
  const supplier = customer.manufacturer as Make; // Validated by auditMarket.
  const funds = { factory: works.money, independent: customer.money, manufacturer: 300 };
  return { size: 54, tour, next: 'practice', log: [], weekends: [weekend(54, 0, year)],
    standings: score(marketEntries(market), []),
    career: { role: staff.role, plans: [], terms: { year, supplier, funds } } };
}

export function needsPlan(s: Season) {
  return !!s.career && s.next === 'practice' && s.career.plans.length < s.weekends.length;
}

// Committed plans are a prefix of the calendar. Only the current employer
// can act, and only before the first session of the weekend.
export function lockPlan(s: Season, plan: Plan): Season {
  if (!s.career || !needsPlan(s)) throw Error('Weekend plan locked');
  const career = { ...s.career, plans: [...s.career.plans, plan] };
  decisions(career, s.standings.payments);
  return { ...s, career: structuredClone(career) };
}

export function entrants(s: Season) {
  if (s.tour) return marketEntries(s.tour.market);
  const entries = roster(s.size);
  // Contracts start at Hockenheim and cover the entire season.
  if (s.career?.plans[0]?.supplier === 'mazda') {
    for (const seat of entries) if (seat.organisationId === 'gipfel') {
      seat.model = 'mazda';
      seat.make = 'Mazda';
    }
  }
  return entries;
}

const id = (r: Row) => r.entryId;
const validTime = (r: Row) => r.status === 'finished' && r.timeMs !== null;
export function heatGrids(w: Weekend) {
  const timed = w.qualifying!.filter(validTime).map(id);
  const through = timed.slice(0, 48);
  return { a: through.filter((_, i) => !(i % 2)), b: through.filter((_, i) => i % 2),
    eliminated: w.qualifying!.map(id).filter(key => !through.includes(key)) };
}

export function grid(size: Season['size'], w: Weekend, stage: Stage) {
  if (stage === 'feature') return [...w.automatic!, ...w.transfers!];
  if (stage === 'a' || stage === 'b') return heatGrids(w)[stage];
  return roster(size).map(e => e.entryId);
}

export function official(ids: string[], rows: Row[]) {
  const unseen = new Set(ids);
  for (const r of rows) {
    if (!unseen.delete(r.entryId)) throw Error('Unexpected or duplicate entry');
    if (!['finished', 'retired', 'dsq', 'dns'].includes(r.status) ||
        (r.status === 'finished' && (!Number.isSafeInteger(r.timeMs) || r.timeMs! <= 0)) ||
        (r.status !== 'finished' && r.timeMs !== null) ||
        !Number.isSafeInteger(r.lapsDown ?? 0) || (r.lapsDown ?? 0) < 0 ||
        !Number.isSafeInteger(r.penaltyMs ?? 0) || (r.penaltyMs ?? 0) < 0) throw Error('Invalid session time or status');
  }
  if (unseen.size) throw Error('Incomplete session');
  const distanceRank = (r: Row) => validTime(r) ? r.lapsDown ?? 0 : Infinity;
  const adjusted = (r: Row) => r.timeMs === null ? Infinity : r.timeMs + (r.penaltyMs ?? 0);
  // Equal times retain grid order. Non-finishers keep their engine classification.
  return rows.slice().sort((a, b) => distanceRank(a) - distanceRank(b) || adjusted(a) - adjusted(b) ||
    (validTime(a) ? ids.indexOf(a.entryId) - ids.indexOf(b.entryId) : 0));
}

// Feed official order to eligibility so a lapped finisher cannot gain a place on time.
function heatRow(r: Row, i: number): HeatResult {
  return r.status === 'finished' ? { entryId: r.entryId, status: r.status, timeMs: i + 1 }
    : { entryId: r.entryId, status: r.status };
}

function round(w: Weekend): Round {
  return { id: w.id, qualifying: w.qualifying!.map(id), untimed: w.qualifying!.filter(r => !validTime(r)).map(id),
    a: w.a!, b: w.b!, feature: w.feature! };
}

// One immutable transition at each cut. A repeat delivery cannot advance
// the calendar or pay a second time. Empty sessions never launch the engine.
export function resolve(s: Season, report: Report): Season {
  const prior = s.log.find(r => r.id === report.id && r.stage === report.stage);
  if (prior) {
    if (JSON.stringify(prior) !== JSON.stringify(report)) throw Error('Conflicting session report');
    return s;
  }
  if (needsPlan(s)) throw Error('Confirm the weekend plan first');
  const w = { ...s.weekends.at(-1)! };
  if (!s.next || report.stage !== s.next || report.id !== w.id) throw Error('Out-of-order session');
  const stage = report.stage;
  w[stage] = official(grid(s.size, w, stage), report.rows);
  const weekends = [...s.weekends.slice(0, -1), w];
  const log = [...s.log, report];
  if (stage === 'b') {
    Object.assign(w, selectFeature(heatGrids(w), w.a!.map(heatRow), w.b!.map(heatRow)));
  }
  const result: Season = { ...s, log, weekends, next: stages[stages.indexOf(stage) + 1] ?? null };
  if (stage === 'feature') {
    result.standings = score(entrants(s), weekends.map(round));
    if (s.size === 54 && weekends.length < calendar.length) {
      weekends.push(weekend(s.size, weekends.length, s.tour?.market.season));
      result.next = 'practice';
    }
  } else if (result.next && !grid(s.size, w, result.next).length) {
    // Keep the cancellation in the derived weekend. It is recreated on restore.
    return resolve(result, { id: w.id, stage: result.next, rows: [] });
  }
  return result;
}

export type Save = { version: 1; size: Season['size']; log: Report[] }
  | { version: 2; size: 54; career: Career; log: Report[] }
  | { version: 3; size: 54; tour: Tour; plans: Plan[]; log: Report[] };
export function snapshot(s: Season): Save {
  if (s.tour) return { version: 3, size: 54, tour: s.tour, plans: s.career!.plans, log: s.log };
  return s.career ? { version: 2, size: 54, career: s.career, log: s.log }
    : { version: 1, size: s.size, log: s.log };
}
export function restore(data: Save) {
  if (!Array.isArray(data.log) || data.log.length > 15) throw Error('Unsupported save');
  if (data.version === 1) return data.log.reduce(resolve, newSeason(data.size));
  if ((data.version !== 2 && data.version !== 3) || data.size !== 54 ||
      (data.version === 2 ? !data.career : !data.tour)) throw Error('Unsupported save');
  const plans = data.version === 3 ? data.plans : data.career?.plans;
  if (!Array.isArray(plans)) throw Error('Invalid commitments');
  let s = data.version === 3 ? startYear(data.tour) : startCareer(data.career.role);
  // Rebuild each budget using only prizes already earned at that cut.
  const nextPlan = () => {
    const index = s.career!.plans.length;
    if (needsPlan(s) && index < plans.length) s = lockPlan(s, plans[index]);
  };
  for (const report of data.log) {
    nextPlan();
    s = resolve(s, report);
  }
  nextPlan();
  if (s.tour?.winter && s.next) throw Error('Premature off-season');
  if (s.career!.plans.length !== plans.length) throw Error('Unexpected future plan');
  return s;
}
