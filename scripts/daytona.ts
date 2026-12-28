import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRace, TICK_RATE, TimelineBuffer, sampleChannel } from 'race-manager-3d-engine';
import { mixedLayout, mixedField, type MixedTrial } from '../src/race/multiclass.ts';
import { prepareContext } from '../src/race/context.ts';
import { startSession } from '../src/race/session.ts';
import { mixedRules } from '../src/rules/daytona.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';

const track = JSON.parse(await readFile('content/generated/parc-ferme/tracks/daytona.json', 'utf8'));
const ctx = { ...await prepareContext(prototypeRules, mixedLayout(track, 40)), rules: mixedRules };
assert.equal(ctx.track.def.id, 'daytona');
const slots = ctx.track.gridSlots(), road = ctx.track.paths.main;
assert.equal(slots.length, 40);
for (const [i, slot] of slots.entries()) {
  for (const other of slots.slice(0, i))
    assert.ok(Math.hypot(slot.x - other.x, slot.z - other.z) > 6);
  for (const dx of [-2.45, 2.45]) for (const dz of [-1, 1]) {
    const point = road.project(slot.x + dx * slot.tx - dz * slot.tz, slot.z + dx * slot.tz + dz * slot.tx);
    assert.ok(Math.abs(point.lateral) < road.halfAt(point.s), 'Grid corner outside asphalt at ' + i);
  }
}
const trial: MixedTrial = { format: 'mixed', track: 'daytona', model: 'audi', gt: 'viper', size: 20, laps: 12 };
const all = mixedField({ ...trial, size: 40 });
const ranges = { lmp900: [100, 105], gt1: [110, 118] };
const pace: { id: string; classId: string; laps: number[] }[] = [];
for (const entry of all.entries) {
  // No traffic or draft. Discard the standing start. Use the actual race
  // settings, including the driver's rating and seeded lap variation.
  const solo = createRace(ctx, { ...all, entries: [entry], laps: 4 }, { frames: 'none' });
  try {
    while (!solo.finished) solo.advance([]);
    const laps = solo.cars[0].lapTimes.slice(1);
    assert.equal(laps.length, 3);
    const [low, high] = ranges[entry.classId as keyof typeof ranges];
    for (const t of laps) assert.ok(t >= low && t <= high, entry.entryId + ' out of range at ' + t);
    pace.push({ id: entry.entryId, classId: entry.classId, laps });
  } finally { solo.dispose(); }
}
const targets = Object.keys(ranges).map(id => {
  const times = pace.filter(c => c.classId === id).flatMap(c => c.laps);
  return { id, laps: times.length, min: Math.min(...times), max: Math.max(...times) };
});
console.log('Clear laps', targets);

function race(settings: MixedTrial, watched: boolean) {
  const field = mixedField(settings);
  const session = startSession(ctx, watched, undefined, field);
  const step = watched ? 389 : 1200;
  let passes = 0;
  const timeline = watched ? new TimelineBuffer(session.info) : null;
  timeline?.addFrame(0, session.initial());
  const flagged = new Set<number>();
  try {
    for (let tick = step; ; tick += step) {
      const packet = session.advance(tick);
      passes += packet.events.filter(e => e.type === 'overtake').length;
      if (timeline) for (const { tick, frame } of packet.frames) {
        timeline.addFrame(tick, frame);
        for (const [car, seat] of field.entries.entries()) {
          const chaser = sampleChannel(timeline, tick / TICK_RATE, car, 'blue');
          if (!chaser) continue;
          assert.equal(field.entries[chaser - 1].classId, 'lmp900');
          assert.equal(seat.classId, 'gt1');
          if (!flagged.size) console.log('First blue flag', tick / TICK_RATE, car);
          flagged.add(car);
        }
      }
      if (!packet.result) continue;
      const { result } = packet;
      const rows = result.classification;
      assert.equal(rows.length, settings.size);
      assert.equal(rows[0].lapTimes.length, settings.laps);
      assert.ok(rows.every(c => c.status === 'finished' && c.lapTimes.length + c.lapsDown === settings.laps));
      if (watched) {
        console.log('GT1 drivers shown blue flags', flagged.size);
        assert.ok(flagged.size > 0);
      }
      const classes = Object.keys(ranges).map(id => {
        const cars = rows.filter(c => field.entries[c.car].classId === id);
        assert.equal(cars.length, settings.size / 2);
        return { id, winner: cars[0].entryId, time: cars[0].finishTime, laps: cars[0].lapTimes.length,
          lapped: cars.filter(c => c.lapsDown > 0).length, fastest: Math.min(...cars.flatMap(c => c.lapTimes)) };
      });
      if (settings.laps === 12) assert.ok(classes[1].lapped > 0);
      return { result, report: { settings, ticks: result.ticks, seconds: result.ticks / TICK_RATE,
        checksum: result.checksum, classes, passes } };
    }
  } finally { session.dispose(); }
}
const races = [];
for (const settings of [trial, { ...trial, size: 40, laps: 5, model: 'nissan', gt: 'nissan' } as const]) {
  const run = race(settings, false);
  console.log(run.report);
  if (settings.size === 20) assert.deepEqual(race(settings, true), run);
  races.push(run.report);
}
await mkdir('captures', { recursive: true });
await writeFile('captures/daytona.json', JSON.stringify({ targets, races, pace }, null, 2) + '\n');
