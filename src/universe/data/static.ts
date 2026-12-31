import type { CarModelDef, ClassDef, DisciplineDef, EraDef, MakeDef, PointsTable } from '../types.ts';

export const eras: EraDef[] = [
  { id: 'early-00s', name: 'Early 2000s', from: 2000 },
  { id: 'late-00s', name: 'Late 2000s', from: 2005 },
  { id: 'early-10s', name: 'Early 2010s', from: 2010 },
];

// How much experience in one discipline helps in another (Luke: some are more related than others).
const rel = (id: string, name: string, related: Record<string, number>): DisciplineDef => ({ id, name, related: { ...related, [id]: 1 } });
export const disciplines: DisciplineDef[] = [
  rel('formula', 'Single seaters', { indy: 0.7, electric: 0.7, prototype: 0.6, gt: 0.45, stock: 0.25, rallycross: 0.2 }),
  rel('indy', 'American open wheel', { formula: 0.7, stock: 0.45, prototype: 0.55, electric: 0.5, gt: 0.4, rallycross: 0.2 }),
  rel('stock', 'Stock cars', { indy: 0.4, gt: 0.4, prototype: 0.3, formula: 0.2, rallycross: 0.3, electric: 0.2 }),
  rel('prototype', 'Prototypes', { gt: 0.7, formula: 0.6, indy: 0.5, electric: 0.5, stock: 0.3, rallycross: 0.2 }),
  rel('gt', 'GT cars', { prototype: 0.7, stock: 0.4, formula: 0.4, indy: 0.35, electric: 0.35, rallycross: 0.3 }),
  rel('rallycross', 'Rallycross', { gt: 0.3, stock: 0.3, formula: 0.2, indy: 0.2, prototype: 0.2, electric: 0.25 }),
  rel('electric', 'Electric street racing', { formula: 0.75, indy: 0.5, prototype: 0.5, gt: 0.4, stock: 0.2, rallycross: 0.25 }),
];

const cls = (id: string, name: string, discipline: string, basePace: number, driversPerCar = 1, spec = false): ClassDef =>
  ({ id, name, discipline, basePace, driversPerCar, spec });
export const classes: ClassDef[] = [
  cls('gp1-00', 'GP1 (early 2000s)', 'formula', 1), cls('gp1-05', 'GP1 (late 2000s)', 'formula', 0.99), cls('gp1-10', 'GP1 (early 2010s)', 'formula', 1.01),
  cls('gp2', 'GP2', 'formula', 1.09, 1, true),
  cls('r500-00', 'R500 (early 2000s)', 'indy', 1.05, 1, true), cls('r500-05', 'R500 (late 2000s)', 'indy', 1.05, 1, true), cls('r500-10', 'R500 (early 2010s)', 'indy', 1.06, 1, true),
  cls('stock-gen4', 'Stock Car', 'stock', 1.4, 1, true), cls('stock-2', 'Stock Car second tier', 'stock', 1.46, 1, true), cls('truck', 'Trucks', 'stock', 1.52, 1, true),
  cls('lmp900', 'LMP900', 'prototype', 1.13, 2), cls('gt1', 'GT1', 'gt', 1.27, 2),
  cls('lmp1', 'LMP1', 'prototype', 1.09, 2), cls('gte', 'GTE', 'gt', 1.3, 2),
  cls('gt3', 'GT3', 'gt', 1.33, 2), cls('gt4', 'GT4', 'gt', 1.44, 2, true),
  cls('voltx', 'VoltX', 'electric', 1.42, 1, true), cls('rallyx', 'RallyX', 'rallycross', 1, 1, true),
];

const top = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];
export const points: PointsTable[] = [
  { id: 'top-10', race: top, finishersOnly: true },
  { id: 'top-10-pole', race: top, pole: 1, finishersOnly: true },
  { id: 'r500', race: [50, 40, 35, 32, 30, 28, 26, 24, 22, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 5, 5, 5, 5, 5, 5, 5, 5], pole: 1, finishersOnly: false },
  { id: 'stock', race: Array.from({ length: 43 }, (_, i) => i === 0 ? 185 : i === 1 ? 170 : i < 6 ? 170 - 5 * (i - 1) : i < 11 ? 150 - 4 * (i - 5) : 130 - 3 * (i - 10)), finishersOnly: false },
  { id: 'voltx', race: top, pole: 3, fastestLap: 1, fastestLapTop: 10, finishersOnly: true },
  { id: 'rallyx', race: [60, 50, 43, 37, 32, 28, 25, 22, 19, 17, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1], finishersOnly: false },
];

const mk = (id: string, name: string, country: string, colour: string): MakeDef => ({ id, name, country, colour });
export const makes: MakeDef[] = [
  mk('audi', 'Audi', 'GER', '#b9bcc0'), mk('panoz', 'Panoz', 'USA', '#7a1f2b'), mk('bentley', 'Bentley', 'GBR', '#0f4d2e'),
  mk('cadillac', 'Cadillac', 'USA', '#c9a24b'), mk('toyota', 'Toyota', 'JPN', '#d8232a'), mk('acura', 'Acura', 'USA', '#e8e8e8'),
  mk('chrysler', 'Chrysler', 'USA', '#9aa3ad'), mk('nissan', 'Nissan', 'JPN', '#1f4fa3'), mk('porsche', 'Porsche', 'GER', '#f4f4f1'),
  mk('bmw', 'BMW', 'GER', '#2f6fb0'), mk('dodge', 'Dodge', 'USA', '#c8102e'), mk('maserati', 'Maserati', 'ITA', '#1c3f8f'),
  mk('ferrari', 'Ferrari', 'ITA', '#d40000'), mk('lister', 'Lister', 'GBR', '#0f5132'), mk('ford', 'Ford', 'USA', '#1b4f9c'),
  mk('lamborghini', 'Lamborghini', 'ITA', '#d9c21c'), mk('koenigsegg', 'Koenigsegg', 'SWE', '#2a2a30'), mk('saleen', 'Saleen', 'USA', '#f2c500'),
  mk('chevrolet', 'Chevrolet', 'USA', '#f2c500'), mk('honda', 'Honda', 'JPN', '#e8e8e8'), mk('hyundai', 'Hyundai', 'KOR', '#7fc4ea'),
  mk('lexus', 'Lexus', 'JPN', '#f07a1a'), mk('mercedes', 'Mercedes', 'GER', '#c0c5c9'), mk('renault', 'Renault', 'FRA', '#f2d21f'),
  mk('peugeot', 'Peugeot', 'FRA', '#f4f4f1'), mk('aston-martin', 'Aston Martin', 'GBR', '#b7d433'), mk('mclaren', 'McLaren', 'GBR', '#f58220'),
  mk('jaguar', 'Jaguar', 'GBR', '#0f7b6c'), mk('ds', 'DS', 'FRA', '#c9a24b'), mk('mahindra', 'Mahindra', 'IND', '#d8232a'),
  mk('venturi', 'Venturi', 'MON', '#f4f4f1'), mk('nio', 'NIO', 'CHN', '#4cc3ea'), mk('norrsken', 'Norrsken', 'SWE', '#7fb93c'),
  mk('arclight', 'Arclight', 'USA', '#6a2c91'), mk('dragon', 'Dragon', 'USA', '#f06a2a'), mk('cobre', 'Cobre', 'CHI', '#b5623a'),
  mk('lancia', 'Lancia', 'ITA', '#1c3f8f'), mk('subaru', 'Subaru', 'JPN', '#1b4f9c'), mk('citroen', 'Citroën', 'FRA', '#c8102e'),
  mk('volkswagen', 'Volkswagen', 'GER', '#1f4fa3'), mk('mitsubishi', 'Mitsubishi', 'JPN', '#d8232a'), mk('dacia', 'Dacia', 'ROU', '#5e6b4c'),
  mk('alpine', 'Alpine', 'FRA', '#1f4fa3'), mk('mg', 'MG', 'GBR', '#c8102e'), mk('wuling', 'Wuling', 'CHN', '#d8232a'), mk('cupra', 'Cupra', 'ESP', '#b5623a'),
  mk('lynk-co', 'Lynk & Co', 'CHN', '#111111'), mk('volvo', 'Volvo', 'SWE', '#14213d'), mk('polestar', 'Polestar', 'SWE', '#f4f4f1'), mk('mazda', 'Mazda', 'JPN', '#7a1f2b'),
  mk('alfa-romeo', 'Alfa Romeo', 'ITA', '#a3112e'), mk('byd', 'BYD', 'CHN', '#d8232a'), mk('spark', 'Spark', 'FRA', '#b9bcc0'), mk('lola', 'Lola', 'GBR', '#0f5132'), mk('dallara', 'Dallara', 'ITA', '#1c3f8f'),
];

// Models by class. `key` is the car's id where it lives (Livery Garage unless said). A make's later
// car in the same class is its evo: it arrives some seasons into the cycle, in a year drawn per save.
type Row = [make: string, key: string, name: string, evo?: [key: string, name: string]];
const garage = (classId: string, folder: string, rows: Row[]): CarModelDef[] => rows.flatMap(([makeId, key, name, evo]) => {
  const first: CarModelDef = { id: classId + '/' + key, name, makeId, classId, asset: { source: 'livery-garage', key: folder + '/' + key } };
  return evo ? [first, { id: classId + '/' + evo[0], name: evo[1], makeId, classId, evoOf: first.id, asset: { source: 'livery-garage', key: folder + '/' + evo[0] } }] : [first];
});
const spec = (classId: string, key: string, name: string, makeIds: string[], source: NonNullable<CarModelDef['asset']>['source'] | null = 'livery-garage'): CarModelDef[] =>
  makeIds.map(makeId => ({ id: classId + '/' + makeId, name, makeId, classId, ...(source ? { asset: { source, key } } : {}) }));

export const models: CarModelDef[] = [
  ...garage('lmp900', 'lmp900', [['audi', 'audi', 'Audi R8'], ['panoz', 'panoz', 'Panoz LMP-1 Roadster-S'], ['bentley', 'bentley', 'Bentley Speed 8'],
    ['cadillac', 'cadillac', 'Cadillac LMP-02'], ['toyota', 'toyota', 'Toyota GT-One'], ['acura', 'acura', 'Acura LMP'], ['chrysler', 'chrysler', 'Chrysler LMP'],
    ['nissan', 'nissan', 'Nissan R391'], ['porsche', 'porsche', 'Porsche LMP2000'], ['bmw', 'bmw', 'BMW V12 LMR']]),
  ...garage('gt1', 'gt1', [['dodge', 'viper', 'Dodge Viper GTS-R'], ['maserati', 'maserati', 'Maserati MC12'], ['porsche', 'porsche', 'Porsche 911 GT3 RSR'],
    ['ferrari', 'ferrari', 'Ferrari 550'], ['lister', 'lister', 'Lister Storm'], ['nissan', 'nissan', 'Nissan GT-R'], ['ford', 'ford', 'Ford GT'],
    ['lamborghini', 'lamborghini', 'Lamborghini Murciélago R-SV'], ['koenigsegg', 'koenigsegg', 'Koenigsegg CCGT'], ['saleen', 'saleen', 'Saleen S7-R']]),
  ...garage('lmp1', 'lmp1', [['audi', 'audi-r18', 'Audi R18', ['audi-r18-evo', 'Audi R18 Evo']], ['porsche', 'porsche-919', 'Porsche 919', ['porsche-919-mk2', 'Porsche 919 Mk2']],
    ['toyota', 'toyota-ts030', 'Toyota TS030', ['toyota-ts050', 'Toyota TS050']], ['nissan', 'nissan-gt-r-lm', 'Nissan GT-R LM', ['nissan-r392', 'Nissan R392']],
    ['peugeot', 'peugeot-908', 'Peugeot 908', ['peugeot-908-evo', 'Peugeot 908 Evo']], ['cadillac', 'cadillac-lmp-12', 'Cadillac LMP-12', ['cadillac-lmp-12-evo', 'Cadillac LMP-12 Evo']],
    ['acura', 'acura-arx-lm', 'Acura ARX-LM', ['acura-arx-lm-evo', 'Acura ARX-LM Evo']]]),
  ...garage('gte', 'gte', [['ferrari', 'ferrari-458', 'Ferrari 458 GTE', ['ferrari-488', 'Ferrari 488 GTE']], ['chevrolet', 'corvette-c6r', 'Corvette C6.R', ['corvette-c7r', 'Corvette C7.R']],
    ['porsche', 'porsche-997', 'Porsche 911 GT3 RSR (997)', ['porsche-911-rsr', 'Porsche 911 RSR']], ['ford', 'ford-gt-early', 'Ford GT (2011)', ['ford-gt-late', 'Ford GT (2016)']],
    ['aston-martin', 'aston-martin-v8', 'Aston Martin V8 Vantage GTE', ['aston-martin-amr', 'Aston Martin Vantage AMR']], ['bmw', 'bmw-m3', 'BMW M3 GT2', ['bmw-m8', 'BMW M8 GTE']]]),
  ...garage('gt3', 'gt3', [['mercedes', 'mercedes-sls', 'Mercedes SLS AMG GT3', ['mercedes-amg-gt3', 'Mercedes-AMG GT3']], ['bmw', 'bmw-z4', 'BMW Z4 GT3'], ['lamborghini', 'lamborghini-gallardo', 'Lamborghini Gallardo GT3', ['lamborghini-huracan-gt3', 'Lamborghini Huracán GT3']],
    ['audi', 'audi-r8', 'Audi R8 LMS', ['audi-r8-2015-gt3', 'Audi R8 LMS (second generation)']], ['ferrari', 'ferrari-458-gt3', 'Ferrari 458 GT3'], ['mclaren', 'mclaren-12c', 'McLaren 12C GT3'], ['jaguar', 'jaguar-xkr', 'Jaguar XKR GT3', ['emil-frey-jaguar', 'Emil Frey Jaguar GT3']],
    ['nissan', 'nissan-gt-r', 'Nissan GT-R GT3', ['nissan-gtr-nismo-gt3', 'Nissan GT-R Nismo GT3']], ['aston-martin', 'aston-martin-v12', 'Aston Martin V12 Vantage GT3'], ['bentley', 'bentley-continental', 'Bentley Continental GT3'],
    ['porsche', 'porsche-997-gt3', 'Porsche 911 GT3 R (997)', ['porsche-991-gt3', 'Porsche 911 GT3 R (991)']],
    // Makes that join later, in a year drawn per save (gt3Cars.ts).
    ['cadillac', 'cadillac-ats-v-gt3', 'Cadillac ATS-V.R GT3'], ['honda', 'honda-nsx', 'Honda NSX GT3'], ['acura', 'acura-nsx', 'Acura NSX GT3']]),
  ...garage('stock-gen4', 'stock-car', [['chevrolet', 'chevrolet', 'Chevrolet Camaro'], ['ford', 'ford', 'Ford Mustang'], ['dodge', 'dodge', 'Dodge Charger'], ['toyota', 'toyota', 'Toyota Camry'],
    ['honda', 'honda', 'Honda Accord'], ['nissan', 'nissan', 'Nissan Z'], ['hyundai', 'hyundai', 'Hyundai Ioniq 6'], ['bmw', 'bmw', 'BMW M4'], ['cadillac', 'cadillac', 'Cadillac CT5'], ['lexus', 'lexus', 'Lexus RC']]),
  // Spec and engine-make classes: one chassis, the make is the engine or the badge.
  ...spec('gp1-00', 'single-seater/early-2000s', 'GP1 car', ['ferrari', 'mercedes', 'bmw', 'honda', 'toyota', 'renault', 'ford', 'peugeot']),
  ...spec('gp1-05', 'single-seater/late-2000s', 'GP1 car', ['ferrari', 'mercedes', 'bmw', 'honda', 'toyota', 'renault', 'ford', 'peugeot']),
  ...spec('gp1-10', 'single-seater/early-2010s', 'GP1 car', ['ferrari', 'mercedes', 'bmw', 'honda', 'toyota', 'renault', 'ford', 'peugeot']),
  ...spec('r500-00', 'r500/early-2000s', 'R500 car', ['honda', 'toyota', 'chevrolet']),
  ...spec('r500-05', 'r500/late-2000s', 'R500 car', ['honda', 'toyota', 'chevrolet']),
  ...spec('r500-10', 'r500/early-2010s', 'R500 car', ['honda', 'chevrolet']),
  ...spec('gp2', '', 'GP2 car', ['renault'], null), ...spec('gt4', '', 'GT4 car', ['porsche', 'bmw', 'aston-martin', 'ford', 'mclaren'], null),
  ...spec('stock-2', '', 'Second-tier stock car', ['chevrolet', 'ford', 'dodge', 'toyota'], null), ...spec('truck', '', 'Truck', ['chevrolet', 'ford', 'dodge', 'toyota'], null),
  ...[['renault', 'arrow'], ['ds', 'arrow'], ['venturi', 'arrow'], ['arclight', 'arrow'], ['jaguar', 'bruiser'], ['mahindra', 'bruiser'], ['nio', 'bruiser'], ['dragon', 'bruiser'],
    ['audi', 'delta'], ['bmw', 'delta'], ['norrsken', 'delta'], ['cobre', 'delta']].map(([makeId, chassis]): CarModelDef =>
    ({ id: 'voltx/' + makeId, name: chassis[0].toUpperCase() + chassis.slice(1), makeId, classId: 'voltx', asset: { source: 'voltx', key: chassis } })),
  // RallyX's own 26 cars: `key` is the car's id in RallyX.
  ...[['lancia', 'lancia-delta', 'Lancia Delta'], ['renault', 'renault-5', 'Renault 5'], ['alpine', 'alpine-a290', 'Alpine A290'], ['audi', 'audi-quattro', 'Audi Quattro'],
    ['ford', 'ford-rs200', 'Ford RS200'], ['toyota', 'toyota-celica', 'Toyota Celica'], ['subaru', 'subaru-impreza', 'Subaru Impreza'], ['mg', 'mg-metro', 'MG Metro'], ['wuling', 'wuling', 'Wuling'],
    ['peugeot', 'peugeot-205', 'Peugeot 205'], ['hyundai', 'hyundai-pony', 'Hyundai Pony'], ['citroen', 'citroen-visa', 'Citroën Visa'], ['dacia', 'dacia-1300', 'Dacia 1300'],
    ['cupra', 'cupra-ibiza', 'Cupra Ibiza'], ['bmw', 'bmw-m3', 'BMW M3'], ['volkswagen', 'vw-golf', 'Volkswagen Golf'], ['honda', 'honda-civic', 'Honda Civic'], ['lynk-co', 'lynk-co', 'Lynk & Co'],
    ['volvo', 'volvo-480', 'Volvo 480'], ['polestar', 'polestar', 'Polestar'], ['nissan', 'nissan-z', 'Nissan Z'], ['mitsubishi', 'mitsubishi-lancer', 'Mitsubishi Lancer'], ['mazda', 'mazda-3', 'Mazda 3'],
    ['mercedes', 'mercedes-190e', 'Mercedes 190E'], ['alfa-romeo', 'alfa-giulietta', 'Alfa Romeo Giulietta'], ['byd', 'byd-flyer', 'BYD Flyer']].map(([makeId, key, name]): CarModelDef =>
    ({ id: 'rallyx/' + key, name, makeId, classId: 'rallyx', asset: { source: 'rallyx', key } })),
];
