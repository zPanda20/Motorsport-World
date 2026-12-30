// The end of a season and the winter: records, money, people coming and going, rule changes,
// series opening, the market and the turn of the year.
import type { Ctx, Entry, Id, Org, RulesCycleDef, SeasonRecord, SeasonSummary, SeriesDef, World, WorldData } from './types.ts';
import { addEntry, addOrg, addPerson, covers, cycleOf, endContract, makesIn, modelFor, planOf, removeEntry, salaryFor, seriesDef } from './build.ts';
import { backing, byPrestige, carCosts, coreOf, entriesIn, entriesOfOrg, fillClass, fillSeats, fillStaff, isPlayers, setSupport, supportFor } from './core.ts';
import { activeEffects, effectsOn } from './effects.ts';
import { refreshRatings, valueOf } from './people.ts';
import { factoryNames } from './data/teams.ts';
import { buildCalendar } from './calendar.ts';
import { modules } from './modules.ts';
import { openWeek } from './weekend.ts';

export function summaryFor(world: World, year: number): SeasonSummary {
  const s = coreOf(world).summaries[year];
  if (!s) throw Error('The ' + year + ' season has not finished');
  return s;
}

// ───────────────────────── week 48: the season is over ─────────────────────────

export function seasonEnd(world: World, ctx: Ctx) {
  const data = ctx.data, year = world.date.year, core = coreOf(world);
  const summary: SeasonSummary = { year, champions: [], movements: [], retirements: [], rookies: [], transfers: [], rules: [], crowns: world.history.crowns.filter(c => c.year === year) };
  core.summaries[year] = summary;
  for (const def of data.series) {
    const state = world.series[def.id];
    if (!state.cycleId) continue;
    for (const table of world.standings.filter(s => s.seriesId === def.id)) {
      const champion: SeasonRecord['champion'] = { ...(table.drivers[0] ? { driverId: table.drivers[0].id } : {}), ...(table.teams[0] ? { orgId: table.teams[0].id } : {}), ...(table.makes[0] ? { makeId: table.makes[0].id } : {}) };
      const record: SeasonRecord = {
        year, seriesId: def.id, classId: table.classId, cycleId: state.cycleId, drivers: table.drivers, teams: table.teams, makes: table.makes, champion,
        seats: entriesIn(world, def.id, table.classId).map(e => ({ entryId: e.id, orgId: e.orgId, makeId: e.makeId, modelId: e.modelId, number: e.number,
          driverIds: Object.values(world.contracts).filter(c => c.entryId === e.id && c.kind === 'driver' && !c.guest && c.from <= year && c.until >= year && (!c.ended || c.ended.year >= year)).map(c => c.personId) })),
      };
      if (def.qualifies) {
        // Drivers qualify from other series and bring their car: one seat per car, a stand-in shares it.
        const seats = new Map<Id, SeasonRecord['seats'][number]>();
        for (const r of table.drivers) {
          const c = Object.values(world.contracts).find(x => x.personId === r.id && x.kind === 'driver' && covers(x, year) && x.entryId && world.entries[x.entryId]);
          const e = c?.entryId ? world.entries[c.entryId] : undefined;
          if (!e) continue;
          const seat = seats.get(e.id);
          if (seat) seat.driverIds.push(r.id);
          else seats.set(e.id, { entryId: e.id, orgId: e.orgId, makeId: e.makeId, modelId: e.modelId, number: e.number, driverIds: [r.id] });
        }
        record.seats = [...seats.values()];
        const own = record.seats.find(x => x.driverIds.includes(champion.driverId ?? ''));
        if (own && !champion.orgId) champion.orgId = own.orgId;
        if (own && !champion.makeId) champion.makeId = own.makeId;
      }
      world.history.seasons.push(record);
      summary.champions.push({ seriesId: def.id, classId: table.classId, ...champion });
      if (champion.driverId) ctx.news({ type: 'season/champion', weight: def.kind === 'junior' ? 1 : def.kind === 'regional' ? 2 : 3,
        refs: { seriesId: def.id, personId: champion.driverId, ...(champion.orgId ? { orgId: champion.orgId } : {}), ...(champion.makeId ? { makeId: champion.makeId } : {}) }, values: { year, classId: table.classId, points: table.drivers[0].points } });
    }
  }
  settle(world, ctx);
  moveSupport(world, ctx);
  for (const m of modules) m.seasonEnd?.(world, summary, ctx);
  world.phase = 'winter';
  core.pending.push({ kind: 'season-end', date: { ...world.date }, text: 'The ' + year + ' season is over' });
}

/** The year's bills and income for every team: deals, sponsor goals, salaries and the cost of the cars. */
function settle(world: World, ctx: Ctx) {
  const data = ctx.data, year = world.date.year;
  const place = (orgId: Id, seriesId: Id) => { const p = world.standings.filter(s => s.seriesId === seriesId).map(s => s.teams.findIndex(t => t.id === orgId) + 1).filter(n => n > 0); return p.length ? Math.min(...p) : 0; };
  const wins = (orgId: Id, seriesId: Id) => world.standings.filter(s => s.seriesId === seriesId).reduce((n, s) => n + (s.teams.find(t => t.id === orgId)?.wins ?? 0), 0);
  const effects = activeEffects(world);
  const dealsOf = new Map<Id, typeof world.deals[string][]>(), paid = new Map<Id, number>();
  for (const deal of Object.values(world.deals)) {
    const holder = deal.holder.kind === 'org' ? deal.holder.id : deal.holder.kind === 'entry' ? world.entries[deal.holder.id]?.orgId : undefined;
    if (holder && deal.from <= year && deal.until >= year) dealsOf.set(holder, [...(dealsOf.get(holder) ?? []), deal]);
  }
  for (const c of Object.values(world.contracts)) if (!c.guest && c.from <= year && c.until >= year && (!c.ended || c.ended.year >= year)) paid.set(c.orgId, (paid.get(c.orgId) ?? 0) + c.salary);
  for (const org of Object.values(world.orgs)) {
    if (org.folded) continue;
    const income = effectsOn(world, { kind: 'org', id: org.id }, 'income', effects).mul, cost = effectsOn(world, { kind: 'org', id: org.id }, 'cost', effects).mul;
    let delta = 0;
    for (const deal of dealsOf.get(org.id) ?? []) {
      delta += deal.pay > 0 ? deal.pay * income : deal.pay * cost;
      for (const g of deal.goals ?? []) {
        const met = g.kind === 'wins' ? wins(org.id, g.seriesId) >= g.value : g.kind === 'title' ? place(org.id, g.seriesId) === 1 : (place(org.id, g.seriesId) || 999) <= g.value;
        if (met) delta += g.bonus * income;
      }
    }
    delta -= (paid.get(org.id) ?? 0) * cost;
    for (const e of entriesOfOrg(world, org.id)) delta -= seriesDef(data, e.seriesId).money.carCost * effectsOn(world, { kind: 'entry', id: e.id }, 'carCost', effects).mul * effectsOn(world, { kind: 'org', id: org.id }, 'carCost', effects).mul * cost;
    org.money = Math.round(org.money + delta);
  }
}

/** Where a series has no factory teams, a make backs the teams that win for it and cools on those that don't. */
function moveSupport(world: World, ctx: Ctx) {
  for (const def of ctx.data.series) {
    if (def.factoryTeams || !world.series[def.id].cycleId) continue;
    for (const table of world.standings.filter(s => s.seriesId === def.id)) {
      const entries = entriesIn(world, def.id, table.classId);
      for (const makeId of new Set(entries.map(e => e.makeId))) {
        const orgs = [...new Set(entries.filter(e => e.makeId === makeId).map(e => e.orgId))]
          .sort((a, b) => (table.teams.findIndex(t => t.id === a) + 1 || 999) - (table.teams.findIndex(t => t.id === b) + 1 || 999));
        orgs.forEach((orgId, i) => {
          const mine = entries.filter(e => e.orgId === orgId && e.makeId === makeId), now = mine[0].support;
          const overall = table.teams.findIndex(t => t.id === orgId) + 1 || table.teams.length;
          let next = now;
          if (i === 0 && orgs.length > 1) next = Math.max(now, 2) + (overall <= Math.max(3, table.teams.length / 4) ? 1 : 0);
          else if (overall <= table.teams.length / 3) next = now + 1;
          else if (overall > table.teams.length * 2 / 3) next = now - 1;
          next = Math.max(0, Math.min(3, next));
          if (next === now) return;
          for (const e of mine) setSupport(world, ctx, e, next);
          ctx.news({ type: next > now ? 'support/up' : 'support/down', weight: isPlayers(world, orgId) ? 2 : 1, refs: { orgId, makeId, seriesId: def.id }, values: { level: next } });
        });
      }
    }
  }
}

// ───────────────────────── week 49: people, then rules ─────────────────────────

export function winterPeople(world: World, ctx: Ctx) {
  const data = ctx.data, year = world.date.year, next = year + 1, core = coreOf(world), summary = core.summaries[year];
  const rank = new Map(byPrestige(data).map((s, i) => [s.id, i]));
  const drove = new Set(Object.values(world.contracts).filter(c => c.kind === 'driver' && c.from <= year && c.until >= year).map(c => c.personId));
  // Retirements.
  for (const p of Object.values(world.people)) {
    if (p.retired || p.id === world.player.personId) continue;
    const age = next - p.born, rng = ctx.rng('retire', p.id, year);
    const driver = p.roles[0] === 'driver';
    if (driver) core.idle[p.id] = drove.has(p.id) ? 0 : (core.idle[p.id] ?? 0) + 1;
    const idle = core.idle[p.id] ?? 0;
    const chance = driver
      ? (age >= 44 ? 0.75 : age >= 41 ? 0.4 : age >= 38 ? 0.2 : age >= 35 ? 0.06 : 0) + (idle >= 1 && age > 31 ? 0.35 : 0) + (idle >= 3 && age > 25 ? 1 : 0) + ((p.injury?.lasting ?? 0) >= 4 ? 0.3 : 0)
      : age >= 68 ? 0.6 : age >= 61 ? 0.18 : 0;
    // A driver under contract to the player sees the deal out.
    const players = Object.values(world.contracts).some(c => c.personId === p.id && covers(c, next) && isPlayers(world, c.orgId));
    if (rng.next() >= chance || (players && age < 44)) continue;
    p.retired = year;
    const job = Object.values(world.contracts).find(c => c.personId === p.id && !c.ended && !c.guest && c.until >= year);
    for (const c of Object.values(world.contracts)) if (c.personId === p.id && !c.ended) endContract(world, c.id, 'retired');
    world.history.transfers.push({ date: { ...world.date }, personId: p.id, role: p.roles[0], ...(job ? { fromOrgId: job.orgId, seriesId: job.seriesId } : {}), kind: 'retired' });
    summary.retirements.push(p.id);
    delete core.idle[p.id];
    const titles = world.history.seasons.filter(s => s.champion.driverId === p.id && data.series.find(d => d.id === s.seriesId)?.kind !== 'junior').length;
    if (driver && (titles || (job?.seriesId && (rank.get(job.seriesId) ?? 99) < 4))) ctx.news({ type: 'retired', weight: titles ? 3 : 1, refs: { personId: p.id, ...(job ? { orgId: job.orgId, seriesId: job.seriesId } : {}) }, values: { titles, age: age - 1 } });
  }
  // Contracts that end with this season. Teams the computer runs keep the people worth keeping.
  const pace = new Map<Id, number>();
  for (const def of data.series) {
    const values = entriesIn(world, def.id).flatMap(e => Object.values(world.contracts).filter(c => c.entryId === e.id && c.kind === 'driver' && !c.guest && covers(c, year))
      .map(c => valueOf(world.people[c.personId], data.classes.find(k => k.id === e.classId)!.discipline, data, next))).sort((a, b) => a - b);
    pace.set(def.id, values[Math.floor(values.length * 0.35)] ?? 0);
  }
  // The best of a junior series move on, whatever their contract says.
  const graduates = new Set<Id>();
  for (const def of data.series) if (def.kind === 'junior' && def.feedsDriversTo?.length)
    for (const t of world.standings.filter(s => s.seriesId === def.id)) for (const r of t.drivers.slice(0, 4)) graduates.add(r.id);
  for (const c of Object.values(world.contracts)) {
    if (c.ended || c.guest) continue;
    if (c.kind === 'driver' && graduates.has(c.personId) && data.series.find(s => s.id === c.seriesId)?.kind === 'junior' && c.until >= next) { c.until = year; }
    if (c.until > year) continue;
    // Someone has already signed them for next season (the player, or another lane's market).
    const person = world.people[c.personId], org = world.orgs[c.orgId];
    const entry = c.entryId ? world.entries[c.entryId] : undefined;
    const ai = org && !isPlayers(world, org.id) && !org.folded;
    const moving = Object.values(world.contracts).some(x => x.id !== c.id && x.personId === c.personId && x.kind === c.kind && !x.guest && covers(x, next));
    const replaced = c.kind === 'driver' && entry && Object.values(world.contracts).some(x => x.id !== c.id && x.entryId === entry.id && x.kind === 'driver' && !x.guest && x.seat === c.seat && covers(x, next));
    if (ai && person && !person.retired && !moving && !replaced && (c.kind === 'staff' || entry)) {
      const rng = ctx.rng('renew', c.id, year);
      const age = next - person.born;
      let keep = c.kind === 'staff' ? 0.8 : 0;
      if (c.kind === 'driver' && entry && !graduates.has(person.id)) {
        const cls = data.classes.find(k => k.id === entry.classId)!;
        const value = valueOf(person, cls.discipline, data, next);
        keep = value >= (pace.get(entry.seriesId) ?? 0) ? 0.72 : 0.25;
        if (data.series.find(s => s.id === entry.seriesId)?.kind === 'junior' && age > 24) keep = 0;
      }
      if (rng.next() < keep) {
        const years = age > 34 ? 1 : 1 + rng.int(3);
        c.until = year + years;
        if (c.kind === 'driver') {
          if (entry) c.salary = salaryFor(person, seriesDef(data, entry.seriesId));
          const t = { date: { ...world.date }, personId: person.id, role: 'driver' as const, fromOrgId: org.id, toOrgId: org.id, seriesId: c.seriesId, kind: 'renewed' as const };
          world.history.transfers.push(t); summary.transfers.push(t);
        }
        continue;
      }
    }
    endContract(world, c.id, 'expired');
    if (c.kind === 'driver' && person && !person.retired && !moving) {
      const t = { date: { ...world.date }, personId: person.id, role: 'driver' as const, fromOrgId: c.orgId, seriesId: c.seriesId, kind: 'released' as const };
      world.history.transfers.push(t); summary.transfers.push(t);
    }
  }
  // Everyone is a year older.
  for (const p of Object.values(world.people)) if (!p.retired) refreshRatings(p, next);
  // Rookies: enough to replace who left, and a few more.
  const drivers = summary.retirements.filter(id => world.people[id].roles[0] === 'driver').length;
  const rng = ctx.rng('rookies', year);
  world.phase = 'winter';
  for (let i = 0, n = Math.max(22, Math.round(drivers * 1.15) + 6); i < n; i++) {
    const p = addPerson(world, ctx, { age: 17 + rng.int(4), talent: rng.normal(60, 15) });
    summary.rookies.push(p.id);
  }
  for (const role of ['principal', 'technical', 'engineer', 'scout'] as const) for (let i = 0; i < 4; i++) addPerson(world, ctx, { age: 27 + rng.int(12), role, talent: rng.normal(58, 14) });
}

/** Rule changes and new series: rumoured, announced, then they start. All from the plan this save drew on day one. */
export function winterRules(world: World, ctx: Ctx) {
  const data = ctx.data, year = world.date.year, next = year + 1, core = coreOf(world), summary = core.summaries[year], plan = planOf(world);
  const told = new Set<string>();
  for (const def of data.series) {
    const state = world.series[def.id];
    const opens = plan.opens[def.family];
    // A series on its way.
    if (!state.cycleId) {
      const key = 'opens/' + def.family;
      if (opens === next) {
        state.cycleId = def.cycles[0].id;
        summary.rules.push({ seriesId: def.id, cycleId: def.cycles[0].id, year: next, kind: 'opens' });
        openSeries(world, ctx, def, summary);
        ctx.news({ type: 'series/opens', weight: 3, refs: { seriesId: def.id }, values: { year: next } });
        if (world.player.mode !== 'owner' && world.player.follows.length && !def.resultsOnly && (def.kind === 'single' || def.kind === 'world') && !world.player.follows.includes(def.id)) world.player.follows.push(def.id);
        core.pending.push({ kind: 'rule-change', date: { ...world.date }, text: def.name + ' starts in ' + next });
      } else if (opens - next === 2 && !told.has(key)) {
        told.add(key);
        ctx.news({ type: 'series/announced', weight: 3, refs: { seriesId: def.id }, values: { year: opens, family: def.family } });
        core.pending.push({ kind: 'rule-change', date: { ...world.date }, text: 'A new series is coming in ' + opens });
      } else if (opens - next === 3 && !told.has(key)) {
        told.add(key);
        ctx.news({ type: 'series/rumour', weight: 2, refs: { seriesId: def.id }, values: { from: def.opens.from, to: def.opens.to, family: def.family } });
      }
      continue;
    }
    // The next rules cycle of a running series.
    const at = def.cycles.findIndex(c => c.id === state.cycleId), cycle = def.cycles[at + 1];
    if (!cycle) continue;
    const starts = plan.cycles[def.family + '/' + cycle.id];
    if (starts === next) {
      const old = def.cycles[at];
      state.cycleId = cycle.id; delete state.next;
      summary.rules.push({ seriesId: def.id, cycleId: cycle.id, year: next, kind: 'starts' });
      changeCycle(world, ctx, def, old, cycle, summary);
      ctx.news({ type: 'rules/starts', weight: 3, refs: { seriesId: def.id }, values: { year: next, cycleId: cycle.id, name: cycle.name } });
    } else if (starts - next <= cycle.notice && !state.next) {
      state.next = { cycleId: cycle.id, year: starts, announced: year, rumoured: year - 1 };
      summary.rules.push({ seriesId: def.id, cycleId: cycle.id, year: starts, kind: 'announced' });
      ctx.news({ type: 'rules/announced', weight: 3, refs: { seriesId: def.id }, values: { year: starts, cycleId: cycle.id, name: cycle.name } });
      core.pending.push({ kind: 'rule-change', date: { ...world.date }, text: def.name + ' changes its rules for ' + starts });
    } else if (starts - next === cycle.notice + 1) {
      summary.rules.push({ seriesId: def.id, cycleId: cycle.id, year: starts, kind: 'rumour' });
      ctx.news({ type: 'rules/rumour', weight: 2, refs: { seriesId: def.id }, values: { from: Math.max(next + 1, cycle.window.from), to: cycle.window.to, name: cycle.name } });
    }
  }
}

function openSeries(world: World, ctx: Ctx, def: SeriesDef, summary: SeasonSummary) {
  let built = false;
  for (const m of modules) if (m.seriesOpens?.(world, def.id, ctx) === true) { built = true; break; }
  const cycle = cycleOf(world, ctx.data, def.id);
  if (!cycle || def.qualifies) return;
  // Whatever a module left empty, the core fills: cars, then (in week 52) drivers and staff.
  void built;
  for (const c of cycle.classes) for (const e of fillClass(world, ctx, def.id, c.classId, c.cars, summary)) if (!def.factoryTeams) setSupport(world, ctx, e, e.support);
}

/** The team a make sends when it joins a class as a factory. */
function factoryOrg(world: World, ctx: Ctx, makeId: Id): Org {
  const named = factoryNames[makeId];
  const have = (named && world.orgs[named[0]]) || Object.values(world.orgs).find(o => o.kind === 'factory' && o.makeId === makeId && !o.folded);
  if (have && !have.folded) return have;
  const make = ctx.data.makes.find(m => m.id === makeId)!;
  const org = named
    ? addOrg(world, ctx, { id: named[0], name: named[1], short: named[2], region: named[3], country: named[4], colours: [named[5], named[6]], reputation: 78, kind: 'factory', makeId })
    : addOrg(world, ctx, { name: make.name + ' Factory Racing', short: make.name.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), region: 'europe', country: make.country, colours: [make.colour, '#111111'], reputation: 75, kind: 'factory', makeId });
  if (have?.folded) delete org.folded;
  return org;
}

/** A new rules cycle: every car is replaced, classes change, makes come and go. Teams and drivers carry over. */
function changeCycle(world: World, ctx: Ctx, def: SeriesDef, old: RulesCycleDef, cycle: RulesCycleDef, summary: SeasonSummary) {
  const data = ctx.data, next = world.date.year + 1;
  const rng = ctx.rng('cycle', def.id, cycle.id);
  const lastClass = cycle.classes[cycle.classes.length - 1];
  const leave = (orgId: Id, classId: Id, entries: Entry[]) => {
    for (const e of entries) removeEntry(world, e.id, 'released');
    summary.movements.push({ orgId, classId, from: def.id, to: '', kind: 'left' });
  };
  const moved = new Map<Id, Entry[]>(cycle.classes.map(c => [c.classId, []]));
  old.classes.forEach((was, i) => {
    let to = cycle.classes[Math.min(i, cycle.classes.length - 1)];
    const makes = makesIn(data, to.classId);
    const byOrg = new Map<Id, Entry[]>();
    for (const e of entriesIn(world, def.id, was.classId)) byOrg.set(e.orgId, [...(byOrg.get(e.orgId) ?? []), e]);
    for (const [orgId, entries] of byOrg) {
      const org = world.orgs[orgId];
      let target = to, list = makes;
      if (entries[0].status === 'factory') {
        if (!list.includes(entries[0].makeId)) {
          // The make builds no car for the new class. Its team stays on as a customer further down, or goes.
          const down = cycle.classes.find(c => makesIn(data, c.classId).includes(entries[0].makeId));
          if (!down) { leave(orgId, was.classId, entries); ctx.news({ type: 'team/left', weight: 2, refs: { orgId, seriesId: def.id, makeId: entries[0].makeId }, values: { reason: 'rules' } }); continue; }
          target = down; list = makesIn(data, down.classId);
        }
      } else if (target.factoryLocked) {
        // No customer cars in this class: independents move to the class below, if there is one.
        if (target === lastClass) { leave(orgId, was.classId, entries); continue; }
        target = lastClass; list = makesIn(data, lastClass.classId);
      }
      const makeId = list.includes(entries[0].makeId) ? entries[0].makeId : rng.pick(list);
      for (const e of entries) {
        e.classId = target.classId; e.makeId = makeId; e.development = 1; e.since = next;
        e.modelId = modelFor(world, data, makeId, target.classId, next, e.status !== 'factory')!.id;
        if (e.status === 'factory' && org.makeId !== makeId && org.kind === 'factory') e.status = 'independent';
        moved.get(target.classId)!.push(e);
      }
    }
  });
  for (const c of cycle.classes) {
    const makes = makesIn(data, c.classId);
    const here = () => entriesIn(world, def.id, c.classId);
    // Makes with a car for the class send a factory team, where the series has them.
    if (def.factoryTeams && (c.factoryCarsPerTeam || c.factoryLocked)) for (const makeId of makes) {
      if (here().some(e => e.makeId === makeId && e.status === 'factory')) continue;
      const org = factoryOrg(world, ctx, makeId);
      if (isPlayers(world, org.id)) continue;
      const mine = here().filter(e => e.orgId === org.id);
      const cars = c.factoryCarsPerTeam ?? c.carsPerTeam;
      for (const e of mine) { e.status = 'factory'; e.makeId = makeId; e.modelId = modelFor(world, data, makeId, c.classId, next)!.id; }
      for (let i = mine.length; i < cars; i++) addEntry(world, ctx, { orgId: org.id, seriesId: def.id, classId: c.classId, makeId, status: 'factory' });
      backing(world, ctx, org);
      summary.movements.push({ orgId: org.id, classId: c.classId, from: '', to: def.id, kind: 'entered' });
      ctx.news({ type: 'team/entered', weight: 2, refs: { orgId: org.id, seriesId: def.id, makeId }, values: { factory: 1, classId: c.classId } });
    }
    // Too many cars for the new grid: the weakest independents the computer runs make way.
    const spare = () => [...new Set(here().filter(e => e.status !== 'factory' && !isPlayers(world, e.orgId)).map(e => e.orgId))]
      .sort((a, b) => world.orgs[a].reputation - world.orgs[b].reputation || a.localeCompare(b));
    for (let guard = 0; here().length > c.cars && guard < 100; guard++) {
      const orgId = spare()[0];
      if (!orgId) break;
      const mine = here().filter(e => e.orgId === orgId);
      const over = here().length - c.cars;
      if (over < mine.length) { for (const e of mine.slice(mine.length - over)) removeEntry(world, e.id, 'released'); break; }
      leave(orgId, c.classId, mine);
    }
    for (const e of fillClass(world, ctx, def.id, c.classId, c.cars, summary)) if (!def.factoryTeams) setSupport(world, ctx, e, e.support);
    if (!def.factoryTeams) for (const e of here()) setSupport(world, ctx, e, e.support || supportFor(world.orgs[e.orgId], e.makeId));
  }
  void moved;
}

// ───────────────────────── week 50: the other lanes ─────────────────────────

export function winterHooks(world: World, ctx: Ctx) {
  const summary = coreOf(world).summaries[world.date.year];
  for (const m of modules) m.winter?.(world, summary, ctx);
}

// ───────────────────────── week 52: the year turns ─────────────────────────

export function rollover(world: World, ctx: Ctx) {
  const data = ctx.data, year = world.date.year, next = year + 1, core = coreOf(world), summary = core.summaries[year];
  // Teams the computer runs that are far in debt close; the rest find backing for next year.
  for (const org of Object.values(world.orgs)) {
    if (org.folded || isPlayers(world, org.id)) continue;
    const entries = entriesOfOrg(world, org.id);
    if (!entries.length) continue;
    const costs = carCosts(world, data, org.id);
    // Deep in debt, a team closes, or finds someone to pay its bills and starts again from nothing.
    const broke = org.kind !== 'factory' && org.money < -costs * 0.9;
    if (broke && ctx.rng('fold', org.id, year).next() >= 0.4) org.money = 0;
    else if (broke) {
      const classes = [...new Set(entries.map(e => e.seriesId + '|' + e.classId))];
      for (const e of entries) removeEntry(world, e.id, 'folded');
      for (const c of Object.values(world.contracts)) if (c.orgId === org.id && !c.ended) endContract(world, c.id, 'folded');
      org.folded = year;
      for (const k of classes) summary.movements.push({ orgId: org.id, classId: k.split('|')[1], from: k.split('|')[0], to: '', kind: 'folded' });
      ctx.news({ type: 'team/folded', weight: 2, refs: { orgId: org.id, seriesId: entries[0].seriesId } });
      continue;
    }
    if (org.kind === 'factory' && org.money < 0) org.money = Math.round(org.money * 0.5);   // the make covers part of a bad year
    backing(world, ctx, org);
  }
  // Evos arrive, grids are topped up, seats and staff are filled.
  for (const e of Object.values(world.entries)) {
    const model = modelFor(world, data, e.makeId, e.classId, next, e.status !== 'factory');
    if (model && model.id !== e.modelId) {
      const first = !Object.values(world.entries).some(x => x.modelId === model.id);
      e.modelId = model.id; e.development = Math.round(e.development * 1.005 * 1e5) / 1e5;
      if (first) ctx.news({ type: 'evo', weight: 2, refs: { makeId: e.makeId, seriesId: e.seriesId, orgId: e.orgId }, values: { model: model.name, year: next } });
    }
  }
  for (const def of data.series) {
    const cycle = cycleOf(world, data, def.id);
    if (!cycle || def.qualifies) continue;
    for (const c of cycle.classes) {
      const have = entriesIn(world, def.id, c.classId).length;
      if (have >= c.cars) continue;
      // Always at least 60% of a grid; above that each empty place finds a taker about half the time.
      const rng = ctx.rng('top-up', def.id, c.classId, year);
      let target = Math.max(have, Math.ceil(c.cars * 0.6));
      for (let i = target; i < c.cars; i++) if (rng.next() < 0.5) target++;
      for (const e of fillClass(world, ctx, def.id, c.classId, target, summary)) if (!def.factoryTeams) setSupport(world, ctx, e, e.support);
    }
  }
  fillSeats(world, ctx, 'market', undefined, summary);
  fillStaff(world, ctx);
  for (const record of world.history.seasons) if (record.year === year) {
    const moves = summary.movements.filter(m => m.classId === record.classId && (m.from === record.seriesId || m.to === record.seriesId));
    if (moves.length) record.moves = moves;
  }
  // Put the season away: every race keeps its rows, crown jewels and the player's races stay whole.
  for (const [id, race] of Object.entries(world.races)) {
    const event = world.calendar.find(e => e.id === race.setup.eventId);
    if (event?.crown || race.setup.entries.some(e => e.player) || race.result.orders.length) world.history.races[id] = race;
    // The rest keep short rows: who finished where, with whom, how far. That is most of a save's size.
    else world.history.results[id] = race.result.rows.map(r => ({
      entryId: r.entryId, classId: r.classId, driverIds: r.driverIds, position: r.position, classPosition: r.classPosition,
      status: r.status, laps: r.laps, timeMs: r.timeMs, ...(r.reason ? { reason: r.reason } : {}),
    }));
  }
  world.races = {}; world.standings = [];
  // Contracts that ended before this season are history now: the transfer list keeps who went where.
  for (const c of Object.values(world.contracts)) if ((c.ended && c.ended.year < year) || c.until < year - 1) delete world.contracts[c.id];
  for (const d of Object.values(world.deals)) if (d.until < year - 1) delete world.deals[d.id];
  world.news = world.news.filter(n => n.weight > 1 || n.date.year >= year);
  world.inbox = world.inbox.filter(i => !i.answered && (!i.expires || i.expires.year >= next));
  core.asked = []; core.oneOffs = {};
  world.date = { year: next, week: 1 };
  world.phase = 'season';
  world.calendar = buildCalendar(world, ctx, next);
  for (const m of modules) m.seasonStart?.(world, ctx);
}
export { openWeek };
