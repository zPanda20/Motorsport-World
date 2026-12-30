// The one door for decisions. Modules bring their own types; the core has two for the player's settings.
import type { Ctx, Decision, Verdict, World, WorldData, WorldModule } from './types.ts';
import { followOwn, makeCtx } from './build.ts';
import { modules } from './modules.ts';
import { DEFAULT_STOPS } from './create.ts';

const coreModule: WorldModule = {
  id: 'core',
  check: {
    'player/stop': (_w, d) => typeof d.stop === 'string' && d.stop in DEFAULT_STOPS && typeof d.on === 'boolean' ? { ok: true } : { ok: false, reason: 'There is no such stop' },
    'player/follow': (w, d, ctx) => typeof d.seriesId === 'string' && ctx.data.series.some(s => s.id === d.seriesId) && w.series[d.seriesId as string] ? { ok: true } : { ok: false, reason: 'There is no such series' },
  },
  apply: {
    'player/stop': (w, d) => { w.player.stops[d.stop as keyof typeof DEFAULT_STOPS] = d.on as boolean; },
    'player/follow': (w, d) => {
      const id = d.seriesId as string;
      w.player.follows = w.player.follows.filter(s => s !== id);
      if (d.on !== false) w.player.follows.push(id);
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
