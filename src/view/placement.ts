import * as THREE from 'three';
import { roadLift, type Track } from 'race-manager-3d-engine';
import { placeOnGround, type RaceCar } from 'race-manager-3d-engine/render';
import turn from '../../content/generated/nordkurve.json';

export function positionCar(car: RaceCar, track: Track, road: THREE.Object3D, corner: boolean) {
  const { x, z, tx, tz } = corner ? turn : track.gridSlots()[0];
  const s = track.paths.main.project(x, z).s;
  placeOnGround(car.object, track, x, z, tx, tz, roadLift('main'), { path: 'main', s });
  car.object.updateMatrixWorld(true);
  // Fit the resting chassis to the wheelbase on crests and at changes of
  // camber. The point normal alone leaves the front axle high in Montreal.
  const { axles } = car.car;
  const down = new THREE.Vector3(0, -1, 0).applyQuaternion(car.object.quaternion);
  function contact(left: number, forward: number) {
    const start = car.object.localToWorld(new THREE.Vector3(left, 0.5, forward));
    const hit = new THREE.Raycaster(start, down, 0, 1).intersectObject(road)[0];
    if (!hit || Math.abs(hit.distance - 0.5) > 0.05) throw Error('Chassis missed asphalt');
    return hit.point;
  }
  const fl = contact(axles.halfTrack, axles.front), fr = contact(-axles.halfTrack, axles.front);
  const rl = contact(axles.halfTrack, axles.rear), rr = contact(-axles.halfTrack, axles.rear);
  const forward = fl.clone().add(fr).sub(rl).sub(rr).normalize();
  const left = fl.clone().add(rl).sub(fr).sub(rr).normalize();
  const up = new THREE.Vector3().crossVectors(forward, left).normalize();
  left.crossVectors(up, forward).normalize();
  car.object.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(left, up, forward));
  car.object.position.copy(rl).lerp(rr, 0.5).addScaledVector(forward, -axles.rear);
  car.object.updateMatrixWorld(true);
  // Grid headings are horizontal. Compare the horizontal projection on slopes.
  const front = car.object.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
  if (front.x * tx + front.z * tz < 0.999) throw new Error('Car heading mismatch');

  // Measure each tyre against the actual rendered triangles, including road lift.
  const gaps = Object.entries(car.car.wheels).map(([name, wheel]) => {
    const hub = name === 'FL' ? car.car.steerFL : name === 'FR' ? car.car.steerFR : wheel;
    // Reset suspension before switching locations. The GLB hub heights are
    // the measured tyre radii (validated at import), different on each axle.
    const radius = name.startsWith('F') ? 0.34 : 0.355;
    hub.position.y = radius;
    const center = hub.getWorldPosition(new THREE.Vector3());
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(car.object.quaternion);
    const hit = new THREE.Raycaster(center, down, 0, 1).intersectObject(road)[0];
    if (!hit) throw new Error(name + ' missed the main road');

    const gap = hit.distance - radius;
    if (Math.abs(gap) > 0.01) throw new Error(name + ' tyre gap ' + gap + ' m');
    // Reconcile the analytical surface normal with the tessellated asphalt.
    hub.position.y -= gap;
    const contact = hub.getWorldPosition(center).addScaledVector(down, radius);
    const residual = contact.distanceTo(hit.point);
    if (!(residual < 0.0001)) throw new Error(name + ' failed road contact');
    return +(residual * 1000).toFixed(3);
  });
  console.info(corner ? 'Nordkurve' : 'Grid', 's (m)', +s.toFixed(2), 'tyre gaps (mm)', JSON.stringify(gaps));
}
