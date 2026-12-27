import {
  DEFAULT_MARKET, OIL_TYPES, marketProblems, partnerProblems, startOffSeason, stepOffSeason,
  type MarketConfig, type MarketDecision, type MarketNews, type MarketState, type MarketTeam,
} from 'race-manager-3d-engine/market';
import { makes as catalogue, models } from '../race/catalogue.ts';
import type { Role } from './career.ts';
import { roster, type Seat } from './roster.ts';

export const config: MarketConfig = {
  ...DEFAULT_MARKET,
  effects: { pace: true, reliability: false, fuel: false },
  deals: { ...DEFAULT_MARKET.deals, seasons: { min: 1, max: 1 } },
  oil: { ...DEFAULT_MARKET.oil, maxSeasons: 1 },
  salary: { min: 2, max: 14 },
};

const works = 'bmw-works-racing';
const grid = roster(54);
const initial = [...new Set(grid.map(e => e.model))];
const makes = new Map(Object.entries(catalogue));
const suppliers = [...initial, ...models.filter(id => !initial.includes(id))].map((id, i) => ({
  id, carLevel: 78 + i % 9, support: 65 + i % 8, price: id === 'bmw' ? 24 : id === 'mazda' ? 12 : 12 + i % 8,
  customerSlots: id === 'bmw' || id === 'mazda' ? 12 : 2,
}));
const reserves: [string, string, number][] = [
  ['Samira Vale', 'VAL', 84], ['Daniel Jin', 'JIN', 79], ['Lewis Tan', 'TAN', 83],
  ['Ines Rocha', 'ROC', 86], ['Remy Petit', 'PET', 80], ['Marko Kovac', 'KOV', 87],
  ['Rei Akiyama', 'AKI', 81], ['Gwen Bell', 'BEL', 85],
];
const people = new Map(grid.map(({ driver: d }) => [d.id, {
  id: d.id, name: d.name, code: d.code, ratings: d.ratings,
}]));
for (const [name, code, pace] of reserves) {
  const id = 'driver-' + code.toLowerCase();
  people.set(id, { id, name, code, ratings: { pace, starts: 83, aggression: 65, racecraft: 80, consistency: 86 } });
}
export const driverName = (id: string) => people.get(id)?.name ?? id;

export function createMarket(seed: number, funds: number, supplier: 'bmw' | 'mazda' = 'bmw'): MarketState {
  const state: MarketState = {
    version: 1, seed, season: 1, teams: [], contracts: [], standings: [], moves: [], inSeason: null, offSeason: null,
    manufacturers: structuredClone(suppliers.slice(0, initial.length)),
    oilPartners: [
      { id: 'Aster', type: 'budget', cash: 6 }, { id: 'Arc', type: 'power', cash: 7 },
      { id: 'Paceway', type: 'budget', cash: 5 }, { id: 'Cobalt', type: 'power', cash: 6 },
    ],
    drivers: [...people.values()].map(({ id, ratings }, i) => ({
      id, overall: ratings.pace, age: i < grid.length ? 22 + i % 10 : 20,
      region: 'world', loyalty: 55 + i % 30, ambition: 45 + i % 35, backing: 0,
      brandTies: grid[i] ? { [grid[i].model]: 50 } : {},
    })),
  };
  for (const e of grid) {
    const id = e.organisationId;
    let team = state.teams.find(t => t.id === id);
    if (!team) {
      const manufacturer = id === 'gipfel' ? supplier : e.model;
      team = {
        id, kind: e.independent ? 'customer' : 'factory', manufacturer, manufacturerUntil: 1,
        setupKnowledge: 1, brandHistory: {}, money: funds, oil: { partner: 'Aster', until: 1 }, tyre: 'control',
        region: 'world', boss: { patience: 60, loyalty: 70 }, seats: [],
      };
      state.teams.push(team);
    }
    team.seats.push({ id: e.seatId, driver: e.driver.id });
    // Koch is on loan from BMW only in the BMW start. Her deal runs into year two.
    const loan = id === 'gipfel' && supplier === 'bmw' && e.driver.number === 54;
    const salary = e.driver.ratings.pace - 76;
    state.contracts.push({
      driver: e.driver.id, from: 1, until: loan || e.driver.number % 3 === 0 ? 2 : 1,
      salary, buyout: salary * config.buyout, status: 'equal',
      ...(loan || !e.independent
        ? { holder: { type: 'manufacturer' as const, id: team.manufacturer }, placedAt: id }
        : { holder: { type: 'team' as const, id } }),
    });
  }
  auditMarket(state);
  return state;
}

export function auditMarket(s: MarketState) {
  if (s.offSeason || !Number.isSafeInteger(s.seed) || !Number.isSafeInteger(s.season) || s.season < 1 ||
      s.teams.length !== 22 || s.contracts.length !== grid.length) throw Error('Incomplete C1 market');
  const issues = [...marketProblems(s), ...partnerProblems(s, config)];
  if (issues.length) throw Error(issues.join(', '));
  for (const t of s.teams) {
    const expected = grid.filter(e => e.organisationId === t.id);
    if (!Number.isFinite(t.money) || t.money < 0 || !Number.isFinite(t.setupKnowledge) || t.setupKnowledge < 0 ||
        t.setupKnowledge > 1 || t.tyre !== 'control' || !makes.has(t.manufacturer) ||
        !s.manufacturers.some(m => m.id === t.manufacturer) ||
        !expected.length || expected.length !== t.seats.length || expected.some(e =>
          t.kind !== (e.independent ? 'customer' : 'factory') || !t.seats.some(x => x.id === e.seatId) ||
          (!e.independent && t.manufacturer !== e.model)))
      throw Error('Invalid C1 team, supplier or funds at ' + t.id);
  }
  for (const c of s.contracts) {
    if (!people.has(c.driver) || !Number.isFinite(c.salary) || c.salary < 0 ||
        !Number.isInteger(c.from) || !Number.isInteger(c.until)) throw Error('Invalid C1 contract');
  }
}

// Seat numbers and liveries never move. People retain their own identity and skills.
export function marketEntries(s: MarketState): Seat[] {
  auditMarket(s);
  return roster(54).map(e => {
    const t = s.teams.find(t => t.id === e.organisationId)!;
    const person = people.get(t.seats.find(x => x.id === e.seatId)!.driver!)!;
    return { ...e, seasonId: 'c1-test-' + String(s.season).padStart(2, '0'),
      model: t.manufacturer, make: makes.get(t.manufacturer)!,
      driver: { ...person, ratings: { ...person.ratings }, team: t.id, number: e.driver.number } };
  });
}

export function beginMarket(s: MarketState, orderedTeams: string[]): MarketState {
  auditMarket(s);
  return startOffSeason({ ...s, standings: [orderedTeams] }, config);
}

type Option = { label: string; decision: MarketDecision };
const number = (seat: string) => '#' + grid.find(e => e.seatId === seat)!.driver.number;

function offers(s: MarketState, t: MarketTeam): Option[] {
  const off = s.offSeason!;
  const free = s.drivers.filter(d => !s.contracts.some(c => c.driver === d.id))
    .sort((a, b) => b.overall - a.overall || (a.id < b.id ? -1 : 1));
  const options: Option[] = [];
  for (const seat of t.seats.filter(x => !x.driver)) {
    const candidates = off.phase === 'retain' ? free.filter(d => off.from[d.id] === seat.id) : free.slice(0, 5);
    for (const d of candidates) {
      const salary = d.overall - 75;
      const decision: MarketDecision = { type: 'offer', seat: seat.id, driver: d.id, salary, seasons: 1, status: 'equal' };
      if (t.money >= salary) options.push({
        label: number(seat.id) + ' · Offer ' + driverName(d.id) + ' ' + salary + ' for one year', decision,
      });
    }
    options.push({ label: number(seat.id) + ' · Pass this round', decision: { type: 'no-offer', seat: seat.id } });
  }
  return options;
}

export function marketOptions(s: MarketState, role: Role): Option[] {
  const phase = s.offSeason?.phase;
  if (role === 'manufacturer' && phase === 'place') {
    return s.teams.filter(t => t.manufacturer === 'bmw').flatMap(t =>
      t.seats.filter(x => !x.driver).map(x => ({
        label: 'Exclude ' + number(x.id) + ' from BMW placements',
        decision: { type: 'no-offer' as const, seat: x.id },
      })));
  }
  if (role !== 'factory' && role !== 'independent') return [];
  const t = s.teams.find(t => t.id === (role === 'factory' ? works : 'gipfel'))!;
  if (phase === 'manufacturers' && t.kind === 'customer' && t.manufacturerUntil <= s.season) {
    return suppliers.filter(m => m.id === t.manufacturer || m.price <= t.money).map(m => ({
        label: (m.id === t.manufacturer ? 'Renew ' : 'Switch to ') + makes.get(m.id) + ' · ' + m.price + ' for one year',
        decision: { type: 'manufacturer', team: t.id, manufacturer: m.id, seasons: 1 },
      }));
  }
  if (phase === 'partners' && t.oil.until <= s.season) {
    return s.oilPartners.map(p => ({
      label: p.id + ' · ' + (p.cash * OIL_TYPES[p.type].cash * t.seats.length).toFixed(1) + ' income' +
        (p.type === 'power' ? ' · +0.15% pace' : ''),
      decision: { type: 'partner', team: t.id, partner: p.id, seasons: 1 },
    }));
  }
  return phase === 'retain' || phase === 'bid' ? offers(s, t) : [];
}

export function advanceMarket(s: MarketState, role: Role, decision?: MarketDecision):
    { state: MarketState; news: MarketNews[] } {
  const choices: MarketDecision[] = [];
  if (decision !== undefined) {
    const choice = marketOptions(s, role).find(o => JSON.stringify(o.decision) === JSON.stringify(decision));
    if (!choice) throw Error('Unavailable market option or no authority');
    choices.push(choice.decision);
  } else if (s.offSeason?.phase === 'manufacturers') {
    // Gipfel's standing instruction is to renew. Other customers use the engine's bidding.
    const team = s.teams.find(t => t.id === 'gipfel')!;
    choices.push({ type: 'manufacturer', team: team.id, manufacturer: team.manufacturer, seasons: 1 });
  }
  // Invite an unrepresented supplier only on explicit selection, keeping
  // old seeded seasons unchanged. A signed supplier has capacity for Gipfel
  // even when the other eleven independents also bid for that marque.
  const deal = choices[0];
  if (deal?.type === 'manufacturer') {
    const offer = suppliers.find(m => m.id === deal.manufacturer)!;
    const present = s.manufacturers.some(m => m.id === offer.id);
    const list = present ? s.manufacturers : [...s.manufacturers, offer];
    s = { ...s, manufacturers: list.map(m => m.id === offer.id ? { ...m, customerSlots: 12 } : m) };
  }
  const { state, news, rejected } = stepOffSeason(s, choices, config);
  if (rejected.length) throw Error('Market decision rejected · ' + rejected[0].reason);
  if (!state.offSeason) auditMarket(state);
  return { state, news };
}
