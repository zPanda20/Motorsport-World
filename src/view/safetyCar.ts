import * as THREE from 'three';
import { roadLift, type Track } from 'race-manager-3d-engine';
import { castShadows, placeOnGround } from 'race-manager-3d-engine/render';

// A race-control vehicle has no grid slot or classification. Draw it from
// the simulated distance and clock so pausing and jumping are repeatable.
export function createSafetyCar(scene: THREE.Scene, track: Track, name = 'Safety car') {
  const car = new THREE.Group();
  car.name = name;
  car.visible = false;
  const orange = 0xff7206, white = 0xf2f5ea, black = 0x151823;
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
    const part = new THREE.Mesh(geometry, material);
    part.position.set(x, y, z);
    car.add(part);
    return part;
  }

  // Side silhouette, with open wheel arches. Engine cars face local +Z.
  const side = new THREE.Shape();
  side.moveTo(-2.27, 0.21);
  side.lineTo(-2.27, 0.84);
  side.lineTo(-1.94, 0.91);
  side.lineTo(1.48, 0.81);
  side.lineTo(2.26, 0.66);
  side.lineTo(2.26, 0.21);
  for (const axle of [1.38, -1.38]) {
    side.lineTo(axle + 0.39, 0.21);
    side.absarc(axle, 0.35, 0.39, 0, Math.PI, false);
    side.lineTo(axle - 0.39, 0.21);
  }
  side.closePath();
  const shell = new THREE.ExtrudeGeometry(side, {
    depth: 1.78, bevelThickness: 0.04, bevelSize: 0.035, bevelSegments: 1, curveSegments: 8,
  });
  shell.translate(0, 0, -0.89).rotateY(-Math.PI / 2);
  mesh(shell, new THREE.MeshLambertMaterial({ color: orange }));

  const glass = new THREE.BoxGeometry(1.72, 0.55, 2.92);
  const vertices = glass.attributes.position;
  for (let i = 0; i < vertices.count; i++) {
    if (vertices.getY(i) > 0) vertices.setXYZ(i, vertices.getX(i) * 0.84, vertices.getY(i), vertices.getZ(i) * 0.48 - 0.1);
  }
  glass.computeVertexNormals();
  mesh(glass, new THREE.MeshLambertMaterial({ color: 0x22394c }), 0, 1.075, -0.24);

  // One draw for the trim, grille, mirrors, lamps and chevrons.
  const panels = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial(), 32);
  panels.count = 0;
  function panel(color: number, x: number, y: number, z: number, w: number, h: number, d: number, tilt = 0) {
    const transform = new THREE.Matrix4().makeRotationX(tilt).scale(new THREE.Vector3(w, h, d));
    panels.setMatrixAt(panels.count, transform.setPosition(x, y, z));
    panels.setColorAt(panels.count++, new THREE.Color(color));
  }
  panel(white, 0, 1.36, -0.34, 1.49, 0.065, 1.48);
  panel(black, 0, 1.43, -0.3, 1.36, 0.08, 0.29);
  panel(black, 0, 0.39, 2.315, 1.12, 0.21, 0.03);
  panel(black, 0, 0.26, -2.315, 1.55, 0.13, 0.03);
  panel(black, 0, 0.45, 0, 1.35, 0.48, 4.2);
  const tyres = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 20).rotateZ(Math.PI / 2);
  const rims = new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10).rotateZ(Math.PI / 2);
  const rubber = new THREE.MeshLambertMaterial({ color: 0x111217 });
  const alloy = new THREE.MeshLambertMaterial({ color: 0x77818a });
  const wheels: THREE.Mesh[] = [];
  const beacons: THREE.MeshBasicMaterial[] = [];
  for (const sign of [-1, 1]) {
    panel(white, sign * 0.925, 0.53, 0, 0.018, 0.22, 1.85);
    for (const z of [-0.55, -0.19, 0.17, 0.53]) panel(black, sign * 0.94, 0.53, z, 0.016, 0.26, 0.13, 0.55);
    panel(black, sign * 0.798, 1.09, -0.4, 0.068, 0.52, 0.095);
    panel(orange, sign * 0.957, 0.96, 0.69, 0.25, 0.115, 0.17);
    panel(0xff1b14, sign * 0.69, 0.71, -2.315, 0.39, 0.145, 0.031);
    panel(white, sign * 0.685, 0.58, 2.315, 0.38, 0.12, 0.028);
    const lamp = new THREE.MeshBasicMaterial({ color: 0xffad00, toneMapped: false });
    mesh(new THREE.BoxGeometry(0.58, 0.16, 0.25), lamp, 0.34 * sign, 1.55, -0.3);
    beacons.push(lamp);
    for (const z of [-1.38, 1.38]) {
      const wheel = mesh(tyres, rubber, sign * 0.822, 0.35, z);
      wheel.add(new THREE.Mesh(rims, alloy));
      wheels.push(wheel);
    }
  }
  // A readable rear panel for the leader's chase camera.
  const sign = document.createElement('canvas');
  sign.width = 512;
  sign.height = 96;
  const ink = sign.getContext('2d')!;
  ink.fillStyle = '#111418';
  ink.fillRect(0, 0, sign.width, sign.height);
  ink.fillStyle = '#fff8d8';
  ink.font = 'bold 72px sans-serif';
  ink.textAlign = 'center';
  ink.fillText(name.toUpperCase(), 256, 74, 480);
  const map = new THREE.CanvasTexture(sign);
  map.colorSpace = THREE.SRGBColorSpace;
  mesh(new THREE.PlaneGeometry(1.4, 0.26), new THREE.MeshBasicMaterial({ map }),
    0, 0.49, -2.321).rotation.y = Math.PI;
  car.add(panels);
  castShadows(car);
  scene.add(car);

  const point = track.paths.main.sample(0);
  const foot = new THREE.Vector3();
  return {
    /** `on` is the road it drives on, with the distance along it. */
    update(distance: number | undefined, timeSeconds: number, on: 'main' | 'pit' = 'main') {
      car.visible = distance !== undefined;
      if (distance === undefined) return;
      const path = track.paths[on];
      const s = path.wrap(distance);
      const { x, z, tx, tz, k } = path.sample(s, point);
      placeOnGround(car, track, x, z, tx, tz, roadLift(on), { path: on, s });
      car.updateMatrix();
      for (const wheel of wheels) {
        // Match the tyre to the road on each side of a banking transition.
        foot.set(wheel.position.x, 0, wheel.position.z).applyMatrix4(car.matrix);
        const road = track.heightOn(on, path.wrap(s + wheel.position.z), foot.x, foot.z);
        wheel.position.y = 0.35 + road + roadLift(on) - foot.y;
        wheel.rotation.set(distance / 0.35, wheel.position.z > 0 ? -Math.atan(2.76 * k) : 0, 0, 'YXZ');
      }
      const lit = Math.floor(timeSeconds * 4) % 2;
      beacons.forEach((lamp, i) => lamp.color.setHex(i === lit ? 0xffdf47 : 0xe76600));
    },
    dispose() {
      car.removeFromParent();
      panels.dispose();
      map.dispose();
      const geometry = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
      car.traverse(child => {
        if (!(child instanceof THREE.Mesh)) return;
        geometry.add(child.geometry);
        materials.add(child.material);
      });
      geometry.forEach(g => g.dispose());
      materials.forEach(m => m.dispose());
    },
  };
}
