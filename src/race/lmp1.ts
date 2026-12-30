import type { TrackDef } from 'race-manager-3d-engine';
import { roster, type Seat } from '../world/roster.ts';
import { circuits, type Layout } from './catalogue.ts';
import type { Field } from './session.ts';
import type { EnduranceClass, Stage } from '../rules/lmp1.ts';

// The Garage's LMP1 and GTE cars (its src/lmp1.ts and src/gte.ts), by stage: the early car of
// each make and its late one. `paint` is the stem of the Garage's liveries, `<paint>-1` to `-3`.
// Numbers are the Garage's, except where two cars on one grid would share one.
type Car = { name: string; make: string; team: string; org: string; paint: string; numbers: number[]; independent?: boolean };
const car = (name: string, make: string, team: string, org: string, paint: string, numbers: number[], independent = false): Car =>
  ({ name, make, team, org, paint, numbers, independent });

export const lmp1Cars: Record<Stage, Record<string, Car>> = {
  early: {
    'audi-r18': car('Audi R18', 'Audi', 'Audi Sport', 'audi-sport', 'audi-sport-r18', [1, 2, 3]),
    'porsche-919': car('Porsche 919', 'Porsche', 'Porsche Motorsport', 'porsche-motorsport', 'porsche-motorsport-919', [19, 17, 18]),
    'toyota-ts030': car('Toyota TS030', 'Toyota', 'Toyota Gazoo Racing', 'toyota-gazoo-racing', 'toyota-gazoo-ts030', [10, 11, 12]),
    'peugeot-908': car('Peugeot 908', 'Peugeot', 'Peugeot Sport', 'peugeot-sport', 'peugeot-sport-908', [94, 95, 96]),
    'nissan-gt-r-lm': car('Nissan GT-R LM', 'Nissan', 'Nismo', 'nismo', 'nismo-gt-r-lm', [21, 22, 23]),
    'cadillac-lmp-12': car('Cadillac LMP-12', 'Cadillac', 'Cadillac Racing', 'cadillac-racing', 'cadillac-racing-lmp-12', [31, 32, 33]),
    'acura-arx-lm': car('Acura ARX-LM', 'Acura', 'Strakka Racing', 'strakka-racing', 'strakka-racing-arx-lm', [42, 43, 44], true),
  },
  late: {
    'audi-r18-evo': car('Audi R18 Evo', 'Audi', 'Audi Sport', 'audi-sport', 'audi-sport-r18-evo', [7, 8, 9]),
    'porsche-919-mk2': car('Porsche 919 Mk2', 'Porsche', 'Porsche Motorsport', 'porsche-motorsport', 'porsche-motorsport-919-mk2', [14, 16, 20]),
    'toyota-ts050': car('Toyota TS050', 'Toyota', 'Toyota Gazoo Racing', 'toyota-gazoo-racing', 'toyota-gazoo-ts050', [4, 5, 6]),
    'peugeot-908-evo': car('Peugeot 908 Evo', 'Peugeot', 'Peugeot Sport', 'peugeot-sport', 'peugeot-sport-908-evo', [97, 98, 99]),
    'nissan-r392': car('Nissan R392', 'Nissan', 'Nismo', 'nismo', 'nismo-r392', [24, 25, 26]),
    'cadillac-lmp-12-evo': car('Cadillac LMP-12 Evo', 'Cadillac', 'Cadillac Racing', 'cadillac-racing', 'cadillac-racing-lmp-12-evo', [45, 46, 47]),
    'acura-arx-lm-evo': car('Acura ARX-LM Evo', 'Acura', 'Strakka Racing', 'strakka-racing', 'strakka-racing-arx-lm-evo', [60, 61, 62], true),
  },
};
export const gteCars: Record<Stage, Record<string, Car>> = {
  early: {
    'ferrari-458': car('Ferrari 458 GTE', 'Ferrari', 'Scuderia Ferrari Works Racing', 'scuderia-ferrari', 'scuderia-ferrari-458', [51, 52, 71]),
    'corvette-c6r': car('Corvette C6.R', 'Chevrolet', 'Hornet Sports', 'hornet-sports', 'hornet-sports-c6r', [72, 73, 74]),
    'porsche-997': car('Porsche 911 GT3 RSR (997)', 'Porsche', 'Porsche Motorsport', 'porsche-motorsport', 'porsche-motorsport-997', [75, 76, 77]),
    'bmw-m3': car('BMW M3 GT2', 'BMW', 'BMW Works Racing', 'bmw-works-racing', 'bmw-works-racing-m3', [78, 79, 80]),
    // 42 is Strakka's Acura and 95 a Peugeot on this grid, so the third Ford and the Astons take other numbers.
    'ford-gt-early': car('Ford GT (2011)', 'Ford', 'Ford Performance Racing', 'ford-performance', 'ford-performance-gt-early', [40, 41, 39]),
    'aston-martin-v8': car('Aston Martin V8 Vantage GTE', 'Aston Martin', 'Aston Martin AMR', 'aston-martin-amr', 'aston-martin-amr-v8', [86, 87, 88]),
  },
  late: {
    // 61, 62, 99 and 24 to 26 belong to prototypes on this grid.
    'ferrari-488': car('Ferrari 488 GTE', 'Ferrari', 'Scuderia Ferrari Works Racing', 'scuderia-ferrari', 'scuderia-ferrari-488', [81, 82, 83]),
    'corvette-c7r': car('Corvette C7.R', 'Chevrolet', 'Hornet Sports', 'hornet-sports', 'hornet-sports-c7r', [63, 64, 65]),
    'porsche-911-rsr': car('Porsche 911 RSR', 'Porsche', 'Porsche Motorsport', 'porsche-motorsport', 'porsche-motorsport-911-rsr', [91, 92, 93]),
    'bmw-m8': car('BMW M8 GTE', 'BMW', 'BMW Works Racing', 'bmw-works-racing', 'bmw-works-racing-m8', [54, 55, 57]),
    'ford-gt-late': car('Ford GT (2016)', 'Ford', 'Ford Performance Racing', 'ford-performance', 'ford-performance-gt-late', [66, 67, 68]),
    'aston-martin-amr': car('Aston Martin Vantage AMR', 'Aston Martin', 'Aston Martin AMR', 'aston-martin-amr', 'aston-martin-amr-late', [90, 96, 89]),
  },
};
// The Garage has 18 GTE liveries for each stage. A privateer Ferrari in plain paint is the
// nineteenth, so the full grid is 40 cars, the size the traffic rules are tuned for.
const privateer = { team: 'Extreme Speed Motorsports', org: 'extreme-speed-motorsports', number: 56,
  model: { early: 'ferrari-458', late: 'ferrari-488' } } as const;

export const enduranceTracks = circuits;
export const enduranceSeeds = [27, 51, 83] as const;
export type EnduranceTrial = {
  format: 'lmp1'; stage: Stage; track: Layout; seed?: number; model: string; gt: string; size: 20 | 40; laps: number;
};
export const firstModel = { early: { model: 'audi-r18', gt: 'ferrari-458' }, late: { model: 'audi-r18-evo', gt: 'ferrari-488' } } as const;

export function enduranceLayout(def: TrackDef, size: 20 | 40): TrackDef {
  if (!enduranceTracks.some(id => id === def.id)) throw Error('Unknown endurance layout');
  return { ...def, grid: { ...def.grid, slots: size } };
}

export function parseEndurance(params: URLSearchParams): EnduranceTrial {
  const value = (key: string) => params.getAll(key).length === 1 ? params.get(key) : null;
  const stage = value('stage') ?? 'early', track = value('track'), size = value('size') ?? '40';
  const laps = Number(value('laps') ?? 5), seed = Number(value('seed') ?? 27);
  if (value('format') !== 'lmp1' || (stage !== 'early' && stage !== 'late') || !enduranceTracks.some(id => id === track) ||
      (size !== '20' && size !== '40') || !Number.isInteger(laps) || laps < 1 || laps > 24 ||
      !enduranceSeeds.some(n => n === seed)) throw Error('Invalid LMP1 and GTE race');
  const model = value('model') ?? firstModel[stage].model, gt = value('gt') ?? firstModel[stage].gt;
  if (!Object.hasOwn(lmp1Cars[stage], model) || !Object.hasOwn(gteCars[stage], gt)) throw Error('Unknown LMP1 or GTE car for this stage');
  return { format: 'lmp1', stage, track: track as Layout, seed, model, gt, size: size === '20' ? 20 : 40, laps };
}

// Car 1 of every make first, then every car 2, then every car 3, starting with the chosen make.
function seats(stage: Stage, classId: EnduranceClass, first: string, count: number, registration: (seatId: string) => object, drivers: Seat[]): Seat[] {
  const cars = classId === 'lmp1' ? lmp1Cars[stage] : gteCars[stage];
  const models = Object.keys(cars), start = models.indexOf(first);
  const list: Seat[] = [];
  for (let index = 0; list.length < count; index++) {
    const slot = Math.floor(index / models.length), i = (start + index) % models.length;
    const model = slot < 3 ? models[i] : privateer.model[stage];
    if (slot === 3 && (classId !== 'gte' || index % models.length)) throw Error('No more cars for this grid');
    const { make, team, org, paint, numbers, independent } = cars[model];
    const own = slot < 3 ? { teamName: team, organisationId: org, livery: paint + '-' + (slot + 1), number: numbers[slot], independent: !!independent }
      : { teamName: privateer.team, organisationId: privateer.org, livery: '', number: privateer.number, independent: true };
    const programmeId = own.organisationId + '-' + classId;
    const seatId = programmeId + '-' + stage + '-seat-' + (slot < 3 ? slot + 1 : 1);
    list.push({
      ...registration(seatId), seatId, organisationId: own.organisationId, programmeId, classId,
      teamName: own.teamName, independent: own.independent, model, make, livery: own.livery, calls: {},
      driver: { ...drivers[list.length].driver, team: own.organisationId, number: own.number },
    } as Seat);
  }
  return list;
}

export function enduranceField(trial: EnduranceTrial): Field {
  const { stage, track, size } = trial;
  const competitionId = track + '-lmp1-' + stage, seasonId = competitionId + '-01';
  const registration = (seatId: string) => ({ competitionId, seasonId, entryId: seasonId + '-' + seatId });
  const drivers = roster(54);
  const prototypes = size === 40 ? 21 : 10;
  const field = { seed: trial.seed ?? 27, weather: 'dry', laps: trial.laps, entries: [
    ...seats(stage, 'lmp1', trial.model, prototypes, registration, drivers.slice(0, 21)),
    ...seats(stage, 'gte', trial.gt, size - prototypes, registration, drivers.slice(21, 40)),
  ] };
  validateEndurance(field);
  return field;
}

// A grid of the two classes, prototypes first, with no seat, driver or number twice.
export function validateEndurance(field: Field) {
  const { entries, laps, weather } = field;
  if (!Array.isArray(entries) || (entries.length !== 20 && entries.length !== 40) || weather !== 'dry' ||
      !Number.isInteger(laps) || laps < 1) throw Error('Invalid LMP1 and GTE field');
  const seen = new Set<string>();
  let gte = false;
  for (const entry of entries) {
    if (entry.classId === 'gte') gte = true;
    else if (entry.classId !== 'lmp1' || gte) throw Error('Prototypes start ahead of the GTE cars');
    const stage = (['early', 'late'] as const).find(s => Object.hasOwn(entry.classId === 'gte' ? gteCars[s] : lmp1Cars[s], entry.model));
    if (!stage) throw Error('Unknown car ' + entry.model);
    for (const key of ['entry ' + entry.entryId, 'seat ' + entry.seatId, 'driver ' + entry.driver.id, 'number ' + entry.driver.number]) {
      if (seen.has(key)) throw Error('Twice on the grid: ' + key);
      seen.add(key);
    }
  }
  if (!gte || entries[0].classId !== 'lmp1') throw Error('Both classes must race');
}
