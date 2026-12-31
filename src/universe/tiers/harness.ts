// A small stand-in for the world's core, so the tiers module can be tested and measured on
// its own: a sample world, a season that is nothing but tables, and the winter weeks in the
// core's order (48 season end, 49 people, 50 winter hooks, 52 rollover).
// The real career runs through ../api.ts; nothing in the game imports this file.
import type { Ctx, Entry, Id, Org, Person, RegionId, Rng, SeasonRecord, SeasonSummary, SeriesDef, StandingRow, World, WorldData, WorldModule } from '../types.ts';
import { effectsOn } from '../effects.ts';
import { addEntry, addOrg, driversPerCar, makesFor, signDriver } from './build.ts';
import { driverValue, salaryFor } from './hiring.ts';
import { activeIn, alive, carCost, cycleOf, entriesIn, entriesOf } from './util.ts';

// ── random numbers named by keys, as the core hands them out ──
function hash(text: string): number { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function stream(seed: number, keys: (string | number)[]): Rng {
  let a = hash(`${seed}|${keys.join('|')}`) || 1;
  const next = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const rng: Rng = {
    next, int: n => Math.floor(next() * n), pick: list => list[Math.floor(next() * list.length)]!,
    range: (x, y) => x + next() * (y - x),
    normal: (mean = 0, sd = 1) => mean + sd * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
  };
  return rng;
}
export function ctxFor(world: World, data: WorldData): Ctx {
  return {
    data,
    rng: (...keys) => stream(world.seed, keys),
    news: item => { world.news.push({ ...item, id: `news-${world.counters.news = (world.counters.news ?? 0) + 1}`, date: { ...world.date } }); },
    ask: item => { world.inbox.push({ ...item, id: `inbox-${world.counters.inbox = (world.counters.inbox ?? 0) + 1}`, date: { ...world.date } }); },
    id: prefix => `${prefix}-${world.counters[prefix] = (world.counters[prefix] ?? 0) + 1}`,
  };
}

// ── sample data: an endurance family with tiers, and two single series ──
const cycle = (id: Id, classes: SeriesDef['cycles'][number]['classes'], rounds: number) =>
  [{ id, eraId: 'early-2000s', name: id, window: { from: 1990, to: 1990 }, notice: 1, classes, rounds, pointsId: 'std', race: { minutes: 15 } }];
const money = (carCost: number) => ({ carCost, prizeFund: carCost * 4 });
const base = { development: 'winter' as const, opens: { from: 1990, to: 1990 }, ownable: true, resultsOnly: false, screen: 'default', runner: 'quick', pool: [], weeks: { first: 10, last: 44 } };
const regional = (id: Id, name: string, region: RegionId): SeriesDef => ({
  ...base, id, name, short: id.toUpperCase(), family: 'endurance', kind: 'regional', region, discipline: 'endurance', factoryTeams: true, numberOwner: 'team', money: money(3500),
  cycles: cycle(`${id}-1`, [{ classId: 'lmp900', cars: 8, carsPerTeam: 2 }, { classId: 'gt1', cars: 16, carsPerTeam: 2 }], 8),
});
export const SAMPLE: WorldData = {
  eras: [{ id: 'early-2000s', name: 'Early 2000s', from: 2000 }],
  disciplines: [
    { id: 'endurance', name: 'Endurance', related: { 'single-seater': 0.6, oval: 0.3 } },
    { id: 'single-seater', name: 'Single seaters', related: { endurance: 0.6, oval: 0.4 } },
    { id: 'oval', name: 'Stock cars', related: { endurance: 0.3, 'single-seater': 0.4 } },
  ],
  tracks: [],
  makes: ['Audi:DE', 'Bentley:GB', 'Cadillac:US', 'Panoz:US', 'Toyota:JP', 'Nissan:JP', 'Porsche:DE', 'Ferrari:IT', 'Maserati:IT', 'Ford:US', 'Dodge:US', 'Lister:GB', 'Chevrolet:US', 'Saleen:US']
    .map(x => { const [name, country] = x.split(':') as [string, string]; return { id: name.toLowerCase(), name, country, colour: '#888888' }; }),
  models: [
    ...['audi', 'bentley', 'cadillac', 'panoz', 'toyota', 'nissan', 'porsche'].map(m => ({ id: `${m}-lmp900`, name: `${m} LMP900`, makeId: m, classId: 'lmp900' })),
    ...['porsche', 'ferrari', 'maserati', 'ford', 'dodge', 'lister', 'nissan', 'saleen'].map(m => ({ id: `${m}-gt1`, name: `${m} GT1`, makeId: m, classId: 'gt1' })),
    ...['ferrari', 'toyota', 'ford', 'audi', 'porsche'].map(m => ({ id: `${m}-gp1`, name: `${m} GP1`, makeId: m, classId: 'gp1' })),
    ...['ford', 'dodge', 'chevrolet', 'toyota'].map(m => ({ id: `${m}-stock`, name: `${m} stock car`, makeId: m, classId: 'stock' })),
  ],
  classes: [
    { id: 'lmp900', name: 'LMP900', discipline: 'endurance', basePace: 100, driversPerCar: 2, spec: false },
    { id: 'gt1', name: 'GT1', discipline: 'endurance', basePace: 112, driversPerCar: 2, spec: false },
    { id: 'gp1', name: 'GP1', discipline: 'single-seater', basePace: 80, driversPerCar: 1, spec: false },
    { id: 'stock', name: 'Stock car', discipline: 'oval', basePace: 120, driversPerCar: 1, spec: true },
  ],
  points: [{ id: 'std', race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], finishersOnly: true }],
  series: [
    { ...base, id: 'wec', name: 'World Endurance', short: 'WEC', family: 'endurance', kind: 'world', discipline: 'endurance', factoryTeams: true, numberOwner: 'team',
      feeders: ['elms', 'alms', 'aplms'], relegated: 3, money: money(9000),
      cycles: cycle('wec-1', [{ classId: 'lmp900', cars: 14, carsPerTeam: 2 }, { classId: 'gt1', cars: 20, carsPerTeam: 2 }], 8) },
    regional('elms', 'European Endurance', 'europe'), regional('alms', 'American Endurance', 'americas'), regional('aplms', 'Asia-Pacific Endurance', 'asia-pacific'),
    { ...base, id: 'gp1', name: 'GP1', short: 'GP1', family: 'gp1', kind: 'single', discipline: 'single-seater', factoryTeams: true, numberOwner: 'driver', money: money(7000),
      cycles: cycle('gp1-1', [{ classId: 'gp1', cars: 22, carsPerTeam: 2 }], 18) },
    { ...base, id: 'stock', name: 'Stock cars', short: 'STK', family: 'stock', kind: 'single', discipline: 'oval', factoryTeams: false, numberOwner: 'team', money: money(7000),
      cycles: cycle('stock-1', [{ classId: 'stock', cars: 36, carsPerTeam: 4 }], 22) },
  ],
};

const REGIONS: RegionId[] = ['europe', 'americas', 'asia-pacific'];
const FIRST = ['Mika', 'Luca', 'Tom', 'Ayumi', 'Carlos', 'Sophie', 'Dane', 'Ines', 'Kofi', 'Nate', 'Yuki', 'Ravi', 'Marta', 'Jonas', 'Elio', 'Tess'];
const LAST = ['Varga', 'Okafor', 'Lindqvist', 'Moreau', 'Tanaka', 'Reyes', 'Haldane', 'Novak', 'Brandt', 'Castell', 'Ueda', 'Mbeki', 'Rossi', 'Keane', 'Dufour', 'Sato', 'Whitlock', 'Araya'];

function rate(p: Person, year: number) {
  const age = year - p.born, off = age < p.peak ? (p.peak - age) * 1.6 : (age - p.peak) * 1.3;
  const v = Math.max(25, Math.min(99, p.talent - off));
  p.ratings = { pace: v, starts: v - 2, racecraft: Math.min(99, v + (age - 24) * 0.4), consistency: Math.min(99, v + (age - 26) * 0.5), aggression: 50 };
}
export function addDriver(world: World, ctx: Ctx, year: number, rookie: boolean): Person {
  const id = ctx.id('person'), rng = ctx.rng('harness', 'person', id);
  const p: Person = {
    id, name: `${rng.pick(FIRST)} ${rng.pick(LAST)}`, code: id.slice(-3), born: year - (rookie ? 17 + rng.int(5) : 19 + rng.int(18)), country: rng.pick(['GB', 'DE', 'US', 'JP', 'BR', 'FR', 'IT', 'AU']),
    gender: rng.next() < 0.2 ? 'f' : 'm', roles: ['driver'], talent: Math.round(Math.max(45, Math.min(97, rng.normal(72, 9)))), peak: 27 + rng.int(5),
    ratings: { pace: 0, starts: 0, racecraft: 0, consistency: 0, aggression: 50 }, experience: {},
  };
  rate(p, year);
  world.people[id] = p;
  return p;
}

/** A world in the winter before its first season, with every seat filled. */
export function sampleWorld(seed: number, data: WorldData = SAMPLE, start = 2000): World {
  const world: World = {
    version: 1, seed, revision: 0, date: { year: start - 1, week: 50 }, start,
    player: { personId: 'player', name: 'Player', mode: 'spectator', orgIds: [], follows: [],
      stops: { 'my-race': true, 'crown-jewel': false, 'contract-expiring': false, offer: false, injury: false, 'rule-change': false, 'season-end': true, 'money-low': false, promotion: true } },
    people: {}, orgs: {}, contracts: {}, partners: {}, deals: {}, entries: {}, series: {}, effects: [], calendar: [], standings: [], races: {},
    history: { seasons: [], transfers: [], crowns: [], races: {}, results: {} }, news: [], inbox: [], phase: 'winter', modules: { core: { plan: { opens: {}, cycles: {}, evo: {} } } }, counters: {},
  };
  const ctx = ctxFor(world, data);
  for (const def of data.series) world.series[def.id] = { id: def.id, opens: start, cycleId: def.cycles[0]!.id, health: 65, entryIds: [] };
  const rng = ctx.rng('harness', 'create');
  for (const def of data.series) {
    for (const spec of def.cycles[0]!.classes) {
      const makes = makesFor(world, data, spec.classId, start);
      const target = Math.round(spec.cars * (def.kind === 'regional' ? 0.8 : 0.93));
      // Factories first in the worlds and the single series, then independents.
      for (const makeId of makes) {
        if (!def.factoryTeams || def.kind === 'regional' || entriesIn(world, def.id, spec.classId).length + spec.carsPerTeam > target * 0.6) continue;
        const make = data.makes.find(m => m.id === makeId)!;
        const org = Object.values(world.orgs).find(o => o.kind === 'factory' && o.makeId === makeId)
          ?? addOrg(world, ctx, { name: `${make.name} Works`, region: make.country === 'US' ? 'americas' : make.country === 'JP' ? 'asia-pacific' : 'europe', country: make.country, kind: 'factory', makeId, money: 30000, reputation: 70 + rng.int(20) });
        for (let i = 0; i < spec.carsPerTeam; i++) addEntry(world, ctx, { orgId: org.id, seriesId: def.id, classId: spec.classId, makeId, status: 'factory' });
      }
      for (let guard = 0; entriesIn(world, def.id, spec.classId).length < target && guard < 80; guard++) {
        const n = Math.min(target - entriesIn(world, def.id, spec.classId).length, rng.next() < 0.5 ? 1 : spec.carsPerTeam);
        const level = def.kind === 'regional' ? 42 : 62;
        const org = addOrg(world, ctx, { region: def.region ?? rng.pick(REGIONS), kind: 'team', money: n * carCost(def) * rng.range(0.6, 2.2), reputation: level + rng.int(22) - 8 });
        const makeId = rng.pick(makes);
        for (let i = 0; i < n; i++) addEntry(world, ctx, { orgId: org.id, seriesId: def.id, classId: spec.classId, makeId, status: 'independent' });
      }
    }
  }
  for (const o of Object.values(world.orgs)) o.founded = start - 1 - rng.int(20);
  // Drivers: every seat and a third more on the market, the best in the best teams.
  const seats = Object.values(world.entries).flatMap(e => Array.from({ length: driversPerCar(data, e.classId) }, (_, s) => ({ e, s: s + 1 })))
    .sort((a, b) => world.orgs[b.e.orgId]!.reputation - world.orgs[a.e.orgId]!.reputation || (a.e.id < b.e.id ? -1 : 1));
  const drivers = Array.from({ length: Math.ceil(seats.length * 1.33) }, () => addDriver(world, ctx, start, false))
    .sort((a, b) => b.ratings.pace - a.ratings.pace + rng.range(-8, 8));
  seats.forEach(({ e, s }, i) => {
    const p = drivers[i]!, def = data.series.find(d => d.id === e.seriesId)!;
    p.experience[def.discipline] = 30 + rng.int(60);
    signDriver(world, ctx, { personId: p.id, entryId: e.id, seat: s, years: 1 + rng.int(3), salary: salaryFor(driverValue(p, def.discipline), carCost(def)), kind: 'signed' });
  });
  world.history.transfers = [];
  return world;
}

/** Give the player a team that exists, for tests. */
export function takeOver(world: World, orgId: Id) {
  world.orgs[orgId]!.owner = 'player'; world.player.mode = 'owner'; world.player.orgIds.push(orgId);
}

// ── a season as tables only ──
function strength(world: World, data: WorldData, e: Entry, year: number, discipline: string): number {
  const drivers = Object.values(world.contracts).filter(c => c.kind === 'driver' && c.entryId === e.id && activeIn(c, year)).map(c => world.people[c.personId]!);
  const skill = drivers.length ? drivers.reduce((n, p) => n + driverValue(p, discipline), 0) / drivers.length : 40;
  const car = effectsOn(world, { kind: 'entry', id: e.id }, 'pace');
  // How good this year's car turned out is a draw per team and season: nobody builds the best car every year.
  const car2 = stream(world.seed, ['harness', 'car', year, e.orgId, e.classId]).normal(0, 5);
  return 0.6 * skill + 0.3 * world.orgs[e.orgId]!.reputation + car2 + (car.mul - 1) * 1500 + (e.status === 'factory' ? 3 : e.support);
}
function playSeason(world: World, data: WorldData, year: number): SeasonRecord[] {
  const out: SeasonRecord[] = [];
  for (const def of data.series) {
    const cyc = cycleOf(world, data, def.id);
    if (!cyc) continue;
    const table = data.points.find(p => p.id === cyc.pointsId)!.race;
    for (const spec of cyc.classes) {
      const cars = entriesIn(world, def.id, spec.classId);
      const rng = stream(world.seed, ['harness', 'season', year, def.id, spec.classId]);
      const form = new Map(cars.map(e => [e.id, strength(world, data, e, year, def.discipline) + rng.normal(0, 3)]));
      const rows = new Map<Id, StandingRow>();
      const row = (id: Id) => rows.get(id) ?? rows.set(id, { id, points: 0, wins: 0, podiums: 0, poles: 0, starts: 0, best: 99, places: [] }).get(id)!;
      for (const e of cars) row(e.orgId);
      for (let r = 0; r < cyc.rounds; r++) {
        const order = cars.map(e => ({ e, x: form.get(e.id)! + rng.normal(0, 7) })).sort((a, b) => b.x - a.x);
        order.forEach(({ e }, i) => {
          const t = row(e.orgId);
          t.points += table[i] ?? 0; t.starts++; t.best = Math.min(t.best, i + 1); t.places.push(i + 1);
          if (i === 0) t.wins++;
          if (i < 3) t.podiums++;
        });
      }
      const teams = [...rows.values()].sort((a, b) => b.points - a.points || b.wins - a.wins || a.best - b.best || (a.id < b.id ? -1 : 1));
      out.push({
        year, seriesId: def.id, classId: spec.classId, cycleId: cyc.id, drivers: [], teams, makes: [], champion: { orgId: teams[0]?.id },
        seats: cars.map(e => ({ entryId: e.id, orgId: e.orgId, makeId: e.makeId, modelId: e.modelId, number: e.number, driverIds: [] })),
      });
    }
  }
  return out;
}

/** The core's week 48 money: sponsors by reputation, prizes by place, then cars and salaries. */
function settle(world: World, data: WorldData, year: number, records: SeasonRecord[]) {
  for (const org of Object.values(world.orgs)) {
    if (!alive(org)) continue;
    let cost = 0, income = 0;
    for (const e of entriesOf(world, org.id)) {
      const def = data.series.find(d => d.id === e.seriesId)!, per = carCost(def);
      const table = records.find(r => r.seriesId === e.seriesId && r.classId === e.classId)?.teams ?? [];
      const i = table.findIndex(t => t.id === org.id), share = i < 0 || table.length < 2 ? 0.5 : i / (table.length - 1);
      cost += per;
      income += org.kind === 'factory' ? per * (1.0 + 0.3 * (1 - share)) : per * (0.5 + 0.75 * org.reputation / 100 + 0.45 * (1 - share));
    }
    const pay = Object.values(world.contracts).filter(c => c.orgId === org.id && activeIn(c, year)).reduce((n, c) => n + c.salary, 0);
    org.money = Math.round(org.money + income - cost - pay);
  }
}

/** Play one season and its winter with the given modules. Returns the season's summary. */
export function runSeason(world: World, data: WorldData, modules: WorldModule[], hooks?: { beforeWinter?(world: World, summary: SeasonSummary): void }): SeasonSummary {
  const ctx = ctxFor(world, data);
  if (world.date.week >= 50 && world.phase === 'winter') { world.date = { year: world.date.year + 1, week: 1 }; world.phase = 'season'; world.standings = []; }
  const year = world.date.year;
  for (const m of modules) if (!(m.id in world.modules) || year === world.start) { if (!world.counters[`init:${m.id}`]) { m.init?.(world, ctx); world.counters[`init:${m.id}`] = 1; } }
  for (const m of modules) m.seasonStart?.(world, ctx);

  const records = playSeason(world, data, year);
  world.history.seasons.push(...records);
  world.standings = records.map(r => ({ seriesId: r.seriesId, classId: r.classId, year, round: 99, drivers: [], teams: r.teams, makes: [] }));
  const summary: SeasonSummary = { year, champions: records.map(r => ({ seriesId: r.seriesId, classId: r.classId, orgId: r.champion.orgId })), movements: [], retirements: [], rookies: [], transfers: [], rules: [], crowns: [] };

  world.date = { year, week: 48 }; world.phase = 'winter';
  settle(world, data, year, records);
  for (const m of modules) m.seasonEnd?.(world, summary, ctx);

  world.date.week = 49;
  const rng = ctx.rng('harness', 'people', year);
  for (const c of Object.values(world.contracts)) if (!c.ended && c.until <= year) { c.ended = { ...world.date }; c.endedBy = 'expired'; }
  for (const p of Object.values(world.people)) {
    if (p.retired !== undefined || !p.roles.includes('driver')) continue;
    const age = year - p.born;
    if (age > 36 + rng.int(8) || (age > 30 && p.ratings.pace < 50)) {
      p.retired = year; summary.retirements.push(p.id);
      for (const c of Object.values(world.contracts)) if (c.personId === p.id && !c.ended) { c.ended = { ...world.date }; c.endedBy = 'retired'; }
    } else {
      for (const c of Object.values(world.contracts)) if (c.personId === p.id && c.kind === 'driver' && c.from <= year && c.until >= year && c.seriesId) {
        const d = data.series.find(s => s.id === c.seriesId)!.discipline; p.experience[d] = Math.min(100, (p.experience[d] ?? 0) + 8);
      }
      rate(p, year + 1);
    }
  }
  for (let i = 0; i < summary.retirements.length + 8; i++) summary.rookies.push(addDriver(world, ctx, year + 1, true).id);

  world.date.week = 50;
  hooks?.beforeWinter?.(world, summary);
  for (const m of modules) m.winter?.(world, summary, ctx);

  world.date.week = 52;
  for (const r of records) r.moves = summary.movements.filter(m => m.classId === r.classId && (m.from === r.seriesId || m.to === r.seriesId));
  world.revision++;
  return summary;
}

