import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { TimelineBuffer, sampleCar } from 'race-manager-3d-engine';
import { startOpenSession } from '../src/race/openSession.ts';
import { trialSetup } from '../src/race/openTrial.ts';
import { speedLevel } from '../src/view/soundLevel.ts';
import { readRecordings } from '../content/generated/parc-ferme-gen4/client/src/audio/cycles.ts';
import { RaceMixer } from '../content/generated/parc-ferme-gen4/client/src/audio/mixer.ts';
import { C, CAR_STRIDE } from '../content/generated/parc-ferme-gen4/client/src/audio/protocol.ts';
import { RaceSound } from '../content/generated/parc-ferme-gen4/client/src/audio/raceSound.ts';

const RATE = 48000;
const wav = async (name: string) => Uint8Array.from(await readFile(new URL('../content/generated/parc-ferme-gen4/assets/sounds/' + name + '.wav', import.meta.url))).buffer;

test('a stock car race is heard from the camera: four gears, no clipping, and silence while it is paused', async () => {
  const session = await startOpenSession(trialSetup({ format: 'open', cls: 'stock', era: 'early-2000s', track: 'daytona-oval', laps: 2, seed: 27 }));
  const tl = new TimelineBuffer(session.info);
  tl.addFrame(0, session.initial());
  for (const { tick, frame } of session.advance(60 * 45, []).frames) tl.addFrame(tick, frame);
  session.dispose();

  const mixer = new RaceMixer(RATE);
  mixer.message({ type: 'recordings', recordings: readRecordings(await wav('v12'), await wav('v8')) });
  let rows: Float32Array = new Float32Array();
  const sound = new RaceSound(Array.from({ length: tl.carCount }, () => 'v8' as const), m => { if (m.type === 'frame') rows = m.cars; mixer.message(m); });
  const n = RATE / 60, left = new Float32Array(n), right = new Float32Array(n);
  let sum = 0, peak = 0;
  const listen = () => {
    mixer.process(left, right, n);
    for (const v of [...left, ...right]) { sum += v * v; peak = Math.max(peak, Math.abs(v)); }
  };
  const drive = (from: number, until: number) => {
    sum = peak = 0;
    for (let t = from; t < until; t += 1 / 60) {
      const cars = Array.from({ length: tl.carCount }, (_, i) => sampleCar(tl, t, i)), on = cars[0];
      const [fx, fz] = [Math.sin(on.yaw), Math.cos(on.yaw)];
      sound.update(tl, t, cars, 0, { x: on.x - fx * 8, y: 3, z: on.z - fz * 8, fx, fz, fov: 50 }, 1 / 60);
      listen();
    }
    return Math.sqrt(sum / (2 * RATE * (until - from)));
  };
  const flatOut = (drive(tl.startTime, tl.startTime + 2), drive(36, 38));
  assert.ok(flatOut > 0.05 && peak < 1, 'loudness ' + flatOut + ', peak ' + peak);
  assert.equal(rows.length, tl.carCount * CAR_STRIDE);
  assert.equal(rows[C.gear], 4);
  assert.ok(rows[C.rpm] > 8000 && rows[C.load] > 0.5, 'flat out on the oval');
  // Paused, the page draws nothing new and sends nothing.
  for (let i = 0; i < 60; i++) listen();
  sum = 0;
  listen();
  assert.ok(Math.sqrt(sum / (2 * n)) < 0.001);
});

test('a race played faster is quieter, never louder', () => {
  const levels = [1, 3, 6, 12, 30].map(speedLevel);
  assert.equal(levels[1], 1);
  assert.deepEqual(levels, [...levels].sort((a, b) => b - a));
  assert.ok(levels.at(-1)! > 0);
});
