// The one door for decisions. Modules bring their own types; the core has those for the player's settings.
import type { Ctx, Decision, Verdict, World, WorldData, WorldModule } from './types.ts';
import { followOwn, makeCtx } from './build.ts';
import { modules } from './modules.ts';
import { DEFAULT_STOPS } from './create.ts';

const coreModule: WorldModule = {
  id: 'core',
  check: {
    'player/stop': (_w, d) => typeof d.stop === 'string' && d.stop in DEFAULT_STOPS && typeof d.on === 'boolean' ? { ok: true } : { ok: false, reason: 'There is no such stop' },
    'player/follow': (w, d, ctx) => typeof d.seriesId === 'string' && ctx.data.series.some(s => s.id === d.seriesId) && w.series[d.seriesId as string] ? { ok: true } : { ok: false, reason: 'There is no such series' },
    // Which races to watch: { eventId, on } for one, { seriesId, on } for a whole series, { all: 'every' | 'crown' | 'none' } for the lot.
    'player/watch': (w, d, ctx) => ['every', 'crown', 'none'].includes(d.all as string) || typeof d.on === 'boolean' && (w.calendar.some(e => e.id === d.eventId) || ctx.data.series.some(s => s.id === d.seriesId && !s.resultsOnly && w.series[s.id]))
      ? { ok: true } : { ok: false, reason: 'There is no such race' },
  },
  apply: {
    'player/stop': (w, d) => { w.player.stops[d.stop as keyof typeof DEFAULT_STOPS] = d.on as boolean; },
    'player/follow': (w, d) => {
      const id = d.seriesId as string;
      w.player.follows = w.player.follows.filter(s => s !== id);
      if (d.on !== false) w.player.follows.push(id);
    },
    'player/watch': (w, d, ctx) => {
      const p = w.player;
      // Picks of past seasons and of the series that is switched as a whole say nothing any more.
      const drop = new Set(w.calendar.filter(e => d.all || e.seriesId === d.seriesId).map(e => e.id)), now = new Set(w.calendar.map(e => e.id));
      const picks = Object.fromEntries(Object.entries(p.picks ?? {}).filter(([id]) => now.has(id) && !drop.has(id)));
      if (d.all) {
        p.follows = d.all === 'every' ? ctx.data.series.filter(s => !s.resultsOnly && w.series[s.id]).map(s => s.id) : [];
        p.stops['crown-jewel'] = d.all !== 'none';
      } else if (d.seriesId) {
        p.follows = p.follows.filter(s => s !== d.seriesId);
        if (d.on) p.follows.push(d.seriesId as string);
        // Without the series, its Triple Crown race goes too.
        else for (const e of w.calendar) if (e.seriesId === d.seriesId && e.crown) picks[e.id] = false;
      } else picks[d.eventId as string] = d.on as boolean;
      p.picks = picks;
    },
  },
};
const owner = (type: string) => [coreModule, ...modules].find(m => m.check?.[type] || m.apply?.[type]);

function verdict(world: World, d: Decision, ctx: Ctx): Verdict {
  const m = owner(d?.type);
  if (!m) return { ok: false, reason: 'Nothing in this world understands "' + d?.type + '"' };
  try { return m.check?.[d.type]?.(world, d, ctx) ?? { ok: true }; }
  catch (error) { return { ok: false, reason: error instanceof Error ? error.message : String(error) }; }
}
export function checkDecision(world: World, d: Decision, data: WorldData): Verdict {
  // A check reads and never writes, so it gets the world itself: a page asks once per button.
  return verdict(world, d, makeCtx(world, data));
}
export function applyDecision(world: World, d: Decision, data: WorldData): World {
  const copy = structuredClone(world), ctx = makeCtx(copy, data);
  const v = verdict(copy, d, ctx);
  if (!v.ok) throw Error(v.reason);
  owner(d.type)!.apply?.[d.type]?.(copy, d, ctx);
  followOwn(copy);
  copy.revision++;
  return copy;
}
