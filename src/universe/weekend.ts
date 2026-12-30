// A race weekend: opening it, and putting its result into the world. One path for every kind of race.
import type { CalendarEvent, Ctx, Id, RaceOrder, RaceResult, RaceSetup, RaceTicket, World, WorldData } from './types.ts';
import { cycleOf, makeCtx, seriesDef } from './build.ts';
import { addOneOffs, coreOf, isPlayers, removeOneOffs, weeksOn } from './core.ts';
import { activeEffects, effectsOn } from './effects.ts';
import { gain, refreshRatings } from './people.ts';
import { quickRace, setupFor, tidy } from './race.ts';
import { credit, rowIn, sortRows, tableFor } from './standings.ts';
import { modules } from './modules.ts';
import { runners } from './runners.ts';

/** Get this week's races ready: one-off cars arrive, modules prepare, and the events can be opened. */
export function openWeek(world: World, ctx: Ctx) {
  for (const event of world.calendar) {
    if (event.week !== world.date.week || event.year !== world.date.year || event.status !== 'ahead') continue;
    addOneOffs(world, ctx, event);
    for (const m of modules) m.beforeEvent?.(world, event, ctx);
    event.status = 'open';
  }
}

export const eventOf = (world: World, eventId: Id) => world.calendar.find(e => e.id === eventId);

export function ticketFor(world: World, eventId: Id, mode: 'watch' | 'calls', data: WorldData): RaceTicket {
  const event = eventOf(world, eventId);
  if (!event) throw Error('There is no event ' + eventId + ' this season');
  if (event.status === 'done') throw Error(event.name + ' has already been run');
  if (event.status !== 'open') throw Error(event.name + ' is in week ' + event.week + ', and this is week ' + world.date.week);
  const copy = structuredClone(world);
  const setup = setupFor(copy, data, eventOf(copy, eventId)!, makeCtx(copy, data));
  const def = seriesDef(data, event.seriesId);
  const orgIds = mode === 'calls' ? world.player.orgIds.filter(id => setup.entries.some(e => e.orgId === id)) : [];
  return { setup, revision: world.revision, screen: def.screen, mode: orgIds.length ? 'calls' : 'watch', orgIds };
}

/** Score a finished race, pay it and write it down. Changes `world` in place. */
export function score(world: World, data: WorldData, ctx: Ctx, event: CalendarEvent, setup: RaceSetup, raw: RaceResult) {
  const result = tidy(setup, raw);
  const def = seriesDef(data, event.seriesId), cycle = cycleOf(world, data, event.seriesId) ?? def.cycles[0];
  const table = data.points.find(p => p.id === cycle.pointsId) ?? data.points[0];
  const core = coreOf(world);
  world.races[setup.id] = { setup, result };
  event.status = 'done'; event.resultId = setup.id;
  const entryOf = new Map(setup.entries.map(e => [e.entryId, e]));
  const classes = [...new Set(setup.entries.map(e => e.classId))];
  const perEvent = def.money.prizeFund / Math.max(1, cycle.rounds);
  const effects = activeEffects(world);
  for (const classId of classes) {
    const rows = result.rows.filter(r => r.classId === classId);
    const standings = tableFor(world, def.id, classId, event.year);
    standings.round = Math.max(standings.round, event.round);
    const poleRow = [...rows].filter(r => r.grid).sort((a, b) => a.grid! - b.grid!)[0];
    const weights = rows.map((_, i) => 1 / (i + 2)), total = weights.reduce((a, b) => a + b, 0);
    const fund = perEvent * rows.length / Math.max(1, result.rows.length);
    const teamBest = new Map<Id, number>(), makeBest = new Map<Id, number>();
    rows.forEach((row, i) => {
      const e = entryOf.get(row.entryId)!;
      const started = row.status === 'finished' || row.status === 'retired';
      const counts = row.status === 'finished' || (!table.finishersOnly && row.status === 'retired');
      const place = started ? row.classPosition : 0;
      let points = counts ? table.race[row.classPosition - 1] ?? 0 : 0;
      const pole = poleRow?.entryId === row.entryId && started;
      if (pole && table.pole) points += table.pole;
      if (table.fastestLap && result.fastestLap?.entryId === row.entryId && row.status === 'finished' && row.classPosition <= (table.fastestLapTop ?? 999)) points += table.fastestLap;
      for (const id of row.driverIds) credit(rowIn(standings.drivers, id), event.round, place, points, started, pole);
      if (!def.qualifies) {
        credit(rowIn(standings.teams, e.orgId), event.round, place, points, started, pole, !teamBest.has(e.orgId));
        credit(rowIn(standings.makes, e.makeId), event.round, place, makeBest.has(e.makeId) ? 0 : points, started, pole, !makeBest.has(e.makeId));
        teamBest.set(e.orgId, 1); makeBest.set(e.makeId, 1);
      }
      // Prize money by class position, and what the race taught its drivers.
      const org = world.orgs[e.orgId];
      if (org && started) org.money += Math.round(fund * weights[i] / total * effectsOn(world, { kind: 'org', id: org.id }, 'income', effects).mul);
      const discipline = data.classes.find(c => c.id === classId)!.discipline;
      if (started) for (const id of row.driverIds) { const p = world.people[id]; if (p) gain(p, discipline, row.driverIds.length > 1 ? 3 : 2.2); }
    });
    sortRows(standings.drivers); sortRows(standings.teams); sortRows(standings.makes);
  }
  // Who got hurt.
  for (const inc of result.incidents) {
    if (inc.kind !== 'injury' || !inc.personId || !world.people[inc.personId]) continue;
    const p = world.people[inc.personId], weeks = Math.max(1, Math.round(inc.weeksOut ?? 2));
    const lasting = weeks > 16 && ctx.rng('lasting', p.id, event.id).next() < 0.4 ? 1 + ctx.rng('lasting-by', p.id, event.id).int(3) : 0;
    p.injury = { since: { ...world.date }, until: weeksOn(world.date, weeks), lasting: (p.injury?.lasting ?? 0) + lasting };
    if (lasting) refreshRatings(p, world.date.year);
    const orgId = setup.entries.find(e => e.driverIds.includes(p.id))?.orgId;
    ctx.news({ type: 'injury', weight: weeks > 8 ? 2 : 1, refs: { personId: p.id, eventId: event.id, seriesId: def.id, ...(orgId ? { orgId } : {}) }, values: { weeks } });
    if (orgId && isPlayers(world, orgId)) core.pending.push({ kind: 'injury', date: { ...world.date }, eventId: event.id, text: p.name + ' is out for ' + weeks + (weeks === 1 ? ' week' : ' weeks') });
  }
  const winner = result.rows.find(r => r.status === 'finished') ?? result.rows[0];
  if (winner) {
    const e = entryOf.get(winner.entryId)!;
    if (event.crown) world.history.crowns.push({ year: event.year, crown: event.crown, eventId: event.id, entryId: e.entryId, orgId: e.orgId, makeId: e.makeId, driverIds: winner.driverIds, classId: e.classId });
    const jewel = !!def.jewels?.some(j => j.round === event.round);
    ctx.news({ type: event.crown ? 'race/crown' : 'race/won', weight: event.crown ? 3 : jewel || e.player ? 2 : 1,
      refs: { eventId: event.id, seriesId: def.id, personId: winner.driverIds[0], orgId: e.orgId, makeId: e.makeId, ...(winner.driverIds[1] ? { otherPersonId: winner.driverIds[1] } : {}) },
      values: { round: event.round, rounds: cycle.rounds, name: event.name, ...(event.crown ? { crown: event.crown } : {}) } });
  }
  for (const m of modules) m.afterEvent?.(world, event, result, ctx);
  removeOneOffs(world, event);
}

function checkTicket(world: World, ticket: RaceTicket): CalendarEvent {
  if (ticket.revision !== world.revision) throw Error('This race was opened from an older state of the career. Open it again.');
  const event = eventOf(world, ticket.setup.eventId);
  if (!event || event.status !== 'open') throw Error('This race is not open');
  return event;
}

export function applyResult(world: World, ticket: RaceTicket, result: RaceResult, data: WorldData): World {
  checkTicket(world, ticket);
  const copy = structuredClone(world);
  score(copy, data, makeCtx(copy, data), eventOf(copy, ticket.setup.eventId)!, ticket.setup, result);
  copy.revision++;
  return copy;
}

/** A result without a picture: the series' runner if there is one that can run this race, else the quick model. */
export async function runSetup(setup: RaceSetup, data: WorldData, orders: RaceOrder[] = [], full = true): Promise<RaceResult> {
  const def = data.series.find(s => s.id === setup.seriesId);
  const runner = full ? runners.find(r => r.id === def?.runner) : undefined;
  if (runner) {
    try { if (runner.canRun(setup, data)) return await runner.run(setup, orders, data); }
    catch (error) { console.warn('Runner ' + runner.id + ' failed on ' + setup.id + ', using the quick model:', error); }
  }
  return quickRace(setup, data, orders);
}

export async function resolveInBackground(world: World, ticket: RaceTicket, data: WorldData, orders: RaceOrder[] = []): Promise<World> {
  checkTicket(world, ticket);
  const result = await runSetup(ticket.setup, data, orders);
  return applyResult(world, ticket, result, data);
}
