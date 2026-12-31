// The GT3 cars: Garage models after real makes, in plain paint with the team's colours, the maker's badge and a number.
import * as THREE from 'three';
import { loadCar, RaceCar } from 'race-manager-3d-engine/render';
import { GT3_CARS, GT3_COLOURS } from '../../content/generated/livery-garage-open/src/gt3.ts';
import type { ViewEntry } from './worldRace.ts';

const files = import.meta.glob<string>('../../content/generated/livery-garage-open/assets/gt3/**/*.{glb,png}', { eager: true, query: '?url', import: 'default' });
const root = '../../content/generated/livery-garage-open/assets/gt3/';
const loader = new THREE.TextureLoader();

// The world's names for the cars, where the Garage's differ.
const NAMES: Record<string, string> = {
  'lamborghini-gallardo': 'lamborghini-gallardo-gt3', 'audi-r8': 'audi-r8-gt3', 'mclaren-12c': 'mclaren-12c-gt3',
  'nissan-gt-r': 'nissan-gtr-gt3', 'aston-martin-v12': 'aston-martin-v12-gt3',
};
// The first car of a make, for a car the Garage doesn't have yet.
const MAKES: Record<string, string> = {
  porsche: 'porsche-997-gt3', mercedes: 'mercedes-sls', bmw: 'bmw-z4', lamborghini: 'lamborghini-gallardo-gt3', audi: 'audi-r8-gt3',
  ferrari: 'ferrari-458-gt3', mclaren: 'mclaren-12c-gt3', jaguar: 'jaguar-xkr', nissan: 'nissan-gtr-gt3',
  'aston-martin': 'aston-martin-v12-gt3', bentley: 'bentley-continental', cadillac: 'cadillac-ats-v-gt3', honda: 'honda-nsx', acura: 'acura-nsx',
};
const has = (id: string | undefined) => !!id && !!files[root + id + '.glb'];

async function template(id: string) {
  const { spec, badge } = GT3_CARS.find(c => c.id === id)!;
  const [car, map] = await Promise.all([loadCar(files[root + id + '.glb'], spec), loader.loadAsync(files[root + 'badges/' + id + '.png'])]);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: 0.4, metalness: 0.1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  for (const { center: [x, y, z], normal, width, height } of badge) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    plane.position.set(x, y, z);
    plane.lookAt(x + normal[0], y + normal[1], z + normal[2]);
    car.root.add(plane);
  }
  return car;
}

export async function loadGt3Field(entries: readonly ViewEntry[]) {
  const templates = new Map<string, ReturnType<typeof template>>();
  return Promise.all(entries.map(async entry => {
    const id = [NAMES[entry.model] ?? entry.model, MAKES[entry.make.toLowerCase().replaceAll(' ', '-')]].find(has);
    if (!id) throw Error('No GT3 model for ' + entry.model);
    if (!templates.has(id)) templates.set(id, template(id));
    const car = new RaceCar(await templates.get(id)!);
    car.setColours(...(entry.colours ?? GT3_COLOURS[id as keyof typeof GT3_COLOURS]));
    car.setNumber(entry.driver.number, { plate: 'white' });
    return car;
  }));
}
