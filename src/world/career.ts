import type { Make } from '../race/catalogue.ts';
import type { Payment } from './scoring.ts';

export type Role = 'factory' | 'independent' | 'manufacturer' | 'spectator';
export const tyreSeats = { factory: [1, 2, 3], independent: [54, 55], manufacturer: [], spectator: [] } as const;
// The same three pace/stop combinations already used by the feature crews.
export const tyrePlans = { early: 0, late: 1, save: 2 } as const;
type TyreChoice = keyof typeof tyrePlans;
type Tyres = Partial<Record<`tyre${typeof tyreSeats[Role][number]}`, TyreChoice>>;
type Spending = {
  factory?: 'split' | 'back' | 'request';
  supplier?: 'bmw' | 'mazda';
  customer?: 'base' | 'coach';
  support?: 'works' | 'gipfel' | 'none';
};
export type Plan = Spending & Tyres;

export function tyreFor(plan: Tyres, number: number) {
  return plan[`tyre${number}` as keyof Tyres];
}

export type Career = { role: Role; plans: Plan[]; terms?: {
  year: number; supplier: Make; funds: Funds;
} };
export type Funds = Record<Exclude<Role, 'spectator'>, number>;
export type Decision = Omit<Required<Spending>, 'supplier'> & Tyres & {
  supplier: Make;
  before: Funds; cost: Funds; income: Funds; after: Funds; reasons: string[];
};

// Provisional season reserves and prices in trial units.
export const opening = Object.freeze({ factory: 300, independent: 600, manufacturer: 300 });
export const prices = Object.freeze({
  split: 0, back: 80, request: 40, bmw: 360, mazda: 180, base: 0, coach: 100,
  works: 120, gipfel: 120, none: 0,
});
const tracks = ['hockenheim', 'fuji', 'spa'];
const permissions: Record<Role, string[]> = {
  factory: ['factory'], independent: ['supplier', 'customer'], manufacturer: ['support'], spectator: [],
};
const options: Record<keyof Spending, string[]> = {
  factory: ['split', 'back', 'request'], supplier: ['bmw', 'mazda'],
  customer: ['base', 'coach'], support: ['works', 'gipfel', 'none'],
};

function checkPlan(role: Role, plan: Plan, round: number, multiYear: boolean) {
  if (!plan || Object.getPrototypeOf(plan) !== Object.prototype) throw Error('Invalid weekend plan');
  for (const [key, value] of Object.entries(plan)) {
    if (multiYear && tyreSeats[role].some(n => key === 'tyre' + n)) {
      if (typeof value !== 'string' || !Object.hasOwn(tyrePlans, value)) throw Error('Invalid tyre plan');
      continue;
    }
    if (!permissions[role].includes(key)) throw Error('No authority over ' + key);
    if (key === 'supplier' && round > 0) throw Error('Supplier locked for the season');
    if (!options[key as keyof Spending].includes(value)) throw Error('Invalid choice for ' + key);
  }
}

// Scoring supplies the official payments. Group first so rounding happens once per team.
function incomeFor(round: number, payments: Payment[], year?: number): Funds {
  const seen = new Set<string>();
  let works = 0, gipfel = 0;
  for (const p of payments) {
    if (p.roundId !== 'c1-trial-54-' + tracks[round] + (year ? '-y' + year : '')) continue;
    if (seen.has(p.entryId)) throw Error('Duplicate prize payment');
    if (!Number.isSafeInteger(p.amount) || p.amount < 0) throw Error('Invalid prize payment');
    seen.add(p.entryId);
    if (/^c1-test-bmw-works-racing-seat-[123]$/.test(p.entryId)) works += p.amount;
    if (/^c1-test-gipfel-seat-[12]$/.test(p.entryId)) gipfel += p.amount;
  }
  return { factory: Math.floor(works / 20), independent: Math.floor(gipfel / 20), manufacturer: 0 };
}

// Replay decisions against the opening balance for each weekend. A future prize
// cannot fund an earlier order. Omitted instructions always go to the same AI.
export function decisions(c: Career, payments: Payment[]): Decision[] {
  if (!c || typeof c.role !== 'string' || !Object.hasOwn(permissions, c.role) ||
      !Array.isArray(c.plans) || c.plans.length > tracks.length) throw Error('Invalid career');
  const history: Decision[] = [];
  for (const [round, plan] of c.plans.entries()) {
    checkPlan(c.role, plan, round, !!c.terms);
    if (c.terms && plan.supplier) throw Error('Supplier changes are off-season only');
    const before = { ...(history.at(-1)?.after ?? c.terms?.funds ?? opening) };
    const factory = plan.factory ?? 'split';
    const supplier = c.terms?.supplier ?? history[0]?.supplier ?? plan.supplier ?? 'bmw';
    const fee = !c.terms && round === 0 ? prices[plan.supplier ?? 'bmw'] : 0;
    // The long career reserves an extra season's supplier and payroll costs.
    const canCoach = before.independent - fee >= (tracks.length - round) * prices.coach + (c.terms ? 180 : 0);
    const customer = plan.customer ?? (canCoach ? 'coach' : 'base');
    if (factory === 'request' && before.manufacturer < prices.works)
      throw Error('BMW has no support package left. Choose a different works plan.');
    const preferred = factory === 'request' || supplier !== 'bmw' ? 'works' : 'gipfel';
    const support = plan.support ?? (before.manufacturer >= prices[preferred] ? preferred : 'none');
    if (supplier !== 'bmw' && support === 'gipfel') throw Error('Gipfel needs a BMW contract for support');
    const cost = { factory: prices[factory], independent: fee + prices[customer], manufacturer: prices[support] };
    const income = incomeFor(round, payments, c.terms?.year);
    const after = { ...before };
    for (const account of ['factory', 'independent', 'manufacturer'] as const) {
      if (cost[account] > before[account]) throw Error('Insufficient ' + account + ' budget');
      after[account] += income[account] - cost[account];
    }
    const reasons = [
      plan.factory ? 'Player chose the works plan.' : c.terms && c.role === 'factory' && tyreSeats.factory.some(n => tyreFor(plan, n))
        ? 'Works AI keeps the preparation budget in reserve.' : 'Works AI splits the three strategies to spread risk.',
      round || c.terms ? 'Gipfel keeps its season supplier.' : plan.supplier ? 'Player signed the supplier deal.' :
        'Gipfel AI signs BMW for access to engineering support.',
      plan.customer ? 'Player set driver spending.' : canCoach ?
        'Gipfel AI can afford coaching through Spa.' : 'Gipfel AI keeps a reserve for later rounds.',
      plan.support ? 'Player set the BMW allocation.' : support === 'none' ?
        'BMW AI has insufficient funds for another allocation.' : support === 'gipfel' ?
        (c.terms ? 'BMW AI backs its customer team.' : 'BMW AI backs Mia Koch on pace.') : factory === 'request' ?
        'BMW AI honours the works request.' : 'BMW AI supports its only eligible team.',
    ];
    history.push({ factory, supplier, customer, support, before, cost, income, after, reasons, ...plan });
  }
  return history;
}
