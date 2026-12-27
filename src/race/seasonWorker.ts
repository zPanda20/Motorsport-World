import { simulate } from './championship.ts';
import { savedEvent, type SessionRef } from './savedEvent.ts';
import { commit, load } from '../storage/season.ts';
import { lockPlan, type Report } from '../world/season.ts';
import { transition, type Transition } from '../world/years.ts';
import type { Plan } from '../world/career.ts';

export type Request = { type: 'winter'; revision: number; action: Transition }
  | { type: 'plan'; slot?: 'career' | 'years'; revision: number; plan: Plan } | { type: 'run'; ref: SessionRef };
export type Reply = { progress: number } | { report: Report } | { locked: number } | { error: string };
const send = (message: Reply) => self.postMessage(message);
self.onmessage = async ({ data }: MessageEvent<Request>) => {
  try {
    if (data.type === 'plan' || data.type === 'winter') {
      const { season, revision } = await load(data.type === 'winter' ? 'years' : data.slot ?? 'career');
      if (data.revision !== revision) throw Error('Season changed. Reload before continuing.');
      const next = data.type === 'winter' ? transition(season, data.action) : lockPlan(season, data.plan);
      send({ locked: await commit(next, revision) });
      return;
    }
    if (data.type !== 'run') throw Error('Unknown request');
    const { event } = await savedEvent(data.ref, false);
    const report = await simulate(event, progress => send({ progress }));
    send({ report });
  } catch (err) { send({ error: String(err) }); }
};
