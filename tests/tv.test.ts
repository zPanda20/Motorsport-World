import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { RaceEvent, Standing, TimelineView } from 'race-manager-3d-engine';
import { leadFights, leadFirst } from '../src/view/tv.ts';

// Cars 0 to 2 are prototypes, 3 to 5 GTs. Gaps are to the overall leader.
const order = (gaps: (number | null)[], cars = [0, 1, 2, 3, 4, 5]): Standing[] => gaps.map((gap, i) => ({
  position: i + 1, car: cars[i], gap, finished: false, retired: false, lap: 2, onBranch: false, branchDone: false,
}));
const classOf = (car: number) => car < 3 ? 'lmp900' : 'gt1';

test('the fights for the overall lead and for a class lead are found, down to the last car in the queue', () => {
  // Second is on the leader's tail, third is not. The GT leader has two behind it.
  assert.deepEqual(leadFights(order([null, 0.6, 4, 30, 30.4, 31.2]), classOf).sort(), [0, 1, 3, 4, 5]);
  // A leader alone is not a fight, and a scrap for third in class is not one for the lead.
  assert.deepEqual(leadFights(order([null, 3, 3.2, 30, 34, 34.1]), classOf), []);
});

test('a car in the pits or out of the race is not fighting for the lead', () => {
  const rows = order([null, 0.5, 0.9, 30, 30.3, 31]);
  rows[1].onBranch = true;
  rows[4].retired = true;
  assert.deepEqual(leadFights(rows, classOf), []);
});

test('the director favours the cars in a lead fight, and a pass for a class lead is a lead change', () => {
  const tv = leadFirst(classOf);
  tv.watch(order([null, 0.6, 4, 30, 30.4, 35]));
  assert.deepEqual([...tv.focus].sort(), [0, 1, 3, 4]);
  tv.watch(order([null, 3, 6, 30, 34, 38]));
  assert.deepEqual(tv.focus, []);
  assert.ok(tv.config.shots.focusBonus > 1.3);

  // Car 4 has just passed car 3 for the GT lead, fourth overall.
  const stride = 14;
  const frame = new Float32Array(6 * stride);
  [900, 800, 700, 590, 600, 500].forEach((progress, car) => { frame[car * stride + 7] = progress; });
  const tl = { carCount: 6, stride, frameCount: 1, frameDt: 1 / 30, frames: frame, events: [], results: [],
    channels: [], startTime: 0, splitStep: 50, firstReach: [], endTime: 0, laps: 5 } as unknown as TimelineView;
  const seen: [string, number | undefined][] = [];
  const add = (kind: string, _t: number, _car: number, details?: { position?: number }) => { seen.push([kind, details?.position]); };
  const pass = (cars: number[], value: number) => ({ type: 'overtake', t: 0, tick: 0, cars, value }) as unknown as RaceEvent;
  tv.config.events.overtake(pass([4, 3], 4), add, tl);
  // A pass for second in class counts as second, not as fifth overall.
  frame[5 * stride + 7] = 595;
  tv.config.events.overtake(pass([5, 3], 5), add, tl);
  // Between classes it stays what it was.
  tv.config.events.overtake(pass([4, 2], 3), add, tl);
  assert.deepEqual(seen, [['lead', 1], ['overtake', 2], ['overtake', 3]]);
});
