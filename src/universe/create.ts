// A new career: the hidden plan of this save, then teams, cars, people, backing and the first calendar.
import type { Id, Player, RegionId, SeriesState, World, WorldData } from './types.ts';
import { SAVE_VERSION } from './types.ts';
import { rngOf } from './rng.ts';
import { addEntry, addOrg, makeCtx, seriesDef, type CorePlan } from './build.ts';
import { backing, carCosts, coreOf, entriesIn, fillClass, fillSeats, fillStaff, setSupport, supportFor, type CoreState } from './core.ts';
import { addPerson, followOwn } from './build.ts';
import { teams as seeds } from './data/teams.ts';
import { drawGt3Cars } from './data/gt3Cars.ts';
import { buildCalendar } from './calendar.ts';
import { modules } from './modules.ts';
import { openWeek } from './weekend.ts';

export type NewCareer = {
  seed: number; start?: number;                 // first season, default 2000
  name: string; mode: 'owner' | 'spectator';
  // Owner: take over a team that exists, or found one (the owner lane fills in what founding needs).
  buy?: Id; found?: { name: string; short: string; colours: [string, string]; region: RegionId; seriesId: Id };
  difficulty?: 'easy' | 'medium' | 'hard';
};

export const DEFAULT_STOPS: Player['stops'] = { 'my-race': true, 'crown-jewel': false, 'contract-expiring': true, offer: true, injury: true, 'rule-change': true, 'season-end': true, 'money-low': true, promotion: true };

/** When each family opens, when each rules cycle starts and when each evo arrives: drawn once, never shown. */
export function drawPlan(seed: number, data: WorldData): CorePlan {
  // GT3's new cars have a year of their own for each make. Its teams are customers, who get a car a season after this date.
  const plan: CorePlan = { opens: {}, cycles: {}, evo: Object.fromEntries(Object.entries(drawGt3Cars(seed)).map(([id, year]) => [id, year - 1])) };
  for (const def of data.series) {
    const rng = rngOf(seed, 'plan', def.family);
    plan.opens[def.family] ??= def.opens.from + rng.int(def.opens.to - def.opens.from + 1);
    let last = plan.opens[def.family];
    def.cycles.forEach((cycle, i) => {
      const key = def.family + '/' + cycle.id;
      if (plan.cycles[key] === undefined) {
        const draw = rngOf(seed, 'cycle', key);
        const year = i === 0 ? plan.opens[def.family] : Math.max(last + 2, cycle.window.from + draw.int(cycle.window.to - cycle.window.from + 1));
        plan.cycles[key] = year;
      }
      last = plan.cycles[key];
      for (const c of cycle.classes) for (const m of data.models) if (m.classId === c.classId && m.evoOf && plan.evo[m.id] === undefined)
        plan.evo[m.id] = plan.cycles[key] + 2 + rngOf(seed, 'evo', m.id).int(3);
    });
  }
  return plan;
}
/** The cycle a series is in for a season, by the plan. Null before it opens. */
export function plannedCycle(plan: CorePlan, def: WorldData['series'][number], year: number) {
  if (plan.opens[def.family] > year) return null;
  return [...def.cycles].reverse().find(c => plan.cycles[def.family + '/' + c.id] <= year) ?? def.cycles[0];
}

export function createWorld(o: NewCareer, data: WorldData): World {
  const start = o.start ?? 2000;
  const plan = drawPlan(o.seed, data);
  const core: CoreState = { plan, summaries: {}, asked: [], oneOffs: {}, pending: [], idle: {}, moneyLow: [] };
  const world: World = {
    version: SAVE_VERSION, seed: o.seed, revision: 1, date: { year: start, week: 1 }, start,
    player: { personId: '', name: o.name, mode: o.mode, orgIds: [], stops: { ...DEFAULT_STOPS }, follows: [] },
    people: {}, orgs: {}, contracts: {}, partners: {}, deals: {}, entries: {}, series: {}, effects: [], calendar: [], standings: [], races: {},
    history: { seasons: [], transfers: [], crowns: [], races: {}, results: {} }, news: [], inbox: [], phase: 'season',
    modules: { core }, counters: {},
  };
  const ctx = makeCtx(world, data);
  for (const m of data.makes) world.partners['make-' + m.id] = { id: 'make-' + m.id, kind: 'make', name: m.name, size: 4, makeId: m.id, active: true };
  for (const def of data.series) {
    const cycle = plannedCycle(plan, def, start);
    const state: SeriesState = { id: def.id, opens: plan.opens[def.family], cycleId: cycle?.id ?? null, health: 70, entryIds: [] };
    world.series[def.id] = state;
  }
  // Luke's teams, where their series and class are running in the first season.
  for (const seed of seeds) {
    const lines = seed.entries.map(line => { const [seriesId, classId, makeId, cars, f] = line.split(' '); return { seriesId, classId, makeId, cars: Number(cars), factory: f === 'f' }; })
      .filter(l => { const state = world.series[l.seriesId]; const def = data.series.find(s => s.id === l.seriesId); return state?.cycleId && def?.cycles.find(c => c.id === state.cycleId)?.classes.some(c => c.classId === l.classId); });
    if (!lines.length) continue;
    const org = addOrg(world, ctx, { id: seed.id, name: seed.name, short: seed.short, region: seed.region, country: seed.country, colours: seed.colours, reputation: seed.rep,
      ...(seed.makeId ? { makeId: seed.makeId, kind: 'factory' as const } : {}) });
    org.founded = start - 5 - rngOf(o.seed, 'founded', org.id).int(30);
    for (const l of lines) {
      const def = seriesDef(data, l.seriesId);
      const cls = def.cycles.find(c => c.id === world.series[l.seriesId].cycleId)!.classes.find(c => c.classId === l.classId)!;
      for (let i = 0; i < l.cars && entriesIn(world, l.seriesId, l.classId).length < cls.cars; i++) {
        const entry = addEntry(world, ctx, { orgId: org.id, seriesId: l.seriesId, classId: l.classId, makeId: l.makeId, status: l.factory && def.factoryTeams ? 'factory' : 'independent' });
        if (!def.factoryTeams) setSupport(world, ctx, entry, supportFor(org, l.makeId));
      }
    }
  }
  // A career that starts after RallyX or VoltX opened has their own teams and drivers too.
  for (const def of data.series) if (world.series[def.id].cycleId) for (const m of modules) if (m.seriesOpens?.(world, def.id, ctx) === true) break;
  const brought = new Map(Object.values(world.orgs).map(o => [o.id, o.money]));
  // Made-up independents fill the rest of every grid.
  for (const def of data.series) {
    const state = world.series[def.id];
    const cycle = def.cycles.find(c => c.id === state.cycleId);
    if (!cycle) continue;
    for (const c of cycle.classes) for (const e of fillClass(world, ctx, def.id, c.classId, c.cars)) if (!def.factoryTeams) setSupport(world, ctx, e, e.support);
  }
  for (const org of Object.values(world.orgs)) {
    org.money = (brought.get(org.id) ?? 0) + Math.round(carCosts(world, data, org.id) * (0.25 + org.reputation / 100 * 0.5));
    backing(world, ctx, org);
  }
  fillSeats(world, ctx, 'seed');
  // A pool of drivers without a seat, and staff for every team.
  const pool = rngOf(o.seed, 'pool');
  for (let i = 0; i < 70; i++) {
    const age = 17 + pool.int(i < 40 ? 6 : 18);
    const p = addPerson(world, ctx, { age, talent: pool.normal(age < 23 ? 60 : 50, 13) });
    const main = pool.pick(['formula', 'formula', 'indy', 'stock', 'stock', 'prototype', 'gt', 'gt']);
    p.experience[main] = Math.round(Math.min(100, Math.max(0, (age - 18) * 9)));
  }
  fillStaff(world, ctx, undefined, true);
  for (const role of ['principal', 'technical', 'engineer', 'scout'] as const) for (let i = 0; i < 14; i++) addPerson(world, ctx, { age: 28 + pool.int(28), role, talent: pool.normal(55, 14) });
  world.history.transfers.length = 0;
  world.calendar = buildCalendar(world, ctx, start);

  // The player.
  const me = addPerson(world, ctx, { age: 35, role: 'principal', talent: 60 });
  me.name = o.name; me.code = o.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase() || 'YOU';
  world.player.personId = me.id;
  // A spectator follows every top series; an owner starts with the series their teams race in.
  if (o.mode !== 'owner') world.player.follows = data.series.filter(s => world.series[s.id].cycleId && !s.resultsOnly && (s.kind === 'single' || s.kind === 'world')).map(s => s.id);
  for (const m of modules) { m.init?.(world, ctx); world.modules[m.id] ??= {}; }
  if (o.mode === 'owner') {
    const run = (type: string, d: Record<string, unknown>) => {
      const m = modules.find(x => x.apply?.[type]);
      if (!m) return false;
      const verdict = m.check?.[type]?.(world, { type, ...d }, ctx);
      if (verdict && !verdict.ok) throw Error(verdict.reason);
      m.apply![type](world, { type, ...d }, ctx);
      return true;
    };
    if (o.buy) {
      const org = world.orgs[o.buy];
      if (!org) throw Error('There is no team ' + o.buy);
      if (!run('owner/buy-team', { orgId: org.id })) { org.owner = 'player'; world.player.orgIds.push(org.id); }
      const factor = o.difficulty === 'easy' ? 1.5 : o.difficulty === 'hard' ? 0.6 : 1;
      org.money = Math.round(org.money * factor);
    } else if (o.found) {
      const before = new Set(Object.keys(world.orgs));
      if (!run('owner/found-team', { name: o.found.name, short: o.found.short, colours: o.found.colours, region: o.found.region, seriesId: o.found.seriesId })) {
        const org = addOrg(world, ctx, { name: o.found.name, short: o.found.short, region: o.found.region, country: { europe: 'GBR', americas: 'USA', 'asia-pacific': 'JPN' }[o.found.region], colours: o.found.colours, reputation: 30, owner: 'player' });
        org.money = Math.round(seriesDef(data, o.found.seriesId).money.carCost * 2.5);
        world.player.orgIds.push(org.id);
      }
      const made = Object.keys(world.orgs).find(id => !before.has(id));
      if (made) { try { run('owner/enter-series', { orgId: made, seriesId: o.found.seriesId }); } catch { /* the owner can enter a series from the dashboard */ } }
      fillSeats(world, ctx, 'market', [o.found.seriesId]);
    }
    followOwn(world);
  }
  for (const m of modules) m.seasonStart?.(world, ctx);
  openWeek(world, ctx);
  void coreOf;
  return world;
}
