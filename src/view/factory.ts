import * as THREE from 'three';
import { configureLiveryTexture, loadCar, RaceCar } from 'race-manager-3d-engine/render';
import { GT1, GT1_COLOURS } from '../../content/generated/livery-garage/src/gt1.ts';
import { LMP900, LMP900_COLOURS } from '../../content/generated/livery-garage/src/lmp900.ts';
import { LMP1, LMP1_COLOURS } from '../../content/generated/livery-garage-endurance/src/lmp1.ts';
import { GTE, GTE_COLOURS } from '../../content/generated/livery-garage-endurance/src/gte.ts';
import { bodies, factorySpec } from './factorySpec.ts';
import { customerPaint, drawCustomerPaint } from './paint.ts';
import { setup } from '../race/grid.ts';
import type { Seat } from '../world/roster.ts';

type Entry = Pick<Seat, 'classId' | 'model' | 'livery' | 'driver'>;

const urls = import.meta.glob<string>('../../content/generated/{livery-garage,livery-garage-endurance}/**/*.{glb,png,webp}', {
  eager: true, query: '?url', import: 'default',
});
const loader = new THREE.TextureLoader();

// Model keys and paint names can repeat across classes, even on one grid.
function vehicle({ classId, model }: Entry) {
  if (classId === 'gt1') {
    const car = GT1.find(c => c.id === model);
    if (!car) throw Error('Unknown GT1 model');
    return { folder: 'gt1', spec: car.spec, colours: GT1_COLOURS[car.id],
      badges: car.badge.map(({ center, normal, width, height }) => [...center, ...normal, width, height]) };
  }
  if (classId === 'lmp900') {
    const car = LMP900.find(c => c.id === model);
    if (!car) throw Error('Unknown LMP900 model');
    return { folder: 'lmp900', spec: car.spec, colours: LMP900_COLOURS[car.id],
      badges: car.badge.map(({ center, normal, width, height }) => [...center, ...normal, width, height]) };
  }
  if (classId === 'lmp1' || classId === 'gte') {
    // A later revision of the Garage, in a folder of its own.
    const car = classId === 'lmp1' ? LMP1.find(c => c.id === model) : GTE.find(c => c.id === model);
    if (!car) throw Error('Unknown ' + classId.toUpperCase() + ' model');
    const colours = (classId === 'lmp1' ? LMP1_COLOURS : GTE_COLOURS) as Record<string, [string, string]>;
    return { root: 'livery-garage-endurance', folder: classId, spec: car.spec, colours: colours[car.id],
      badges: car.badge.map(({ center, normal, width, height }) => [...center, ...normal, width, height]) };
  }
  if (classId !== 'c1' || !Object.hasOwn(bodies, model)) throw Error('Unknown car class or model');
  return { folder: 'class-1', spec: factorySpec(model), ...bodies[model] };
}

async function templateFor(entry: Entry) {
  const { folder, spec, badges, colours, root = 'livery-garage' } = vehicle(entry) as ReturnType<typeof vehicle> & { root?: string };
  const { model } = entry;
  const [template, map] = await Promise.all([
    loadCar(urls[`../../content/generated/${root}/assets/${folder}/${model}.glb`], spec),
    loader.loadAsync(urls[`../../content/generated/${root}/assets/${folder}/badges/${model}.png`]),
  ]);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: 0.4, metalness: 0.1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  for (const [x, y, z, nx, ny, nz, width, height] of badges) {
    const badge = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    badge.position.set(x, y, z);
    badge.lookAt(x + nx, y + ny, z + nz);
    template.root.add(badge);
  }
  return { template, folder, colours, root };
}

async function loadStockField(entries: readonly Entry[]) {
  const [{ loadStockCar, buildStockCar }, { STOCK_CARS }] = await Promise.all([
    import('../../content/generated/parc-ferme/client/src/race/stockCars.ts'),
    import('../../content/generated/parc-ferme/liveries/stock-car/cars.ts'),
  ]);
  const models = new Map<string, ReturnType<typeof loadStockCar>>();
  return Promise.all(entries.map(async ({ classId, model, livery, driver }) => {
    const car = STOCK_CARS.find(c => c.id === model);
    const paint = car?.liveries.find(p => p.id === livery);
    if (classId !== 'stock' || !car || !paint || Number(paint.race) !== driver.number)
      throw Error('Gen 4 body, paint and race number must match');
    if (!models.has(model)) models.set(model, loadStockCar(car));
    return buildStockCar(await models.get(model)!, paint);
  }));
}

export async function loadField(entries: readonly Entry[] = setup.entries) {
  if (entries[0]?.classId === 'stock') return loadStockField(entries);
  const customerTextures = new Map<string, THREE.Texture>();
  const templates = new Map<string, ReturnType<typeof templateFor>>();
  return Promise.all(entries.map(async entry => {
    const { classId, model, livery, driver } = entry;
    const key = classId + '/' + model;
    if (!templates.has(key)) templates.set(key, templateFor(entry));
    const { template, folder, colours, root } = await templates.get(key)!;
    if (classId === 'c1' && livery.startsWith('test-')) {
      const car = new RaceCar(template);
      const team = driver.team;
      const paintKey = key + '/' + team;
      let paint = customerTextures.get(paintKey);
      if (!paint) {
        const canvas = document.createElement('canvas');
        canvas.width = template.layout.width;
        canvas.height = template.layout.height;
        drawCustomerPaint(canvas.getContext('2d')!, template.layout, team);
        paint = configureLiveryTexture(new THREE.CanvasTexture(canvas));
        customerTextures.set(paintKey, paint);
      }
      car.setColours(customerPaint[team].base, customerPaint[team].contrast);
      car.setLiveryTexture(paint);
      car.setNumber(driver.number, { plate: 'white' });
      return car;
    }
    if (!livery) {
      // A car without a livery races in the plain colours of its model.
      const car = new RaceCar(template);
      car.setColours(...colours);
      car.setNumber(driver.number, { plate: 'white' });
      return car;
    }
    const paint = await loader.loadAsync(urls[`../../content/generated/${root}/liveries/${folder}/${livery}.webp`]);
    const image = paint.image as HTMLImageElement;
    if (image.width !== template.layout.width || image.height !== template.layout.height)
      throw Error('Unexpected paint dimensions on ' + livery);
    const car = new RaceCar(template);
    car.setColours(...colours);
    car.setLiveryTexture(configureLiveryTexture(paint));
    car.setNumber(driver.number, { plate: 'white' });
    return car;
  }));
}
