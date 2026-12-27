import * as THREE from 'three';
import { configureLiveryTexture, loadCar, RaceCar } from 'race-manager-3d-engine/render';
import { bodies, factorySpec } from './factorySpec.ts';
import { customerPaint, drawCustomerPaint } from './paint.ts';
import { setup } from '../race/grid.ts';
import type { Seat } from '../world/roster.ts';

type Entry = Pick<Seat, 'model' | 'livery' | 'driver'>;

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
  for (const [x, y, z, nx, ny, nz, width, height] of bodies[model].badges) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    badge.position.set(x, y, z);
    badge.lookAt(x + nx, y + ny, z + nz);
    template.root.add(badge);
  }
  return template;
}

export async function loadField(entries: readonly Entry[] = setup.entries) {
  const customerTextures = new Map<string, THREE.Texture>();
  const templates = new Map([...new Set(entries.map(e => e.model))].map(m => [m, templateFor(m)]));
  return Promise.all(entries.map(async ({ model, livery, driver }) => {
    if (livery.startsWith('test-')) {
      const template = await templates.get(model)!;
      const car = new RaceCar(template);
      const team = driver.team;
      let paint = customerTextures.get(team);
      if (!paint) {
        const canvas = document.createElement('canvas');
        canvas.width = template.layout.width;
        canvas.height = template.layout.height;
        drawCustomerPaint(canvas.getContext('2d')!, template.layout, team);
        paint = configureLiveryTexture(new THREE.CanvasTexture(canvas));
        customerTextures.set(team, paint);
      }
      car.setColours(customerPaint[team].base, customerPaint[team].contrast);
      car.setLiveryTexture(paint);
      car.setNumber(driver.number, { plate: 'white' });
      return car;
    }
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
