// Time. One week at a time: this week's races, then the week's business, then the date moves on.
import type { AdvanceTo, CalendarEvent, Ctx, Id, RaceResult, RaceSetup, RaceTicket, StopReason, World, WorldData, WorldDate } from './types.ts';
import { makeCtx, seriesDef } from './build.ts';
import { before, coreOf, isPlayers, reached, toWatch } from './core.ts';
import { quickRace, setupFor } from './race.ts';
import { openWeek, runSetup, score, ticketFor } from './weekend.ts';
import { rollover, seasonEnd, winterHooks, winterPeople, winterRules } from './seasonEnd.ts';
import { modules } from './modules.ts';

export type Progress = { date: WorldDate; done: number; of: number; text?: string };
export type AdvanceOptions = {
  onProgress?: (p: Progress) => void;
  // How races nobody watches are resolved: the quick model (default), or each series' runner
  // (a full engine race without a picture) for the series listed here, e.g. the player's own.
  fullRaces?: string[];
  // The world given is a copy nobody else holds, so it may be changed itself: copying it again costs time.
  own?: boolean;
};

const order = (data: WorldData) => new Map(data.series.map((s, i) => [s.id, i]));
export const openEvents = (world: World, data: WorldData): CalendarEvent[] => {
  const o = order(data);
  return world.calendar.filter(e => e.year === world.date.year && e.week === world.date.week && e.status === 'open').sort((a, b) => o.get(a.seriesId)! - o.get(b.seriesId)! || a.round - b.round);
};
const mineIn = (world: World, event: CalendarEvent) => world.player.mode === 'owner' && world.player.orgIds.some(id => world.series[event.seriesId]?.entryIds.some(e => world.entries[e]?.orgId === id));

/** Everything a week does once its races are run. Leaves the date on the next week with its events open. */
export function endWeek(world: World, ctx: Ctx) {
  const week = world.date.week, core = coreOf(world);
  if (week === 48) seasonEnd(world, ctx);
  if (week === 49) { winterPeople(world, ctx); winterRules(world, ctx); }
  if (week === 50) winterHooks(world, ctx);
  for (const m of modules) m.week?.(world, ctx);
  // Things the player may have asked to be stopped for.
  if (week === 40) for (const id of world.player.orgIds) {
    const n = Object.values(world.contracts).filter(c => c.orgId === id && !c.ended && !c.guest && c.until === world.date.year).length;
    if (n) core.pending.push({ kind: 'contract-expiring', date: { ...world.date }, text: n + (n === 1 ? ' contract ends' : ' contracts end') + ' with this season at ' + world.orgs[id].name });
  }
  for (const id of world.player.orgIds) {
    const low = world.orgs[id].money < 0;
    if (low && !core.moneyLow.includes(id)) { core.moneyLow.push(id); core.pending.push({ kind: 'money-low', date: { ...world.date }, text: world.orgs[id].name + ' is out of money' }); }
    if (!low) core.moneyLow = core.moneyLow.filter(x => x !== id);
  }
  if (week >= 52) rollover(world, ctx); else world.date = { year: world.date.year, week: week + 1 };
  for (const item of world.inbox) if (!item.answered && item.expires && before(item.expires, world.date)) item.answered = true;
  openWeek(world, ctx);
}

type Need = { setup: RaceSetup; full: boolean };
type End = { stopped: StopReason; eventId?: Id; mode?: 'watch' | 'calls' };

/** The loop itself. It hands every background race out and takes a result back, so it can run with or without waiting. */
function* run(world: World, to: AdvanceTo, data: WorldData, options: AdvanceOptions): Generator<Need, End, RaceResult> {
  const ctx = makeCtx(world, data), core = coreOf(world);
  const startYear = world.date.year, startWeek = world.date.week;
  const inboxSeen = new Set(world.inbox.map(i => i.id));
  core.pending = [];
  if (to.until === 'date' && reached(world.date, to.date)) return { stopped: { kind: 'date', date: { ...world.date } } };
  for (let guard = 0; guard < 60 * 53; guard++) {
    for (const event of openEvents(world, data)) {
      const def = seriesDef(data, event.seriesId);
      const mine = mineIn(world, event), pick = world.player.picks?.[event.id];
      if (!def.resultsOnly && !core.asked.includes(event.id)) {
        const kind = mine && (world.player.stops['my-race'] || to.until === 'next-event') ? 'my-race' as const
          : event.crown && pick !== false && world.player.stops['crown-jewel'] ? 'crown-jewel' as const
          // A race that was picked by itself is never skipped over.
          : toWatch(world, event) && (pick || to.until === 'next-event') ? 'event' as const : null;
        if (kind) {
          core.asked.push(event.id);
          return { stopped: { kind, date: { ...world.date }, eventId: event.id, text: def.short + ': ' + event.name }, eventId: event.id, mode: mine ? 'calls' : 'watch' };
        }
      }
      const setup = setupFor(world, data, event, ctx);
      const result = yield { setup, full: !!options.fullRaces?.includes(event.seriesId) };
      score(world, data, ctx, event, setup, result);
    }
    endWeek(world, ctx);
    options.onProgress?.({ date: { ...world.date }, done: guard + 1, of: to.until === 'date' ? Math.max(1, (to.date.year - startYear) * 52 + to.date.week - startWeek) : 0 });
    // Why stop here?
    for (const item of world.inbox) if (!inboxSeen.has(item.id) && !item.answered) { inboxSeen.add(item.id); core.pending.push({ kind: 'offer', date: { ...world.date }, inboxId: item.id }); }
    for (const m of modules) { const s = m.stops?.(world, ctx); if (s) core.pending.push(s); }
    const stop = core.pending.find(s => s.kind === 'decision' || s.kind === 'date' || s.kind === 'event' || world.player.stops[s.kind as keyof World['player']['stops']]);
    const seasonOver = core.pending.some(s => s.kind === 'season-end');
    core.pending = [];
    if (stop) return { stopped: stop };
    if (to.until === 'season-end' && seasonOver) return { stopped: { kind: 'season-end', date: { ...world.date } } };
    if (to.until === 'date' && reached(world.date, to.date)) return { stopped: { kind: 'date', date: { ...world.date } } };
  }
  return { stopped: { kind: 'date', date: { ...world.date } } };
}

function finish(world: World, end: End, data: WorldData): { world: World; stopped: StopReason; ticket?: RaceTicket } {
  world.revision++;
  return { world, stopped: end.stopped, ...(end.eventId ? { ticket: ticketFor(world, end.eventId, end.mode ?? 'watch', data) } : {}) };
}

export async function advanceWorld(given: World, to: AdvanceTo, data: WorldData, options: AdvanceOptions = {}): Promise<{ world: World; stopped: StopReason; ticket?: RaceTicket }> {
  const world = options.own ? given : structuredClone(given);
  const loop = run(world, to, data, options);
  let step = loop.next();
  while (!step.done) step = loop.next(step.value.full ? await runSetup(step.value.setup, data) : quickRace(step.value.setup, data));
  return finish(world, step.value, data);
}

/** The same without waiting: every background race from the quick model. For scripts, tests and sample worlds. */
export function advanceQuick(given: World, to: AdvanceTo, data: WorldData, options: AdvanceOptions = {}): { world: World; stopped: StopReason; ticket?: RaceTicket } {
  const world = options.own ? given : structuredClone(given);
  const loop = run(world, to, data, options);
  let step = loop.next();
  while (!step.done) step = loop.next(quickRace(step.value.setup, data));
  return finish(world, step.value, data);
}
void isPlayers;
