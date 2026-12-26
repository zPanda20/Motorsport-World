import * as THREE from 'three';
import { configureLiveryTexture, loadCar, RaceCar } from 'race-manager-3d-engine/render';
import { bodies, factorySpec } from './factorySpec.ts';
import { setup } from '../race/grid.ts';

type Entry = typeof setup.entries[number];
const urls = import.meta.glob<string>('../../content/generated/livery-garage/**/*.{glb,png,webp}', {
  eager: true, query: '?url', import: 'default',
});
const loader = new THREE.TextureLoader();

async function templateFor(model: Entry['model']) {
  const [template, map] = await Promise.all([
    loadCar(urls[`../../content/generated/livery-garage/assets/class-1/${model}.glb`], factorySpec(model)),
    loader.loadAsync(urls[`../../content/generated/livery-garage/assets/class-1/badges/${model}.png`]),
  ]);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: 0.4, metalness: 0.1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  for (const [y, z, ny, nz, width, height] of bodies[model].badges) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    badge.position.set(0, y, z);
    badge.lookAt(0, y + ny, z + nz);
    template.root.add(badge);
  }
  return template;
}

export async function loadField(entries: readonly Entry[] = setup.entries) {
  const templates = new Map([...new Set(entries.map(e => e.model))].map(m => [m, templateFor(m)]));
  return Promise.all(entries.map(async ({ model, livery, driver }) => {
    const [template, paint] = await Promise.all([
      templates.get(model)!,
      loader.loadAsync(urls[`../../content/generated/livery-garage/liveries/class-1/${livery}.webp`]),
    ]);
    const image = paint.image as HTMLImageElement;
    if (image.width !== template.layout.width || image.height !== template.layout.height)
      throw Error('Unexpected paint dimensions on ' + livery);
    const car = new RaceCar(template);
    car.setColours(...bodies[model].colours);
    car.setLiveryTexture(configureLiveryTexture(paint));
    car.setNumber(driver.number, { plate: 'white' });
    return car;
  }));
}
