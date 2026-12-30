// What VoltX adds to the world's static data. The foundation lane merges it into src/universe/data/:
// a make that the world already has under the same id is the same make.
import type { CarModelDef, ClassDef, DisciplineDef, MakeDef, PointsTable, SeriesDef, TrackRef } from '../../universe/types.ts';
import { CLASS, DISCIPLINE, SERIES, TEAMS } from './field.ts';

// `key` is the circuit's name in VoltX's shared/tracks.ts. Berlin is one place run both ways round.
const track = (id: string, key: string, name: string, region: TrackRef['region'], lapKm: number): TrackRef =>
  ({ id, name, region, kind: 'street', source: { catalogue: 'voltx', key }, lapKm });
export const tracks: TrackRef[] = [
  track('voltx-monaco', 'monaco', 'Monaco', 'europe', 3.332),
  track('voltx-bern', 'bern', 'Bern', 'europe', 2.715),
  track('voltx-berlin', 'tempelhof', 'Berlin Tempelhof', 'europe', 2.34),
  track('voltx-berlin-clockwise', 'tempelhof-clockwise', 'Berlin Tempelhof, clockwise', 'europe', 2.34),
  track('voltx-london', 'london', 'London', 'europe', 2.076),
  track('voltx-paris', 'paris', 'Paris', 'europe', 1.913),
  track('voltx-rome', 'rome', 'Rome', 'europe', 2.839),
  track('voltx-montreal', 'montreal-street', 'Montreal', 'americas', 2.711),
  track('voltx-new-york', 'new-york', 'New York', 'americas', 2.269),
  track('voltx-punta-del-este', 'punta-del-este', 'Punta del Este', 'americas', 2.706),
  track('voltx-santiago', 'santiago', 'Santiago', 'americas', 2.422),
  track('voltx-sao-paulo', 'sao-paulo', 'São Paulo', 'americas', 2.916),
  track('voltx-hong-kong', 'hong-kong', 'Hong Kong', 'asia-pacific', 1.876),
  track('voltx-seoul', 'seoul', 'Seoul', 'asia-pacific', 2.815),
  track('voltx-marrakesh', 'marrakesh', 'Marrakesh', 'asia-pacific', 2.964),
];

export const disciplines: DisciplineDef[] = [
  // Lift and coast on a street circuit: closest to other single seaters.
  { id: DISCIPLINE, name: 'Electric single seaters', related: { 'single-seater': 0.6 } },
];

const COUNTRY: Record<string, string> = { renault: 'FRA', jaguar: 'GBR', audi: 'GER', ds: 'FRA', mahindra: 'IND', bmw: 'GER', venturi: 'MON', nio: 'CHN', norrsken: 'SWE', arclight: 'USA', dragon: 'USA', cobre: 'CHI' };
export const makes: MakeDef[] = [
  ...TEAMS.map(team => ({ id: team.makeId, name: team.make, country: COUNTRY[team.makeId]!, colour: team.colours[0] })),
  { id: 'spark', name: 'Spark', country: 'FRA', colour: '#1f2328' },
  { id: 'lola', name: 'Lola', country: 'GBR', colour: '#1f2328' },
  { id: 'dallara', name: 'Dallara', country: 'ITA', colour: '#1f2328' },
];

// The three chassis race on equal pace. A team is a chassis and a powertrain make: the entry's `makeId` is the powertrain.
export const models: CarModelDef[] = [
  { id: 'voltx-arrow', name: 'Spark Arrow', makeId: 'spark', classId: CLASS, asset: { source: 'voltx', key: 'arrow' } },
  { id: 'voltx-bruiser', name: 'Lola Bruiser', makeId: 'lola', classId: CLASS, asset: { source: 'voltx', key: 'bruiser' } },
  { id: 'voltx-delta', name: 'Dallara Delta', makeId: 'dallara', classId: CLASS, asset: { source: 'voltx', key: 'delta' } },
];

// basePace is a guess beside the other classes, for the quick model only: about a GT car over a lap.
export const classes: ClassDef[] = [{ id: CLASS, name: 'VoltX', discipline: DISCIPLINE, basePace: 118, driversPerCar: 1, spec: true }];

// VoltX's own table: 3 for pole, 1 for the fastest lap if its driver finishes in the top ten.
export const points: PointsTable[] = [{ id: 'voltx', race: [25, 18, 15, 12, 10, 8, 6, 4, 2, 1], pole: 3, fastestLap: 1, fastestLapTop: 10, finishersOnly: true }];

// 12 rounds: six circuits, double-headers, drawn from the 15 layouts each season. Monaco is always one of them.
// The first rules are those of the series' first years: a second car at half distance. Attack Mode replaces it some
// seasons in, when each save chooses; module.ts reads the cycle and switches the rules on.
const cars = [{ classId: CLASS, cars: 24, carsPerTeam: 2 }];
export const series: SeriesDef[] = [{
  id: SERIES, name: 'VoltX', short: 'VX', family: 'voltx', kind: 'single', discipline: DISCIPLINE,
  opens: { from: 2012, to: 2014 },
  cycles: [
    { id: 'voltx-car-swap', eraId: 'early-2010s', name: 'Car swaps', window: { from: 2012, to: 2014 }, notice: 0, classes: cars, rounds: 12, pointsId: 'voltx', race: { laps: 20 } },
    { id: 'voltx-attack-mode', eraId: 'late-2010s', name: 'Attack Mode', window: { from: 2017, to: 2019 }, notice: 1, classes: cars, rounds: 12, pointsId: 'voltx', race: { laps: 20 } },
  ],
  factoryTeams: true, ownable: true, resultsOnly: false, numberOwner: 'team',
  development: 'spec', money: { carCost: 3000, prizeFund: 12000 },
  screen: 'voltx', runner: 'voltx',
  jewels: [{ round: 5, trackId: 'voltx-monaco', name: 'Monaco ePrix' }, { round: 6, trackId: 'voltx-monaco', name: 'Monaco ePrix, race 2' }],
  pool: tracks.filter(t => t.id !== 'voltx-monaco').map(t => t.id),
  weeks: { first: 10, last: 46 },
}];

export const VOLTX_DATA = { tracks, disciplines, makes, models, classes, points, series };
