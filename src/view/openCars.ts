// The cars of the GP1, R500 and stock car races of the alpha world: Garage models, a team's own livery where
// it has one, and plain paint in the team's colours where it has none.
import * as THREE from 'three';
import { configureLiveryTexture, liveryLayout, loadCar, RaceCar, type CarSpec, type PlateSpot } from 'race-manager-3d-engine/render';
import type { ViewEntry } from './worldRace.ts';
import type { OpenEra } from '../rules/open.ts';

const files = import.meta.glob<string>('../../content/generated/livery-garage-open/**/*.{glb,webp}', { eager: true, query: '?url', import: 'default' });
const root = '../../content/generated/livery-garage-open/';
const loader = new THREE.TextureLoader();

type Vec3 = [number, number, number];
type Plates = { side: { at: Vec3; width?: number; turn?: number }; top: { at: Vec3; slope: number; width?: number } };
// Garage src/singleSeater.ts and src/r500.ts, at the pinned revision.
const GP1: Record<OpenEra, Plates> = {
  'early-2000s': { side: { at: [0.712, 0.385, -0.25] }, top: { at: [0, 0.659, 1.1], slope: 0.088, width: 0.24 } },
  'late-2000s': { side: { at: [0.54, 0.64, -2.255], width: 0.26 }, top: { at: [0, 0.572, 1.72], slope: 0.3, width: 0.17 } },
  'early-2010s': { side: { at: [0.627, 0.42, -0.1] }, top: { at: [0, 0.6155, 1.25], slope: 0.048, width: 0.16 } },
};
const R500: Record<OpenEra, Plates> = {
  'early-2000s': { side: { at: [0.757, 0.3, -0.12], width: 0.32 }, top: { at: [0, 0.562, 1.32], slope: 0.2, width: 0.2 } },
  'late-2000s': { side: { at: [0.758, 0.38, -0.2], width: 0.34 }, top: { at: [0, 0.507, 1.27], slope: 0.215, width: 0.2 } },
  'early-2010s': { side: { at: [0.902, 0.27, -1.05], width: 0.3, turn: 0.2 }, top: { at: [0, 0.552, 1.3], slope: 0.28, width: 0.2 } },
};
const LAYOUT = liveryLayout({ length: 5.2, width: 2, height: 1.2 });
const spec = ({ side, top }: Plates): CarSpec => ({
  livery: { Paint: 1, Paint2: 2 },
  plates: [
    ...([1, -1] as const).map((s): PlateSpot => ({ name: s === 1 ? 'left' : 'right', center: [s * side.at[0], side.at[1], side.at[2]],
      normal: [s, 0, side.turn ?? 0], up: [0, 1, 0], width: side.width ?? 0.3 })),
    { name: 'roof', center: top.at, normal: [0, 1, top.slope], up: [0, 0, -1], width: top.width ?? 0.2 },
  ],
  lamps: { Taillight: { color: '#ff2a2a', strength: 1.5 } },
  layout: LAYOUT,
});

/** A team's livery for this era. Dragon Racing's two cars are a red and a white one, and the Garage calls Silver Bullet Racing's files `silver-bullet`. */
function teamLivery({ livery, org, car }: ViewEntry, era: OpenEra, folder: 'single-seater' | 'r500') {
  const names = [livery, org + '-' + era, org.replace(/-racing$/, '') + '-' + era, org + '-racing-team-' + era, org + '-' + (car === 1 ? 'red' : 'white') + '-' + era];
  return names.map(name => files[root + 'liveries/' + folder + '/' + name + '.webp']).find(Boolean);
}

async function loadSeaters(entries: readonly ViewEntry[], era: OpenEra) {
  const templates = new Map<string, ReturnType<typeof loadCar>>();
  const paints = new Map<string, Promise<THREE.Texture>>();
  return Promise.all(entries.map(async entry => {
    const gp1 = entry.classId === 'gp1';
    const url = files[root + 'assets/' + (gp1 ? 'single-seater/' : 'r500/') + entry.model + '.glb'];
    if (!url) throw Error('No model for ' + entry.classId + ' ' + entry.model);
    if (!templates.has(entry.model)) templates.set(entry.model, loadCar(url, spec((gp1 ? GP1 : R500)[era])));
    const car = new RaceCar(await templates.get(entry.model)!);
    car.setColours(...entry.colours);
    const paint = teamLivery(entry, era, gp1 ? 'single-seater' : 'r500');
    if (paint) {
      if (!paints.has(paint)) paints.set(paint, loader.loadAsync(paint).then(configureLiveryTexture));
      car.setLiveryTexture(await paints.get(paint)!);
    }
    car.setNumber(entry.driver.number, { plate: 'white' });
    return car;
  }));
}

async function loadStock(entries: readonly ViewEntry[]) {
  const [{ loadStockCar, buildStockCar }, { STOCK_CARS }] = await Promise.all([
    import('../../content/generated/parc-ferme/client/src/race/stockCars.ts'),
    import('../../content/generated/parc-ferme/liveries/stock-car/cars.ts'),
  ]);
  const models = new Map<string, ReturnType<typeof loadStockCar>>();
  const used = new Set<string>();
  // A team's own paint first, car 1 before car 2. A team without one takes a free paint of its make.
  const paints = entries.map(entry => {
    const make = STOCK_CARS.find(c => c.id === entry.model);
    if (!make) throw Error('No Gen 4 body for ' + entry.model);
    const regular = make.liveries.filter(p => !('oneOff' in p && p.oneOff));
    const own = regular.filter(p => p.name === entry.teamName);
    const paint = own[(entry.car - 1) % (own.length || 1)];
    if (paint) used.add(paint.id);
    return { make, regular, paint };
  }).map(({ make, regular, paint }, i) => {
    const pick = paint ?? regular.find(p => !used.has(p.id)) ?? regular[i % regular.length];
    used.add(pick.id);
    return { make, paint: pick };
  });
  return Promise.all(entries.map(async (entry, i) => {
    const { make, paint } = paints[i];
    if (!models.has(make.id)) models.set(make.id, loadStockCar(make));
    return buildStockCar(await models.get(make.id)!, { ...paint, race: String(entry.driver.number) });
  }));
}

export const loadOpenField = (entries: readonly ViewEntry[], era: OpenEra | null) =>
  era ? loadSeaters(entries, era) : loadStock(entries);
