import type { RaceSetup } from 'race-manager-3d-engine';

export const teams = {
  mazda: { id: 'mazda-motorsports', name: 'Mazda Motorsports' },
  peugeot: { id: 'peugeot-sport', name: 'Peugeot Sport' },
  lamborghini: { id: 'lamborghini-squadra-corse', name: 'Lamborghini Squadra Corse' },
  volvo: { id: 'volvo-motorsport', name: 'Volvo Motorsport' },
} as const;

// Fictional M1 test drivers. Seat number and paint belong to the entry.
function enter(model: keyof typeof teams, variant: 1 | 2 | 3, number: number, name: string,
               code: string, pace: number, starts: number) {
  const team = teams[model].id;
  const seatId = team + '-seat-' + variant;
  return {
    entryId: 'c1-test-' + seatId, seatId, model, livery: team + '-' + variant,
    organisationId: team, programmeId: team + '-c1', classId: 'c1',
    competitionId: 'c1-test', seasonId: 'c1-test-01',
    driver: {
      id: 'driver-' + code.toLowerCase(), team, name, code, number,
      ratings: { pace, starts, aggression: 65, racecraft: 80, consistency: 86 },
    },
    calls: {},
  };
}

export const setup = {
  seed: 27, laps: 5, weather: 'dry',
  entries: [
    enter('mazda', 1, 27, 'Mika Sato', 'SAT', 82, 80),
    enter('peugeot', 1, 14, 'Luc Garnier', 'GAR', 85, 84),
    enter('lamborghini', 1, 63, 'Nina Riva', 'RIV', 88, 76),
    enter('volvo', 1, 41, 'Axel Berg', 'BER', 83, 89),
    enter('peugeot', 2, 15, 'Ana Vidal', 'VID', 79, 88),
    enter('mazda', 2, 28, 'Hugo Reed', 'REE', 90, 82),
    enter('volvo', 2, 42, 'Liv Falk', 'FAL', 86, 80),
    enter('lamborghini', 2, 64, 'Leo Costa', 'COS', 80, 85),
    enter('volvo', 3, 43, 'Oskar Lind', 'LIN', 89, 83),
    enter('lamborghini', 3, 65, 'Iris Braun', 'BRA', 84, 81),
    enter('mazda', 3, 29, 'Ren Ito', 'ITO', 81, 86),
    enter('peugeot', 3, 16, 'Lena Morel', 'MOR', 87, 90),
  ],
} satisfies RaceSetup;
