import assert from 'node:assert/strict';
import test from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import type { TimelineView } from 'race-manager-3d-engine';
import type { CameraRig } from 'race-manager-3d-engine/render';
import { SteadyCamera } from '../src/view/steady.ts';

// The engine's chase camera in one line: glide after a car doing 306 km/h.
const SPEED = 85, RATE = 10;
function glider(camera: PerspectiveCamera) {
  let cut = true;
  const goal = new Vector3();
  const rig = {
    spot: null,
    snap() { cut = true; },
    setMode() { cut = true; },
    cutTo() { cut = true; },
    update(_tl: TimelineView, t: number, _car: number, dt: number) {
      goal.set(0, 3, t * SPEED - 8);
      camera.position.lerp(goal, cut ? 1 : 1 - Math.exp(-dt * RATE));
      cut = false;
    },
  };
  return rig as unknown as CameraRig;
}

// How much the camera's distance to its car changes over uneven pictures (m).
function wander(steady: boolean) {
  const camera = new PerspectiveCamera();
  const rig = glider(camera);
  const view = steady ? new SteadyCamera(rig, camera) : rig;
  const tl = {} as TimelineView;
  let t = 0, low = Infinity, high = -Infinity;
  for (let i = 0; i < 600; i++) {
    // Mostly one beat of a 60 Hz screen, sometimes two or three.
    const dt = (i % 13 === 5 ? 2 : i % 47 === 9 ? 3 : 1) / 60;
    t += dt;
    view.update(tl, t, 0, dt);
    if (i < 120) continue;
    const behind = t * SPEED - camera.position.z;
    low = Math.min(low, behind);
    high = Math.max(high, behind);
  }
  return high - low;
}

test('a late picture does not move the camera against its car', () => {
  assert.ok(wander(false) > 0.5, 'the plain glide should show the fault');
  assert.ok(wander(true) < 0.02, 'steady camera wandered ' + wander(true).toFixed(3) + ' m');
});

test('a cut, a pause and a jump back are not glided over', () => {
  const camera = new PerspectiveCamera();
  const view = new SteadyCamera(glider(camera), camera);
  const tl = {} as TimelineView;
  view.update(tl, 10, 0, 1 / 60);
  assert.equal(camera.position.z, 10 * SPEED - 8);
  view.update(tl, 10.5, 0, 0.5);
  view.cutTo('chase', null);
  view.update(tl, 10.6, 0, 0.1);
  assert.equal(camera.position.z, 10.6 * SPEED - 8);
  view.update(tl, 10.6, 0, 0);
  assert.equal(camera.position.z, 10.6 * SPEED - 8);
  view.update(tl, 4, 0, 1 / 60);
  assert.equal(camera.position.z, 4 * SPEED - 8);
});
