import cars from '../../content/generated/parc-ferme/liveries/stock-car/cars.json' with { type: 'json' };
import { roster } from '../world/roster.ts';
import type { Field } from './session.ts';

// Parc Fermé's twelve default teams, two regular paint schemes per team.
// Identify each registration by its number, since some cars have one-off paints.
const grid = [27, 9, 5, 23, 26, 32, 1, 7, 2, 22, 13, 40, 28, 19, 16, 45, 73, 33, 4, 25, 17, 37, 80, 41];
const regulars = new Map(cars.flatMap(car => car.liveries
  .filter(paint => !('oneOff' in paint))
  .map(paint => [Number(paint.race), { car, paint }] as const)));

export function stockField({ seed, laps, cautions }: { seed: number; laps: number; cautions?: boolean }): Field {
  const drivers = roster(24);
  const entries = grid.map((number, i) => {
    const registration = regulars.get(number);
    if (!registration) throw Error('Missing stock car #' + number);
    const { car, paint } = registration;
    const organisationId = paint.name.toLowerCase().replaceAll(' ', '-');
    const programmeId = organisationId + '-gen4';
    const seatId = programmeId + '-' + number;
    return {
      entryId: 'stock-trial-01-' + seatId, seatId, organisationId, programmeId,
      competitionId: 'stock-trial', seasonId: 'stock-trial-01', classId: 'stock',
      teamName: paint.name, independent: false, model: car.id, make: car.name.split(' ')[0], livery: paint.id,
      // Under caution every car has its own pit box, which the rules look up by team.
      driver: { ...drivers[i].driver, team: cautions ? seatId : organisationId, number }, calls: {},
    };
  });
  return { seed, laps, weather: 'dry', entries };
}
