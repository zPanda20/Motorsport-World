// Plays a mixed race through the race view's own camera code without a
// browser, at a steady 60 pictures a second, and measures how smoothly the
// car on air moves across the picture. `npm run jitter -- le-mans --size=40`.
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import * as THREE from 'three';
import { TimelineBuffer, Track, sampleCar, standingsAt, TICK_RATE, type TrackDef } from 'race-manager-3d-engine';
import { LiveDirector, PlaybackClock, REACH, buildCameraSpots, trackWorld, type Shot } from 'race-manager-3d-engine/director';
import { CameraRig } from 'race-manager-3d-engine/render';
import { prepareContext } from '../src/race/context.ts';
import { mixedField, mixedLayout, type MixedTrial } from '../src/race/multiclass.ts';
import { startSession } from '../src/race/session.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { raceControl } from '../src/rules/control.ts';
import { SteadyCamera } from '../src/view/steady.ts';
import { leadFights, leadFirst } from '../src/view/tv.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: number) => Number(args.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? fallback);
const trackId = args.find(a => !a.startsWith('--')) ?? 'le-mans';
const size = option('size', 40) as 20 | 40, laps = option('laps', 5), seed = option('seed', 27);
const speed = option('speed', 1), until = option('until', Infinity), fps = option('fps', 60);
// --plain is the engine's own glide, for comparison.
const fixed = !args.includes('--plain');
// Pictures arrive on the screen's beat. A late one takes two or three beats.
const uneven = args.includes('--uneven');
let state = 12345;
const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;

const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/' + trackId + '.json', 'utf8'));
const cameras = JSON.parse(await readFile('content/generated/parc-ferme/tracks/cameras/' + trackId + '.json', 'utf8'));
const settings = { format: 'mixed', track: trackId, seed, model: 'audi', gt: 'viper', size, laps } as MixedTrial;
const field = mixedField(settings);
const layout = mixedLayout(def, size);
const ctx = { ...await prepareContext(prototypeRules, layout), rules: raceControl('auto', trackId, size) };
const session = startSession(ctx, true, undefined, field);

const track = new Track({ ...layout, cameras } as unknown as TrackDef);
const spots = buildCameraSpots(track, trackWorld(track, []));
const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.3, 6000);
const stage = { camera, groundAt: (x: number, z: number) => track.heightAt(x, z), heightPx: () => 1080 };
const rig = new CameraRig(stage, track, spots, null, { chase: 8, rear: 7 });
const steady = new SteadyCamera(rig, camera);
const cam = fixed ? steady : rig;

const tl = new TimelineBuffer(session.info);
tl.addFrame(0, session.initial());
let done = false, simMs = 0, simSeconds = 0;
function fill(to: number) {
  const tick = Math.ceil(to * TICK_RATE);
  const before = performance.now();
  const packet = session.advance(tick);
  simMs += performance.now() - before;
  simSeconds = tick / TICK_RATE;
  for (const f of packet.frames) tl.addFrame(f.tick, f.frame);
  tl.addEvents(packet.events);
  if (packet.result) { tl.finish(packet.result.classification); done = true; }
}

const clock = new PlaybackClock();
clock.speed = speed;
fill(4 + speed);
const classOf = (car: number) => field.entries[car].classId;
const tv = leadFirst(classOf);
// --old is the engine's own order of importance, for comparison.
const old = args.includes('--old');
const director = old ? new LiveDirector(tl, track, spots) : new LiveDirector(tl, track, spots, tv.focus, tv.config);
const air = { fight: 0, onIt: 0, all: 0, leaders: 0 };
let watched = -Infinity;
let previous: Shot | undefined, lostSpot = false;
const beat = 1 / fps;
const point = new THREE.Vector3();
type Sample = { dt: number; t: number; x: number; y: number; cam: string; cut: boolean; car: number; fov: number };
const samples: Sample[] = [];
const kinds: Record<string, number> = {};
const cost = { director: [] as number[], rig: [] as number[] };
while (!(done && clock.finished) && clock.t < until) {
  if (!done && tl.newest - clock.t < (4 + speed) / 2) fill(clock.t + 4 + speed);
  clock.end = tl.newest;
  const roll = uneven ? random() : 1;
  const dt = beat * (roll < 0.01 ? 3 : roll < 0.08 ? 2 : 1);
  const elapsed = clock.advance(dt);
  if (clock.t - watched >= 0.5) { tv.watch(standingsAt(tl, clock.t)); watched = clock.t; }
  const t0 = performance.now();
  const shot = director.update(clock.t, dt);
  cost.director.push(performance.now() - t0);
  const car = shot.car;
  // After the start: is there a fight for a lead, and is the picture on it?
  if (clock.t > tl.startTime + 20) {
    const fights = tv.focus.length ? tv.focus : leadFights(standingsAt(tl, clock.t), classOf);
    const subjects = [shot.car, shot.moment.car, shot.moment.rival];
    air.all += dt;
    if (fights.length) air.fight += dt;
    if (fights.length && subjects.some(c => c !== undefined && fights.includes(c))) air.onIt += dt;
  }
  let cut = false;
  if (shot !== previous) {
    lostSpot = false;
    cam.cutTo(shot.cam, shot.spot);
    cut = true;
    kinds[shot.moment.kind] = (kinds[shot.moment.kind] ?? 0) + 1;
  }
  previous = shot;
  if (shot.spot && !lostSpot) {
    const target = sampleCar(tl, clock.t, car);
    if (Math.hypot(shot.spot.x - target.x, shot.spot.z - target.z) > REACH) { lostSpot = true; cam.setMode('chase'); cut = true; }
  }
  const chasing = lostSpot || shot.cam === 'chase';
  if (elapsed === 0 || elapsed > 0.18 || (chasing && clock.speed > 1)) { cam.snap(); cut = true; }
  const spotBefore = rig.spot;
  const t1 = performance.now();
  cam.update(tl, clock.t, car, elapsed);
  cost.rig.push(performance.now() - t1);
  if (rig.spot !== spotBefore) cut = true;
  camera.updateMatrixWorld();
  const s = sampleCar(tl, clock.t, car);
  point.set(s.x, s.y + 0.6, s.z).project(camera);
  samples.push({ dt, t: clock.t, x: point.x, y: point.y, cam: lostSpot ? 'chase' : shot.cam, cut, car, fov: camera.fov });
}
session.dispose();

// A jolt: the car's place in the picture changes its speed by this share of the
// picture's half width from one frame to the next, with no cut near it.
const JOLT = 0.012;
const jolts: { t: number; cam: string; size: number }[] = [];
const byCam: Record<string, { frames: number; jolts: number; worst: number }> = {};
for (let i = 2; i < samples.length; i++) {
  const [a, b, c] = [samples[i - 2], samples[i - 1], samples[i]];
  const stat = byCam[c.cam] ??= { frames: 0, jolts: 0, worst: 0 };
  stat.frames++;
  if (samples.slice(Math.max(0, i - 4), i + 1).some(f => f.cut)) continue;
  // The change in the car's speed across the picture, per steady beat.
  const jolt = Math.hypot((c.x - b.x) / c.dt - (b.x - a.x) / b.dt, (c.y - b.y) / c.dt - (b.y - a.y) / b.dt) * beat;
  stat.worst = Math.max(stat.worst, jolt);
  if (jolt > JOLT) { stat.jolts++; jolts.push({ t: c.t, cam: c.cam, size: jolt }); }
}
// Jolts within half a second are one moment the viewer notices.
const moments = jolts.filter((j, i) => !i || j.t - jolts[i - 1].t > 0.5).length;
const slow = (ms: number[]) => ({ over2: ms.filter(m => m > 2).length, over8: ms.filter(m => m > 8).length, worst: Math.max(...ms) });
const report = {
  mainThreadMs: { director: slow(cost.director), rig: slow(cost.rig) }, spots: spots.length, events: tl.events.length,
  settings, speed, fps, camera: fixed ? 'steady' : 'plain', uneven, old,
  leadFightOnAir: { secondsWithAFight: Math.round(air.fight), ofRace: air.fight / air.all, shown: air.onIt / air.fight }, seconds: clock.t, frames: samples.length, shots: kinds,
  simRatio: simSeconds / (simMs / 1000), jolts: jolts.length, moments, perMinute: moments / (clock.t / 60), byCam,
  worst: [...jolts].sort((a, b) => b.size - a.size).slice(0, 12),
};
console.log(JSON.stringify(report, null, 1));
await mkdir('captures', { recursive: true });
await writeFile('captures/jitter' + (uneven ? '-uneven' : '') + (fixed ? '' : '-plain') + (old ? '-old' : '') + '.json', JSON.stringify(report, null, 2) + '\n');
