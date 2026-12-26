import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { ENGINE_VERSION } from 'race-manager-3d-engine';
import { castShadows } from 'race-manager-3d-engine/render';
import { circuit } from './circuit.ts';
import { loadMazda } from './mazda.ts';
import { positionCar } from './placement.ts';
import './diagnostics.css';

document.body.innerHTML = `
  <canvas aria-label="Mazda Motorsports number 27 at Hockenheim"></canvas>
  <section>
    <output>Loading Mazda #27 and Hockenheim…</output>
    <span hidden>
      <select aria-label="Track location"><option>Starting grid</option><option>Nordkurve</option></select>
      <button>Left</button> <button>Front ¾</button> <button>Right</button> <button>Rear ¾</button>
      Drag to orbit · Scroll to zoom
    </span>
    <small>Shape © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
      (ODbL) via Protomaps · Heights <a href="https://www.lgl-bw.de/">LGL</a>
      (<a href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</a>) via Mapterhorn</small>
  </section>`;
const status = document.querySelector('output')!;

async function show() {
  const canvas = document.querySelector('canvas')!;
  const car = await loadMazda();
  const { stage, track, road, horizon } = circuit(canvas);
  const { camera, renderer, scene } = stage;
  castShadows(car.object);
  scene.add(car.object);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI / 2 - 0.10;
  controls.minDistance = 3.6;
  const location = document.querySelector('select')!;

  function draw() {
    // At roof height the car's length fills the shorter screen dimension.
    // Widen the vertical field smoothly while keeping scroll zoom independent.
    const elevation = Math.cos(controls.getPolarAngle());
    camera.fov = 34 + 24 * THREE.MathUtils.smoothstep(elevation, 0.19, 0.60);
    camera.updateProjectionMatrix();
    horizon.position.x = camera.position.x;
    horizon.position.z = camera.position.z;
    renderer.render(scene, camera);
  }
  function view(angle: number) {
    const distance = Math.max(6.6, 10.9 / camera.aspect);
    controls.maxDistance = Math.max(14, distance);
    const direction = new THREE.Vector3(Math.sin(angle), 0.24, Math.cos(angle));
    direction.applyQuaternion(car.object.quaternion).normalize();
    camera.position.copy(controls.target).addScaledVector(direction, distance);
    controls.update();
    draw();
  }
  const angles = [Math.PI / 2, 0.92, -Math.PI / 2, -2.25];
  function place() {
    positionCar(car, track, road, location.selectedIndex === 1);
    controls.target.copy(car.object.position);
    controls.target.y += 0.58;
    stage.shadowAt(controls.target, 8);
    view(angles[1]);
  }
  stage.resize();
  place();
  controls.addEventListener('change', draw);
  new ResizeObserver(() => { stage.resize(); draw(); }).observe(canvas);
  location.onchange = place;
  document.querySelectorAll('button').forEach((button, i) => button.onclick = () => view(angles[i]));
  status.textContent = 'Mazda Motorsports #27 · Hockenheimring';
  document.querySelector('span')!.hidden = false;
  console.info('Engine', ENGINE_VERSION, '· factory variant 1 · 3 plates');
}

show().catch(error => {
  status.textContent = 'M0 failed · ' + String(error);
  console.error(error);
});
