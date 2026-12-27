// Vite development fixture, outside the shipped app. Use the real scene,
// Garage templates and rendered road triangles for every model and layout.
import { Vector3 } from 'three';
import { castShadows } from 'race-manager-3d-engine/render';
import { circuit } from '../src/view/circuit.ts';
import { positionCar } from '../src/view/placement.ts';
import { loadField } from '../src/view/factory.ts';
import { models, layouts, type Layout } from '../src/race/catalogue.ts';
import { worksPaint } from '../src/race/worksPaint.ts';
import { loadLayout } from '../src/race/trial.ts';
import { roster } from '../src/world/roster.ts';

const params = new URLSearchParams(location.search);
const id = params.get('track') as Layout;
if (!Object.hasOwn(layouts, id)) throw Error('Unknown track');
const canvas = document.querySelector('canvas')!;
const { stage, track, road, horizon } = circuit(canvas, id, await loadLayout(id));
const { renderer, camera, scene } = stage;
renderer.setPixelRatio(1);
stage.resize();
camera.fov = 34;
camera.updateProjectionMatrix();
const customers = roster(54).filter(e => e.independent);
const entries = models.flatMap((model, i) => {
  const car = customers[(i * 2) % customers.length];
  const paint = params.has('customer') ? [car.livery] :
    params.has('all') ? worksPaint[model] : [worksPaint[model][0]];
  return paint.map(livery => ({ ...car, model, livery }));
});
for (let index = 0; index < entries.length; index += 4) {
  const cars = await loadField(entries.slice(index, index + 4));
  for (const [i, car] of cars.entries()) {
    const entry = entries[index + i];
    document.body.dataset.current = entry.model;
    positionCar(car, track, road, false);
    castShadows(car.object);
    scene.add(car.object);
    const target = car.object.position.clone().add(new Vector3(0, 0.58, 0));
    const offset = new Vector3(5.4, 1.95, 4.8).applyQuaternion(car.object.quaternion);
    stage.shadowAt(target, 8);
    camera.position.copy(target).add(offset);
    horizon.position.x = camera.position.x;
    horizon.position.z = camera.position.z;
    camera.lookAt(target);
    renderer.render(scene, camera);
    if (renderer.getContext().getError()) throw Error('WebGL error at ' + entry.model);
    if (params.has('photos')) {
      const image = canvas.toDataURL('image/jpeg', .87);
      if (image.length < 4000) throw Error('Empty photo');
      await (window as unknown as { photo(name: string, image: string): Promise<void> })
        .photo(entry.model + '-' + entry.livery, image);
    }
    scene.remove(car.object);
    car.dispose();
    document.body.dataset.passed = String(index + i + 1);
  }
}
document.body.dataset.done = 'true';
