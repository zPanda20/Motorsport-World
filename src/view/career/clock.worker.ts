// Time passes here, so that the page stays quick. One week at a time: the player can stop it at any week.
import { advance, simulate } from '../../universe/api.ts';
import type { AdvanceTo, RaceTicket, StopReason, World, WorldDate } from '../../universe/types.ts';

export type ClockRequest = { type: 'advance'; world: World; to: AdvanceTo } | { type: 'simulate'; world: World; ticket: RaceTicket } | { type: 'halt' };
export type ClockReply = { type: 'progress'; date: WorldDate; text?: string }
  | { type: 'done'; world: World; stopped?: StopReason; ticket?: RaceTicket } | { type: 'error'; message: string };

const post = (reply: ClockReply) => postMessage(reply);
let halt = false;
const breathe = () => new Promise<void>(resolve => setTimeout(resolve));

async function run(world: World, to: AdvanceTo) {
  halt = false;
  if (to.until === 'next-event') {
    const { world: next, stopped, ticket } = await advance(world, to);
    return post({ type: 'done', world: next, stopped, ticket });
  }
  for (;;) {
    const { year, week } = world.date;
    const nextWeek: WorldDate = week >= 52 ? { year: year + 1, week: 1 } : { year, week: week + 1 };
    // The last step carries the player's own target, so that its reason is the one shown.
    const last = to.until === 'date' && (nextWeek.year > to.date.year || nextWeek.year === to.date.year && nextWeek.week >= to.date.week);
    const { world: next, stopped, ticket } = await advance(world, last ? to : { until: 'date', date: nextWeek });
    const stuck = next.date.year === year && next.date.week === week;
    world = next;
    const yearOver = to.until === 'season-end' && world.date.year > year;
    if (last || stuck || ticket || yearOver || halt || stopped.kind !== 'date') return post({ type: 'done', world, stopped, ticket });
    post({ type: 'progress', date: world.date });
    await breathe();
  }
}

onmessage = async ({ data }: MessageEvent<ClockRequest>) => {
  try {
    if (data.type === 'halt') halt = true;
    else if (data.type === 'advance') await run(data.world, data.to);
    else post({ type: 'done', world: await simulate(data.world, data.ticket) });
  } catch (error) { post({ type: 'error', message: error instanceof Error ? error.message : String(error) }); }
};
