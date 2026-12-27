import { setup, teams } from '../race/grid.ts';

type Original = typeof setup.entries[number];
export type Seat = Omit<Original, 'model' | 'organisationId' | 'driver'> & {
  calls: { feature?: boolean; preparation?: number; split?: number; principalPlan?: boolean; marketPace?: number; development?: number; wearFactor?: number };
  organisationId: string;
  driver: Omit<Original['driver'], 'team'> & { team: string };
  model: string;
  make: string;
  teamName: string;
  independent: boolean;
};

type Driver = [number: number, name: string, code: string, pace: number, starts: number];
type Team = [model: string, make: string, organisation: string, name: string,
  drivers: [Driver, Driver] | [Driver, Driver, Driver]];

// Provisional C1 fixture. The works IDs match the Garage factory paint filenames.
const works: Team[] = [
  ['bmw', 'BMW', 'bmw-works-racing', 'BMW Works Racing',
    [[1, 'Ari Keller', 'KEL', 88, 82], [2, 'Romy West', 'WES', 80, 86], [3, 'Felix Haas', 'HAA', 85, 84]]],
  ['toyota', 'Toyota', 'toyota-gazoo-racing', 'Toyota Gazoo Racing',
    [[4, 'Yui Arai', 'ARA', 86, 85], [5, 'Kyle Rowe', 'ROW', 84, 78], [6, 'Riku Abe', 'ABE', 82, 86]]],
  ['nissan', 'Nissan', 'nismo', 'Nismo',
    [[7, 'Kaito Ueda', 'UED', 83, 87], [8, 'Leah Moss', 'MOS', 89, 83], [9, 'Kim Han', 'HAN', 81, 84]]],
  ['honda', 'Honda', 'mugen-power', 'Mugen Power',
    [[10, 'Nori Endo', 'END', 82, 88], [11, 'Hannah May', 'MAY', 86, 81], [12, 'Daiki Imai', 'IMA', 85, 84]]],
  ['audi', 'Audi', 'audi-sport', 'Audi Sport',
    [[17, 'Theo Stern', 'STE', 88, 82], [18, 'Ava Cook', 'COO', 85, 79], [19, 'Lukas Wirth', 'WIR', 79, 87]]],
  ['porsche', 'Porsche', 'porsche-motorsport', 'Porsche Motorsport',
    [[20, 'Jules Voss', 'VOS', 89, 84], [21, 'Filip Dahl', 'DAH', 84, 86], [22, 'Rita Perez', 'PER', 80, 88]]],
];

// The first six independents also enter the smaller integration field.
const customers: Team[] = [
  ['jaguar', 'Jaguar', 'woodvale', 'Woodvale Racing',
    [[30, 'Alex Hall', 'HAL', 85, 84], [31, 'Gary Shaw', 'SHA', 77, 81]]],
  ['mercedes', 'Mercedes', 'regen', 'Regen Motorsport',
    [[32, 'Dana Wolff', 'WOL', 87, 84], [33, 'Jan Graf', 'GRA', 82, 78]]],
  ['mg', 'MG', 'firth', 'Firth Autosport',
    [[34, 'Zoe King', 'KIN', 83, 89], [35, 'Sam Page', 'PAG', 79, 82]]],
  ['alfa-romeo', 'Alfa Romeo', 'rondine', 'Scuderia Rondine',
    [[36, 'Carlo Rota', 'ROT', 88, 80], [37, 'Gaia Mori', 'MOI', 78, 86]]],
  ['kia', 'Kia', 'summit', 'Summit Competition',
    [[38, 'Ji Park', 'PAR', 81, 82], [39, 'Noah Lee', 'LEE', 84, 85]]],
  ['maserati', 'Maserati', 'sirena', 'Sirena Corse',
    [[44, 'Marco Ricci', 'RIC', 86, 87], [45, 'Lina Rosa', 'ROS', 80, 84]]],
  ['ferrari', 'Ferrari', 'aurora', 'Aurora GT',
    [[46, 'Dario Sala', 'SAL', 85, 83], [47, 'Luca Villa', 'VIL', 77, 80]]],
  ['citroen', 'Citroën', 'garrigue', 'Garrigue Sport',
    [[48, 'Alice Roux', 'ROU', 86, 87], [49, 'Paul Noel', 'NOE', 82, 86]]],
  ['aston-martin', 'Aston Martin', 'silbury', 'Silbury Racing',
    [[50, 'Oscar Nash', 'NAS', 83, 88], [51, 'Ella Kerr', 'KER', 81, 87]]],
  ['mclaren', 'McLaren', 'westport', 'Westport Engineering',
    [[52, 'Jo Fox', 'FOX', 80, 85], [53, 'Finn Holt', 'HOL', 84, 80]]],
  ['bmw', 'BMW', 'gipfel', 'Gipfel Racing',
    [[54, 'Mia Koch', 'KOC', 90, 84], [55, 'Bram Maas', 'MAA', 81, 86]]],
  ['mazda', 'Mazda', 'harbour', 'Harbour Motorsport',
    [[56, 'Sara Wade', 'WAD', 85, 88], [57, 'Ben Cole', 'COL', 78, 84]]],
];

function seats([model, make, team, teamName, drivers]: Team): Seat[] {
  const independent = drivers.length === 2;
  return drivers.map(([number, name, code, pace, starts], index) => {
    const seatId = team + '-seat-' + (index + 1);
    return {
      seatId, entryId: 'c1-test-' + seatId, organisationId: team,
      programmeId: team + '-c1', classId: 'c1', competitionId: 'c1-test', seasonId: 'c1-test-01',
      model, make, teamName, independent,
      livery: independent ? 'test-' + seatId : team + '-' + (index + 1),
      driver: {
        id: 'driver-' + code.toLowerCase(), team, name, code, number,
        ratings: { pace, starts, aggression: 65, racecraft: 80, consistency: 86 },
      },
      calls: {},
    };
  });
}

export function roster(size: 24 | 54): Seat[] {
  const makes = { mazda: 'Mazda', peugeot: 'Peugeot', lamborghini: 'Lamborghini', volvo: 'Volvo' };
  const originals = structuredClone(setup.entries).map(entry => ({
    ...entry, make: makes[entry.model], teamName: teams[entry.model].name, independent: false,
  }));
  const extra = size === 24 ? customers.slice(0, 6) : [...works, ...customers];
  return [...originals, ...extra.flatMap(seats)];
}
