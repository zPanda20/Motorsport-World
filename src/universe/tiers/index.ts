// Tiers and rival teams: promotion and relegation, and what the other teams do between seasons.
// One module, registered in ../modules.ts. Its state is world.modules.tiers.
import type { Ctx, Decision, SeasonSummary, StopReason, Verdict, World, WorldModule } from '../types.ts';
import { runHiring } from './hiring.ts';
import { firstInLine, runTiers } from './promotion.ts';
import { runRivals, updateHealth, updateReputation } from './rivals.ts';
import { answerKey, stateOf, TIERS } from './state.ts';

export * from './state.ts';
export { firstInLine, tiersOf } from './promotion.ts';
export { gridRange } from './rivals.ts';
export { driverValue } from './hiring.ts';

const OFFER = 'tiers/promotion-offer';

/** The player's open promotion offers this winter. */
function openOffers(world: World) {
  return world.inbox.filter(i => i.type === OFFER && !i.answered);
}

function answer(world: World, d: Decision): Verdict {
  const { orgId, seriesId, classId } = d as Decision & { seriesId?: string; classId?: string };
  if (!orgId || !seriesId || !classId || typeof d.accept !== 'boolean') return { ok: false, reason: 'Say which team, series and class, and whether you accept.' };
  if (world.orgs[orgId]?.owner !== 'player') return { ok: false, reason: 'That is not your team.' };
  const open = openOffers(world).find(i => i.refs.orgId === orgId && i.refs.seriesId === seriesId && i.values?.classId === classId);
  if (!open) return { ok: false, reason: 'There is no open promotion offer for that team.' };
  return { ok: true, note: d.accept ? 'The team moves up for next season.' : 'The place is offered to the next team. Refusing costs nothing.' };
}

export const tiers: WorldModule = {
  id: TIERS,
  init(world, ctx) {
    stateOf(world);
    for (const st of Object.values(world.series)) if (!(st.health > 0)) st.health = 65;
    updateHealth(world, ctx.data, world.date.year - 1, ctx);
  },
  // Week 48: standings are final. Ask the player about any place they are first in line for.
  seasonEnd(world: World, summary: SeasonSummary, ctx: Ctx) {
    updateReputation(world, ctx.data, summary.year);
    for (const o of firstInLine(world, ctx.data, summary.year)) {
      if (world.orgs[o.orgId]?.owner !== 'player') continue;
      ctx.ask({ type: OFFER, refs: { orgId: o.orgId, seriesId: o.seriesId }, values: { classId: o.classId, from: o.from, year: summary.year }, expires: { year: summary.year, week: 50 } });
    }
  },
  // Week 50: tiers move, then the other teams act, then they sign drivers for the cars they have.
  winter(world: World, summary: SeasonSummary, ctx: Ctx) {
    runTiers(world, ctx.data, summary, ctx);
    runRivals(world, ctx.data, summary, ctx);
    runHiring(world, ctx.data, summary, ctx);
    for (const i of openOffers(world)) i.answered = true;
  },
  check: { 'tiers/answer-promotion': (world, d) => answer(world, d) },
  apply: {
    'tiers/answer-promotion': (world, d) => {
      const v = answer(world, d);
      if (!v.ok) throw Error(v.reason);
      const { orgId, seriesId, classId } = d as Decision & { seriesId: string; classId: string };
      const open = openOffers(world).find(i => i.refs.orgId === orgId && i.refs.seriesId === seriesId && i.values?.classId === classId)!;
      stateOf(world).answers[answerKey(Number(open.values!.year), orgId!, seriesId, classId)] = d.accept ? 'accept' : 'refuse';
      open.answered = true;
    },
  },
  stops(world): StopReason | null {
    const open = openOffers(world)[0];
    return open && world.player.stops.promotion ? { kind: 'promotion', date: world.date, inboxId: open.id } : null;
  },
};
