// Time passes here, so that the page stays quick. One week at a time: the player can stop it at any week.
import { advance, simulate } from '../../universe/api.ts';
import type { AdvanceTo, RaceOrder, RaceTicket, StopReason, World, WorldDate } from '../../universe/types.ts';

export type ClockRequest = { type: 'advance'; world: World; to: AdvanceTo } | { type: 'simulate'; world: World; ticket: RaceTicket; orders?: RaceOrder[] } | { type: 'halt' };
export type ClockReply = { type: 'progress'; date: WorldDate; text?: string }
  | { type: 'done'; world: World; stopped?: StopReason; ticket?: RaceTicket } | { type: 'error'; message: string };

const post = (reply: ClockReply) => postMessage(reply);
let halt = false;
const breathe = () => new Promise<void>(resolve => setTimeout(resolve));

async function run(world: World, to: AdvanceTo) {
  halt = false;
  if (to.until === 'next-event') {
    const { world: next, stopped, ticket } = await advance(world, to, { own: true });
    return post({ type: 'done', world: next, stopped, ticket });
  }
  // The page sent this worker a copy, so it is changed as it is. A month at a time: a stop still ends the call in its own week.
  const wasWinter = world.phase === 'winter', started = world.date.year;
  for (;;) {
    const { year, week } = world.date;
    const step: WorldDate = week + 4 > 52 ? { year: year + 1, week: 1 } : { year, week: Math.min(week + 4, week < 49 && to.until === 'season-end' ? 49 : 52) };
    // The last step carries the player's own target, so that its reason is the one shown.
    const last = to.until === 'date' && (step.year > to.date.year || step.year === to.date.year && step.week >= to.date.week);
    const { world: next, stopped, ticket } = await advance(world, last ? to : { until: 'date', date: step }, { own: true, onProgress: ({ date }) => post({ type: 'progress', date }) });
    const stuck = next.date.year === year && next.date.week === week;
    world = next;
    const over = to.until === 'season-end' && world.phase === 'winter' && (!wasWinter || world.date.year > started);
    if (over) return post({ type: 'done', world, stopped: stopped.kind === 'date' ? { kind: 'season-end', date: { ...world.date } } : stopped, ticket });
    if (last || stuck || ticket || halt || stopped.kind !== 'date') return post({ type: 'done', world, stopped, ticket });
    await breathe();
  }
}

onmessage = async ({ data }: MessageEvent<ClockRequest>) => {
  try {
    if (data.type === 'halt') halt = true;
    else if (data.type === 'advance') await run(data.world, data.to);
    else post({ type: 'done', world: await simulate(data.world, data.ticket, data.orders) });
  } catch (error) { post({ type: 'error', message: error instanceof Error ? error.message : String(error) }); }
};
