// A small made-up world for the owner module's tests: two series a team can own, a junior series,
// six teams, their drivers and staff, free agents and sponsors. It does not use the world's core.
import type { Ctx, Decision, Person, Rng, SeriesDef, StaffRole, World, WorldData } from '../src/universe/types.ts';
import { ownerModule } from '../src/universe/owner/index.ts';

const cycle = (id: string, classId: string, cars: number, carsPerTeam: number) => ({ id, eraId: 'early-00s', name: id, window: { from: 2000, to: 2000 }, notice: 1,
  classes: [{ classId, cars, carsPerTeam }], rounds: 4, pointsId: 'p', race: { laps: 10 } });
const series = (id: string, over: Partial<SeriesDef>): SeriesDef => ({ id, name: id.toUpperCase(), short: id.toUpperCase(), family: id, kind: 'single', discipline: 'open-wheel',
  opens: { from: 2000, to: 2000 }, cycles: [cycle(`${id}-c1`, id, 12, 2)], factoryTeams: true, ownable: true, resultsOnly: false, numberOwner: 'team',
  screen: 'default', runner: 'quick', pool: ['t1'], weeks: { first: 10, last: 40 }, development: 'season', money: { carCost: 20000, prizeFund: 120000 }, ...over });

export const data: WorldData = {
  eras: [{ id: 'early-00s', name: 'Early 2000s', from: 2000 }],
  disciplines: [{ id: 'open-wheel', name: 'Open wheel', related: {} }, { id: 'oval', name: 'Oval', related: { 'open-wheel': 0.6 } }],
  tracks: [{ id: 't1', name: 'Track', region: 'europe', kind: 'road', lapKm: 5 }],
  makes: [{ id: 'alfa', name: 'Alfa', country: 'IT', colour: '#900' }, { id: 'ford', name: 'Ford', country: 'US', colour: '#009' }],
  models: [{ id: 'gp-a', name: 'GP A', makeId: 'alfa', classId: 'gp1' }, { id: 'gp-f', name: 'GP F', makeId: 'ford', classId: 'gp1' },
    { id: 'r5-f', name: 'R500 F', makeId: 'ford', classId: 'r500' }, { id: 'r5-old', name: 'R500 old', makeId: 'alfa', classId: 'r500' }, { id: 'r5-a', name: 'R500 A', makeId: 'alfa', classId: 'r500', evoOf: 'r5-old' }],
  classes: [{ id: 'gp1', name: 'GP1', discipline: 'open-wheel', basePace: 80, driversPerCar: 1, spec: false }, { id: 'r500', name: 'R500', discipline: 'oval', basePace: 85, driversPerCar: 1, spec: false },
    { id: 'gp3', name: 'GP3', discipline: 'open-wheel', basePace: 95, driversPerCar: 1, spec: true }],
  points: [{ id: 'p', race: [10, 6, 4, 3, 2, 1], finishersOnly: true }],
  series: [series('gp1', {}), series('r500', { discipline: 'oval', development: 'part-spec', money: { carCost: 8000, prizeFund: 40000 }, cycles: [cycle('r500-c1', 'r500', 6, 2)] }),
    series('gp3', { kind: 'junior', ownable: false, resultsOnly: true, development: 'spec', money: { carCost: 1500, prizeFund: 5000 } })],
};

/** Random numbers named by their keys, like the core's. */
export function rngOf(seed: number, keys: (string | number)[]): Rng {
  let h = 2166136261 ^ seed;
  for (const c of keys.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
  const next = () => { h += 0x6d2b79f5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  return { next, int: n => Math.floor(next() * n), pick: l => l[Math.floor(next() * l.length)], range: (a, b) => a + (b - a) * next(), normal: (m = 0, sd = 1) => m + sd * (next() + next() + next() - 1.5) * 1.2 };
}
export function ctxFor(w: World): Ctx {
  return { data, rng: (...keys) => rngOf(w.seed, keys),
    news: item => { w.news.push({ ...item, id: `news-${w.news.length + 1}`, date: { ...w.date } }); },
    ask: item => { w.inbox.push({ ...item, id: `inbox-${w.inbox.length + 1}`, date: { ...w.date } }); },
    id: prefix => { w.counters[prefix] = (w.counters[prefix] ?? 0) + 1; return `${prefix}-x${w.counters[prefix]}`; } };
}
/** The door, as the core will offer it: check never changes the world, decide changes a copy. */
export function check(w: World, x: Decision) { const copy = structuredClone(w); return ownerModule.check![x.type](copy, x, ctxFor(copy)); }
export function decide(w: World, x: Decision): World { const copy = structuredClone(w); ownerModule.apply![x.type](copy, x, ctxFor(copy)); copy.revision++; return copy; }

const person = (id: string, roles: StaffRole[], level: number, born = 1974): Person => ({ id, name: id.replace(/-/g, ' '), code: id.slice(0, 3).toUpperCase(), born, country: 'GB', gender: 'm', roles,
  talent: level, peak: 28, ratings: { pace: level, starts: level, racecraft: level, consistency: level, aggression: 50 }, experience: { 'open-wheel': 80, oval: 40 }, skill: roles[0] === 'driver' ? undefined : level });

export function world(mode: 'owner' | 'spectator' = 'owner'): World {
  const w: World = { version: 1, seed: 7, revision: 1, date: { year: 2000, week: 1 }, start: 2000,
    player: { personId: 'you', name: 'You', mode, orgIds: [], stops: {} as World['player']['stops'], follows: [] },
    people: {}, orgs: {}, contracts: {}, partners: {}, deals: {}, entries: {}, series: {}, effects: [], calendar: [], standings: [], races: {},
    history: { seasons: [], transfers: [], crowns: [], races: {}, results: {} }, news: [], inbox: [], phase: 'season', modules: { core: { plan: { opens: {}, cycles: {}, evo: { 'r5-a': 1999 } } } }, counters: {} };
  for (const s of data.series) w.series[s.id] = { id: s.id, opens: 2000, cycleId: s.cycles[0].id, health: 70, entryIds: [] };
  const teams: [string, string, number, number, 'team' | 'factory'][] = [['alfa-works', 'gp1', 85, 60000, 'factory'], ['big', 'gp1', 75, 40000, 'team'], ['mid', 'gp1', 50, 20000, 'team'],
    ['small', 'gp1', 30, 8000, 'team'], ['tiny', 'gp1', 15, 3000, 'team'], ['speedway', 'r500', 55, 12000, 'team'], ['oval-two', 'r500', 35, 6000, 'team'], ['oval-three', 'r500', 25, 4000, 'team']];
  let n = 0;
  for (const [id, sid, rep, cash, kind] of teams) {
    w.orgs[id] = { id, name: id, short: id.slice(0, 3).toUpperCase(), region: 'europe', country: 'GB', colours: ['#111', '#eee'], kind, owner: 'ai', money: cash, reputation: rep, founded: 1990 };
    for (const car of [1, 2]) {
      const eid = `${id}-${car}`, pid = `${id}-driver-${car}`;
      w.entries[eid] = { id: eid, orgId: id, seriesId: sid, classId: sid, car, number: String(++n), makeId: sid === 'gp1' ? 'alfa' : 'ford', modelId: sid === 'gp1' ? 'gp-a' : 'r5-f', status: kind === 'factory' ? 'factory' : 'independent', support: 0, since: 2000, development: 1 };
      w.series[sid].entryIds.push(eid);
      w.people[pid] = person(pid, ['driver'], rep + 10 - car * 4);
      w.contracts[`c-${pid}`] = { id: `c-${pid}`, kind: 'driver', personId: pid, orgId: id, role: 'driver', seriesId: sid, entryId: eid, seat: 1, from: 2000, until: 2001, salary: 500, buyout: 1500 };
    }
  }
  for (const [id, level, born] of [['free-star', 88, 1972], ['free-good', 70, 1975], ['free-kid', 58, 1981], ['free-slow', 45, 1968]] as const) w.people[id] = person(id, ['driver'], level, born);
  for (const [id, role, level] of [['tech-top', 'technical', 90], ['tech-ok', 'technical', 55], ['eng-top', 'engineer', 85], ['eng-ok', 'engineer', 50], ['boss-top', 'principal', 80], ['scout-top', 'scout', 90]] as const) w.people[id] = person(id, [role], level);
  for (let i = 1; i <= 8; i++) w.partners[`sp-${i}`] = { id: `sp-${i}`, kind: 'sponsor', name: `Sponsor ${i}`, size: 1 + (i % 5), active: true };
  for (const sid of ['gp1', 'r500']) for (let r = 1; r <= 4; r++) w.calendar.push({ id: `2000-${sid}-r${r}`, year: 2000, seriesId: sid, round: r, week: 10 + r * 6, trackId: 't1', name: `Round ${r}`, status: 'ahead', crown: sid === 'gp1' && r === 2 ? 'monaco' : sid === 'r500' && r === 3 ? 'indy-500' : undefined });
  return w;
}
/** A career that has taken over the midfield GP1 team. */
export function owned(): World { return decide(world(), { type: 'owner/buy-team', orgId: 'mid' }); }
