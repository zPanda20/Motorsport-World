import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';
import { passStats } from '../scripts/passStats.ts';

function pass(a: number, b: number, t: number): RaceEvent {
  return { type: 'overtake', cars: [a, b], t, tick: Math.round((t + 3) * TICK_RATE) };
}

test('count returns against the same pair, even if the return involved an incident', () => {
  const original = pass(12, 3, 200), reply = pass(3, 12, 215), other = pass(3, 4, 205);
  assert.deepEqual(passStats([reply, other, original], [original, other]), { quick: 1, within20: 1, pairs: 2 });
  assert.deepEqual(passStats([original, other], [original]), { quick: 0, within20: 0, pairs: 1 });
  assert.deepEqual(passStats([original, pass(3, 12, 215 + 1 / TICK_RATE)], [original]), { quick: 0, within20: 1, pairs: 1 });
});

test('include a reversal at twenty seconds, exclude the next tick', () => {
  const first = pass(0, 1, 121);
  assert.equal(passStats([first, pass(1, 0, 141)], [first]).within20, 1);
  assert.equal(passStats([first, pass(1, 0, 141 + 1 / TICK_RATE)], [first]).within20, 0);
});

test('each clean reversal can start another exchange without adding another pair', () => {
  const moves = [pass(0, 1, 230), pass(1, 0, 241), pass(0, 1, 252)];
  assert.deepEqual(passStats(moves, moves), { quick: 2, within20: 2, pairs: 1 });
  assert.deepEqual(passStats(moves, []), { quick: 0, within20: 0, pairs: 0 });
});
