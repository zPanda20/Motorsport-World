import { FLAG, sampleCar, type TimelineBuffer, type Track } from 'race-manager-3d-engine';
import type { CarField } from 'race-manager-3d-engine/render';

// The simulation pitches along velocity. On a steep oval a car can slide
// broadside, so resolve the bank into the body's axes at the rendered yaw.
// Preserve its plan heading, ride height, wheel motion and collision state.
export function bankField(field: CarField, track: Track, tl: TimelineBuffer, t: number) {
  const main = track.paths.main;
  field.cars.forEach(({ object }, i) => {
    const { flags, x, z, yaw, progress } = sampleCar(tl, t, i);
    if (flags & (FLAG.onBranch | FLAG.airborne)) return;
    const [nx, ny, nz] = track.normalAt(x, z, { path: 'main', s: main.wrap(progress) });
    const dx = Math.sin(yaw), dz = Math.cos(yaw);
    const pitch = Math.atan2(-nx * dx - nz * dz, ny);
    const roll = Math.asin(Math.max(-1, Math.min(1, nz * dx - nx * dz)));
    object.rotation.set(-pitch, yaw, roll, 'YXZ');
  });
}
