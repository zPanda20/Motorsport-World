// Races the staff run. The race starts in the background as soon as its page is open, so by the time the player hands
// it over it is often done. The same setup always gives the same result, so nobody can tell but by the wait.
// A race started ahead only counts if the race it is wanted for is still exactly that one, down to the last setting.
import type { RaceOrder, RaceResult, RaceSetup } from '../../universe/types.ts';
import type { RaceReply, RaceRequest } from './race.worker.ts';

type Runner = { postMessage(request: RaceRequest): void; terminate(): void; onmessage: ((e: MessageEvent<RaceReply>) => void) | null; onerror: ((e: ErrorEvent) => void) | null };
type Job = { key: string; result: Promise<RaceResult>; done: boolean; stop: () => void };
const makeWorker = (): Runner => new Worker(new URL('./race.worker.ts', import.meta.url), { type: 'module' });

export function raceAhead(make: () => Runner = makeWorker) {
  let job: Job | undefined;

  function start(key: string, setup: RaceSetup, orders: RaceOrder[]): Job {
    drop();
    const worker = make();
    const started: Job = { key, done: false, stop: () => worker.terminate(), result: new Promise((resolve, reject) => {
      worker.onmessage = ({ data }) => { if ('error' in data) reject(Error(data.error)); else { started.done = true; resolve(data.result); } worker.terminate(); };
      worker.onerror = e => { worker.terminate(); reject(Error(e.message || 'The race could not be run')); };
    }) };
    // Nobody may be waiting for it yet. A race that failed is forgotten, so that it is tried again when it is wanted.
    started.result.catch(() => { if (job === started) job = undefined; });
    worker.postMessage({ setup, orders });
    return job = started;
  }
  function drop() { if (job && !job.done) job.stop(); job = undefined; }

  return {
    /** This race may be wanted soon. */
    prepare(setup: RaceSetup) {
      const key = JSON.stringify(setup);
      if (job?.key !== key) start(key, setup, []);
    },
    /** The result of a race: the one that was started ahead if it is the same, else a new one. */
    run(setup: RaceSetup, orders: RaceOrder[] = []): Promise<RaceResult> {
      const key = JSON.stringify(setup) + (orders.length ? JSON.stringify(orders) : '');
      return (job?.key === key ? job : start(key, setup, orders)).result;
    },
    /** The player watches a race, or time passes: the computer is needed for that. A finished race is kept. */
    rest() { if (job && !job.done) drop(); },
  };
}
