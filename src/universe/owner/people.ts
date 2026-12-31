// What people ask for, how willing they are, and how well a team can judge them.
import type { Contract, Ctx, Entry, Id, Person, StaffRole, World, WorldData } from '../types.ts';
import type { MarketRow, Willingness } from './types.ts';
import { areRivals, ownsTeam } from '../stories.ts';
import { TUNE } from './config.ts';
import { age, covers, def, jobOf, mainDrive, money, peek, scaleOf, season, skillOf, staffOf, value } from './state.ts';

/** A stable number from -1 to 1 for a set of keys, without touching the world's random streams. */
export function hash(...keys: (string | number)[]): number {
  let h = 2166136261;
  for (const c of keys.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

export const level = (p: Person, role: StaffRole, discipline?: string) => role === 'driver' ? value(p, discipline) : p.skill ?? 40;

/** The salary a person expects for a season in a series (or for a staff job with this team). */
export function askingSalary(w: World, d: WorldData, p: Person, role: StaffRole, orgId: Id, seriesId?: Id): number {
  const carCost = (seriesId && def(d, seriesId)?.money.carCost) || scaleOf(w, d, orgId);
  if (role === 'driver') {
    const t = TUNE.driver, v = value(p, seriesId ? def(d, seriesId)?.discipline : undefined);
    const share = Math.max(t.least, t.top * Math.max(0, (v - t.floor) / (100 - t.floor)) ** t.curve);
    return Math.max(5, Math.round(carCost * share / 5) * 5);
  }
  const s = Math.max(0, ((p.skill ?? 40) - TUNE.staffFloor) / (100 - TUNE.staffFloor)) ** TUNE.staffCurve;
  return Math.max(5, Math.round(carCost * TUNE.staff[role] * (0.15 + s) / 5) * 5);
}
export const askingYears = (w: World, p: Person) => age(w, p) < 24 ? 3 : age(w, p) > 34 ? 1 : 2;
export const defaultBuyout = (salary: number, years: number) => Math.round(salary * TUNE.buyoutSeasons * years);

export type Terms = { orgId: Id; role: StaffRole; salary: number; years: number; seriesId?: Id; entryId?: Id; renew?: boolean };
export type Stance = { score: number; willing: Willingness; reasons: string[]; current?: Contract; fee: number; from: number; startsNextSeason: boolean };

/** How a person looks at an offer. Pure: the same world and terms always give the same stance. */
export function stance(w: World, d: WorldData, p: Person, t: Terms): Stance {
  const org = w.orgs[t.orgId], year = w.date.year, reasons: string[] = [];
  const current = (t.role === 'driver' ? mainDrive(w, p.id, season(w)) ?? mainDrive(w, p.id, year) : jobOf(w, p.id, season(w)) ?? jobOf(w, p.id, year));
  const elsewhere = current && current.orgId !== t.orgId ? current : undefined;
  const fee = elsewhere ? elsewhere.buyout : 0;
  // A free person starts for the season decisions are for. One under contract sees this season out.
  const from = elsewhere && w.phase === 'season' ? year + 1 : season(w);
  const series = t.seriesId ? def(d, t.seriesId) : undefined;
  const ask = askingSalary(w, d, p, t.role, t.orgId, t.seriesId);
  const lvl = level(p, t.role, series?.discipline);

  let score = 0.5 + hash('mood', p.id, t.orgId, year) * 0.06;
  const pay = Math.max(-0.5, Math.min(0.5, t.salary / ask - 1));
  score += pay * 0.8;
  if (pay <= -0.1) reasons.push(`Wants about ${money(ask)} a season`); else if (pay >= 0.15) reasons.push('Likes the money');
  const standing = (org.reputation - lvl) / 100;
  score += standing * 0.6;
  if (standing < -0.15) reasons.push(`Thinks ${org.short} is below their level`); else if (standing > 0.15) reasons.push(`Sees ${org.short} as a step up`);
  if (t.renew) { score += 0.1; reasons.push('Knows the team'); }
  else if (!current) { score += 0.15; reasons.push('Has no contract'); }
  else if (elsewhere) {
    const theirs = w.orgs[elsewhere.orgId];
    const gap = ((theirs?.reputation ?? 50) - org.reputation) / 100;
    score -= 0.1 + Math.max(0, gap) * 0.4;
    if (areRivals(elsewhere.orgId, org.id, series?.family)) { score -= 0.1; reasons.push(`${org.short} is a rival of their team`); }
    reasons.push(gap > 0.05 ? `Would be leaving a bigger team, ${theirs.short}` : `Under contract at ${theirs?.short ?? 'another team'} until ${elsewhere.until}`);
    if (t.role === 'driver' && series && elsewhere.seriesId) {
      const step = series.money.carCost / (def(d, elsewhere.seriesId)?.money.carCost ?? series.money.carCost);
      if (step > 1.3) { score += 0.12; reasons.push(`${series.short} is a step up`); }
      else if (step < 0.75) { score -= 0.12; reasons.push(`${series.short} is a step down`); }
    }
  }
  if (t.role === 'driver' && series) {
    const xp = p.experience[series.discipline] ?? 0;
    if (xp < 15) { score -= 0.05; reasons.push('New to this kind of racing'); }
  }
  if (t.years >= 4 && age(w, p) < 26 && standing < 0) { score -= 0.06; reasons.push('Does not want to be tied down for long'); }
  if (p.injury) reasons.push('Injured at the moment');
  const owned = ownsTeam(w, p.id);
  if (owned && owned.id !== t.orgId) { score = 0; reasons.unshift(`Owns ${owned.name}`); }
  score = Math.max(0, Math.min(1, score));
  const willing: Willingness = score >= TUNE.keen ? 'keen' : score >= TUNE.accept ? 'open' : score >= TUNE.reluctant ? 'reluctant' : 'no';
  return { score, willing, reasons, current, fee, from, startsNextSeason: from > year && w.phase === 'season' };
}

/** The answer to an offer. Keen people say yes, unwilling ones no, and in between there is some luck. */
export function answers(w: World, p: Person, s: Stance, orgId: Id, ctx: Ctx): { yes: boolean; reason: string } {
  if (s.willing === 'no') return { yes: false, reason: s.reasons[0] ?? 'Not interested' };
  const luck = ctx.rng('owner', 'answer', p.id, orgId, w.date.year, w.date.week).range(-TUNE.luck, TUNE.luck);
  const yes = s.willing === 'keen' || s.score + luck >= TUNE.accept;
  return { yes, reason: yes ? (s.reasons.find(r => /Likes|step up|no contract|Knows/.test(r)) ?? 'Happy with the offer') : (s.reasons.find(r => /Wants|below|leaving|rival|step down|tied|New to/.test(r)) ?? 'Chose to stay where they are') };
}
/** Weeks to wait before the same person hears from the same team again, or 0. */
export function askedLately(w: World, orgId: Id, personId: Id): number {
  const last = peek(w).answers.find(a => a.orgId === orgId && a.personId === personId && !a.accepted);
  if (!last) return 0;
  const gone = (w.date.year - last.date.year) * 52 + w.date.week - last.date.week;
  return Math.max(0, TUNE.askAgainWeeks - gone);
}

/** What the team's scout makes of a person: a range that holds the truth, tighter with a better scout. */
export function scouted(w: World, orgId: Id, p: Person, role: StaffRole, discipline?: string): { low: number; high: number } {
  const truth = Math.round(level(p, role, discipline));
  const own = Object.values(w.contracts).some(c => c.personId === p.id && c.orgId === orgId && covers(c, w.date.year));
  if (own) return { low: truth, high: truth };
  const skill = skillOf(w, staffOf(w, orgId, 'scout', w.date.year));
  const half = skill === undefined ? TUNE.scout.blind : Math.max(TUNE.scout.best, TUNE.scout.blind - skill * 0.1);
  const centre = truth + hash('scout', p.id, orgId) * half * 0.7;
  return { low: Math.max(0, Math.round(centre - half)), high: Math.min(100, Math.round(centre + half)) };
}

/** Does this driver fit a special entry (women only, juniors only, one country)? */
export function fitsRule(w: World, p: Person, e: Entry): string | null {
  if (!e.rule) return null;
  if (e.rule === 'women') return p.gender === 'f' ? null : 'This car is for women drivers only';
  if (e.rule === 'juniors') return age(w, p) <= 23 ? null : 'This car is for drivers of 23 and under';
  return p.country === e.rule.country ? null : `This car is for drivers from ${e.rule.country} only`;
}

export function rowFor(w: World, d: WorldData, orgId: Id, p: Person, role: StaffRole, entry?: Entry): MarketRow {
  const seriesId = entry?.seriesId, series = seriesId ? def(d, seriesId) : undefined;
  const salary = askingSalary(w, d, p, role, orgId, seriesId), years = askingYears(w, p);
  const s = stance(w, d, p, { orgId, role, salary, years, seriesId, entryId: entry?.id });
  const c = s.current, yours = c?.orgId === orgId;
  const wait = askedLately(w, orgId, p.id);
  return {
    personId: p.id, role, age: age(w, p), rating: scouted(w, orgId, p, role, series?.discipline),
    status: !c ? 'free' : yours ? 'yours' : c.until <= w.date.year && w.phase === 'season' ? 'expiring' : 'contracted',
    contractId: c?.id, orgId: c?.orgId, until: c?.until,
    asking: { salary, years, buyout: defaultBuyout(salary, years) },
    fee: yours ? 0 : s.fee, startsNextSeason: s.startsNextSeason,
    willing: s.willing, score: s.score,
    reasons: wait ? [`Said no ${TUNE.askAgainWeeks - wait || 'under a'} week${TUNE.askAgainWeeks - wait === 1 ? '' : 's'} ago; ask again in ${wait}`, ...s.reasons] : s.reasons,
  };
}
