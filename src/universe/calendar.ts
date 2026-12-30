// The season's calendar: every round of every open series, spread over its weeks.
import type { CalendarEvent, Ctx, World } from './types.ts';
import { cycleOf } from './build.ts';
import { shuffled } from './rng.ts';

export const LAST_RACE_WEEK = 47;

export function buildCalendar(world: World, ctx: Ctx, year: number): CalendarEvent[] {
  const out: CalendarEvent[] = [];
  for (const def of ctx.data.series) {
    const cycle = cycleOf(world, ctx.data, def.id);
    if (!cycle) continue;
    const rounds = cycle.rounds, pair = def.doubleHeaders ? 2 : 1, weekends = Math.ceil(rounds / pair);
    const jewels = (def.jewels ?? []).filter(j => j.round <= rounds);
    // Weeks: evenly between the first and last, bent so that a pinned round lands on its week.
    const anchors = new Map<number, number>([[0, def.weeks.first], [weekends - 1, Math.min(LAST_RACE_WEEK, def.weeks.last)]]);
    for (const j of jewels) if (j.week) anchors.set(Math.ceil(j.round / pair) - 1, j.week);
    const at = [...anchors.keys()].sort((a, b) => a - b);
    const weeks: number[] = [];
    for (let i = 0; i < weekends; i++) {
      const hi = at.find(a => a >= i)!, lo = [...at].reverse().find(a => a <= i)!;
      weeks.push(hi === lo ? anchors.get(lo)! : Math.round(anchors.get(lo)! + (anchors.get(hi)! - anchors.get(lo)!) * (i - lo) / (hi - lo)));
    }
    for (let i = 1; i < weekends; i++) if (weeks[i] <= weeks[i - 1] && !anchors.has(i)) weeks[i] = weeks[i - 1] + 1;
    for (let i = weekends - 2; i >= 0; i--) if (weeks[i] >= weeks[i + 1] && !anchors.has(i)) weeks[i] = weeks[i + 1] - 1;
    // Tracks: the fixed ones, then the pool in this season's order, round again if it runs out.
    const fixed = new Set(jewels.map(j => j.trackId));
    const pool = def.pool.filter(t => !fixed.has(t) && ctx.data.tracks.some(x => x.id === t));
    const rng = ctx.rng('calendar', def.id, year);
    let bag: string[] = [];
    const draw = (last?: string) => {
      if (!bag.length) bag = shuffled(pool, rng);
      if (bag.length > 1 && bag[bag.length - 1] === last) bag.unshift(bag.pop()!);
      return bag.pop() ?? [...fixed][0];
    };
    let last: string | undefined;
    for (let w = 0; w < weekends; w++) {
      let trackId: string | undefined;
      for (let k = 0; k < pair; k++) {
        const round = w * pair + k + 1;
        if (round > rounds) break;
        const jewel = jewels.find(j => j.round === round);
        trackId = jewel?.trackId ?? (k === 0 || !trackId ? draw(last) : trackId);
        last = trackId;
        const track = ctx.data.tracks.find(t => t.id === trackId)!;
        out.push({
          id: `${year}-${def.id}-r${round}`, year, seriesId: def.id, round, week: Math.max(1, Math.min(LAST_RACE_WEEK, weeks[w])), trackId,
          name: jewel?.name ?? track.name + (pair > 1 ? ' ' + (k + 1) : ''),
          ...(jewel?.crown ? { crown: jewel.crown } : {}), ...(jewel?.race ? { race: jewel.race } : {}), status: 'ahead',
        });
      }
    }
  }
  const order = new Map(ctx.data.series.map((s, i) => [s.id, i]));
  return out.sort((a, b) => a.week - b.week || order.get(a.seriesId)! - order.get(b.seriesId)! || a.round - b.round);
}
