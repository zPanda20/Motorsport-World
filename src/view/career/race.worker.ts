// A race without a picture, in a thread of its own (ahead.ts). It gets the race and gives back the result: the world stays on the page.
import { data } from '../../universe/api.ts';
import { runSetup } from '../../universe/weekend.ts';
import type { RaceOrder, RaceResult, RaceSetup } from '../../universe/types.ts';

export type RaceRequest = { setup: RaceSetup; orders: RaceOrder[] };
export type RaceReply = { result: RaceResult } | { error: string };

onmessage = async ({ data: { setup, orders } }: MessageEvent<RaceRequest>) => {
  let reply: RaceReply;
  try { reply = { result: await runSetup(setup, data, orders) }; }
  catch (error) { reply = { error: error instanceof Error ? error.message : String(error) }; }
  postMessage(reply);
};
