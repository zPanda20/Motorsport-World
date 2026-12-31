// The GT3 cars: Garage models after real makes, with the maker's badge and a number. A team wears the Garage's painting
// with its name on this model; a team without one has plain paint in its colours.
import * as THREE from 'three';
import { configureLiveryTexture, loadCar, RaceCar } from 'race-manager-3d-engine/render';
import { GT3_CARS, GT3_COLOURS } from '../../content/generated/livery-garage-open/src/gt3.ts';
import type { ViewEntry } from './worldRace.ts';

const files = import.meta.glob<string>('../../content/generated/livery-garage-open/assets/gt3/**/*.{glb,png}', { eager: true, query: '?url', import: 'default' });
const root = '../../content/generated/livery-garage-open/assets/gt3/';
const paintings = import.meta.glob<string>('../../content/generated/livery-garage-open/liveries/gt3/*.webp', { eager: true, query: '?url', import: 'default' });
const paintingOf = (id: string) => paintings['../../content/generated/livery-garage-open/liveries/gt3/' + id + '.webp'];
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

/** What a car wears: the special its team brought for this race, else the team's own pair. */
function liveryFor(id: string, entry: ViewEntry) {
  const all = GT3_CARS.find(c => c.id === id)!.liveries.filter(l => l.name === entry.teamName && paintingOf(l.id));
  const own = all.filter(l => !l.oneOff);
  return all.find(l => l.id === entry.livery) ?? own[(entry.car - 1) % (own.length || 1)];
}

export async function loadGt3Field(entries: readonly ViewEntry[]) {
  const templates = new Map<string, ReturnType<typeof template>>();
  return Promise.all(entries.map(async entry => {
    const id = [NAMES[entry.model] ?? entry.model, MAKES[entry.make.toLowerCase().replaceAll(' ', '-')]].find(has);
    if (!id) throw Error('No GT3 model for ' + entry.model);
    if (!templates.has(id)) templates.set(id, template(id));
    const car = new RaceCar(await templates.get(id)!);
    const livery = liveryFor(id, entry);
    car.setColours(...(livery?.colours ?? entry.colours ?? GT3_COLOURS[id as keyof typeof GT3_COLOURS]));
    if (livery) car.setLiveryTexture(configureLiveryTexture(await loader.loadAsync(paintingOf(livery.id))));
    car.setNumber(entry.driver.number, livery?.plate ?? { plate: 'white' });
    return car;
  }));
}
