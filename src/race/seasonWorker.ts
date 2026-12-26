import { simulate, type Event } from './championship.ts';
import type { Report } from '../world/season.ts';
export type Reply = { progress: number } | { report: Report } | { error: string };
const send = (message: Reply) => self.postMessage(message);
self.onmessage = async ({ data }: MessageEvent<Event>) => {
  try {
    const report = await simulate(data, progress => send({ progress }));
    send({ report });
  } catch (err) { send({ error: String(err) }); }
};
