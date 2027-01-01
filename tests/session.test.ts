import test from 'node:test';
import assert from 'node:assert/strict';
import { TimelineBuffer } from 'race-manager-3d-engine';
import { setup, teams } from '../src/race/grid.ts';
import { prepareContext } from '../src/race/context.ts';
import { prototypeField } from '../src/race/prototypes.ts';
import { headless, startSession } from '../src/race/session.ts';
import expected from '../docs/evidence/m1race.json' with { type: 'json' };
import sources from '../content/sources.json' with { type: 'json' };

test('M1 grid assigns twelve distinct numbered factory seats', () => {
  const entries = setup.entries;
  assert.equal(entries.length, 12);
  for (const model of Object.keys(teams))
    assert.equal(entries.filter(e => e.model === model).length, 3);
  for (const key of ['seatId', 'entryId', 'livery'] as const)
    assert.equal(new Set(entries.map(e => e[key])).size, 12);
  for (const key of ['id', 'number', 'code'] as const)
    assert.equal(new Set(entries.map(e => e.driver[key])).size, 12);
  for (const e of entries) {
    assert(e.livery.startsWith(teams[e.model].id + '-'));
    assert('livery-garage/liveries/class-1/' + e.livery + '.webp' in sources.sha256);
  }
});

test('M1 headless and irregular playback requests produce the same five-lap result', async () => {
  const ctx = await prepareContext();
  const wrongClass = prototypeField({ track: 'hockenheim', model: 'audi', format: 'lmp900' });
  assert.throws(() => startSession(ctx, false, undefined, wrongClass), /vehicle class/);
  for (const entry of wrongClass.entries) entry.classId = 'gt1';
  assert.throws(() => startSession(ctx, false, undefined, wrongClass), /vehicle class/);
  const reference = headless(ctx);
  assert.deepEqual(reference, expected);
  assert.equal(reference.classification.length, 12);
  for (const row of reference.classification) {
    assert.equal(row.status, 'finished');
    assert.equal(row.lapTimes.length, 5);
    assert.equal(row.entryId, setup.entries[row.car].entryId);
  }
  const session = startSession(ctx, true);
  try {
    const tl = new TimelineBuffer(session.info);
    tl.addFrame(0, session.initial());
    assert.throws(() => session.advance(-1), /Invalid target/);
    assert.throws(() => session.advance(1.5), /Invalid target/);
    assert.equal(session.advance(0).frames.length, 0);
    let tick = 0;
    for (let step = 0, target = 0; ; step++) {
      target += [61, 299, 1500][step % 3];
      const packet = session.advance(target);
      for (const f of packet.frames) {
        tick += session.info.frameTicks;
        assert.equal(f.tick, tick);
        tl.addFrame(tick, f.frame);
      }
      tl.addEvents(packet.events);
      if (packet.result) {
        assert(reference.ticks - tick < session.info.frameTicks);
        assert.deepEqual(packet.result, reference);
        // Count confirmed passes at the time of the move, not its later confirmation tick.
        const crossings = tl.events.filter(e => e.type === 'lap');
        const passes = Array.from({ length: setup.laps }, () => 0);
        for (const e of tl.events) {
          if (e.type === 'overtake') passes[crossings.filter(lap => lap.t <= e.t).length]++;
        }
        assert.deepEqual(passes, [15, 0, 1, 0, 0]);
        break;
      }
    }
  } finally {
    session.dispose();
  }
});
