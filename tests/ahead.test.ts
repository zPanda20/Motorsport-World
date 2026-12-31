import assert from 'node:assert/strict';
import { test } from 'node:test';
import { raceAhead } from '../src/view/career/ahead.ts';
import type { RaceReply, RaceRequest } from '../src/view/career/race.worker.ts';
import type { RaceResult, RaceSetup } from '../src/universe/types.ts';

/** Workers that answer when the test says so. */
function garage() {
  const made: { asked?: RaceRequest; stopped: boolean; answer(reply: RaceReply): void }[] = [];
  const ahead = raceAhead(() => {
    const worker = {
      asked: undefined as RaceRequest | undefined, stopped: false,
      onmessage: null as ((e: MessageEvent<RaceReply>) => void) | null, onerror: null,
      postMessage(request: RaceRequest) { this.asked = request; }, terminate() { this.stopped = true; },
      answer(data: RaceReply) { this.onmessage?.({ data } as MessageEvent<RaceReply>); },
    };
    made.push(worker);
    return worker;
  });
  return { ahead, made };
}
const setup = (seed: number) => ({ id: 'race', seed, entries: [] }) as unknown as RaceSetup;
const result = (id: string) => ({ setupId: id }) as unknown as RaceResult;

test('a race that was started ahead is used once it is wanted, and only runs once', async () => {
  const { ahead, made } = garage();
  ahead.prepare(setup(1));
  ahead.prepare(setup(1));                 // the page is drawn again
  assert.equal(made.length, 1);
  const wanted = ahead.run(setup(1));      // before it is done
  made[0]!.answer({ result: result('one') });
  assert.deepEqual(await wanted, result('one'));
  assert.deepEqual(await ahead.run(setup(1)), result('one'));
  assert.equal(made.length, 1);
});

test('a race that changed is run again: other settings, or the calls the player made', async () => {
  const { ahead, made } = garage();
  ahead.prepare(setup(1));
  ahead.prepare(setup(2));
  assert.ok(made[0]!.stopped);
  const orders = [{ tick: 5 }] as unknown as RaceRequest['orders'];
  const wanted = ahead.run(setup(2), orders);
  assert.ok(made[1]!.stopped);
  assert.deepEqual(made[2]!.asked, { setup: setup(2), orders });
  made[2]!.answer({ result: result('mine') });
  assert.deepEqual(await wanted, result('mine'));
});

test('watching a race stops the one in the background, but a finished one is kept', async () => {
  const { ahead, made } = garage();
  ahead.prepare(setup(1));
  ahead.rest();
  assert.ok(made[0]!.stopped);
  ahead.prepare(setup(1));
  made[1]!.answer({ result: result('one') });
  ahead.rest();
  assert.deepEqual(await ahead.run(setup(1)), result('one'));
  assert.equal(made.length, 2);
});

test('a race that failed ahead is tried again when it is wanted', async () => {
  const { ahead, made } = garage();
  ahead.prepare(setup(1));
  made[0]!.answer({ error: 'no memory' });
  await new Promise(resolve => setTimeout(resolve));
  const wanted = ahead.run(setup(1));
  made[1]!.answer({ result: result('one') });
  assert.deepEqual(await wanted, result('one'));
});
