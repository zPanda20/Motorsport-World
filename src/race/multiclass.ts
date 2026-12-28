import type { TrackDef } from 'race-manager-3d-engine';
import { roster, type Seat } from '../world/roster.ts';
import { prototypeField, prototypeModels, type Prototype } from './prototypes.ts';
import type { Field } from './session.ts';

export const gtModels = {
  viper: 'Viper GTS-R', maserati: 'Maserati MC12', porsche: 'Porsche 911 GT3 RSR',
  ferrari: 'Ferrari 550 GTS', lister: 'Lister Storm', nissan: 'Nissan GT-R', ford: 'Ford GT',
  lamborghini: 'Lamborghini Murciélago R-SV', koenigsegg: 'Koenigsegg CCGT', saleen: 'Saleen S7-R',
} as const;
export type GT = keyof typeof gtModels;
export type MixedTrial = {
  format: 'mixed'; track: 'daytona'; model: Prototype; gt: GT; size: 20 | 40; laps: 5 | 12;
};

// Continue the two staggered lanes down the same stretch of asphalt.
// Apply to both the rendered grid markings and the physics start slots.
export function mixedLayout(def: TrackDef, size: MixedTrial['size']): TrackDef {
  if (def.id !== 'daytona') throw Error('Expected Daytona road course');
  return { ...def, grid: { ...def.grid, slots: size } };
}

export function parseMixed(params: URLSearchParams): MixedTrial {
  const value = (key: string) => params.getAll(key).length === 1 ? params.get(key) : null;
  const model = value('model'), gt = value('gt'), size = value('size'), laps = value('laps');
  if (value('format') !== 'mixed' || value('track') !== 'daytona' ||
      !model || !Object.hasOwn(prototypeModels, model) || !gt || !Object.hasOwn(gtModels, gt) ||
      (size !== '20' && size !== '40') || (laps !== '5' && laps !== '12'))
    throw Error('Invalid Daytona multi-class race');
  return { format: 'mixed', track: 'daytona', model: model as Prototype, gt: gt as GT,
    size: size === '20' ? 20 : 40, laps: laps === '5' ? 5 : 12 };
}

// Garage src/gt1.ts. Paint stems can differ from the organisation that
// operates both programmes (e.g. Phantom Talon runs Bentley and Koenigsegg).
type Team = [name: string, organisation: string, paint?: string];
const teams: Record<GT, Team> = {
  viper: ['Dodge Motorsports', 'dodge-motorsports'],
  maserati: ['Maserati Corse', 'maserati-corse'],
  porsche: ['Porsche Motorsport', 'porsche-motorsport', 'porsche-motorsport-gt1'],
  ferrari: ['Scuderia Ferrari Works Racing', 'scuderia-ferrari', 'scuderia-ferrari-gt1'],
  lister: ['Kingswood Motorsport', 'kingswood-motorsport', 'kingswood-motorsport-gt1'],
  nissan: ['Nismo', 'nismo', 'nismo-gt1'],
  ford: ['Ford Performance Racing', 'ford-performance', 'ford-performance-gt1'],
  lamborghini: ['Lamborghini Squadra Corse', 'lamborghini-squadra-corse'],
  koenigsegg: ['Phantom Talon', 'phantom-talon', 'talon-koenigsegg'],
  saleen: ['Hornet Sports', 'hornet-sports', 'hornet-sports-gt1'],
};
const models = Object.keys(gtModels) as GT[];
const competitionId = 'daytona-mixed', seasonId = competitionId + '-01';
const registration = (seatId: string) => ({ competitionId, seasonId, seatId, entryId: seasonId + '-' + seatId });

function grid(size: 20 | 40, model: Prototype, gt: GT): Seat[] {
  const prototypes = prototypeField({ track: 'daytona', format: 'lmp900', model }).entries
    .slice(0, size / 2).map(e => ({ ...e, ...registration(e.seatId) }));
  const drivers = roster(54).slice(20, 40);
  const start = models.indexOf(gt);
  const cars = Array.from({ length: size / 2 }, (_, index) => {
    const i = (start + index) % models.length, slot = Math.floor(index / models.length);
    const model = models[i];
    const [teamName, organisationId, paint = organisationId] = teams[model];
    const programmeId = organisationId + '-gt1';
    const seat = 2 * i + slot;
    return {
      ...registration(programmeId + '-seat-' + (slot + 1)), organisationId, programmeId, classId: 'gt1',
      teamName, independent: ['lister', 'koenigsegg', 'saleen'].includes(model),
      model, make: model === 'viper' ? 'Dodge' : gtModels[model].split(' ')[0],
      livery: paint + '-' + (slot + 1), calls: {},
      driver: { ...drivers[seat].driver, team: organisationId, number: 31 + seat },
    };
  });
  return [...prototypes, ...cars];
}

export function validateMixed(field: Field) {
  const { entries, seed, laps, weather } = field;
  if (!Array.isArray(entries) || (entries.length !== 20 && entries.length !== 40) ||
      seed !== 27 || weather !== 'dry' || (laps !== 5 && laps !== 12)) throw Error('Invalid mixed field');
  const expected = new Map(grid(entries.length, 'audi', 'viper').map(e => [e.entryId, e]));
  const drivers = new Set<string>(), numbers = new Set<number>(), seats = new Set<string>();
  for (const [i, entry] of entries.entries()) {
    const seat = expected.get(entry.entryId);
    if (!seat || entry.classId !== (i < entries.length / 2 ? 'lmp900' : 'gt1') ||
        entry.classId !== seat.classId || entry.seatId !== seat.seatId || entry.seasonId !== seasonId ||
        entry.competitionId !== competitionId || entry.programmeId !== seat.programmeId ||
        entry.organisationId !== seat.organisationId || entry.teamName !== seat.teamName ||
        entry.independent !== seat.independent || entry.model !== seat.model || entry.make !== seat.make ||
        entry.livery !== seat.livery || entry.driver.team !== seat.organisationId ||
        entry.driver.id !== seat.driver.id || entry.driver.number !== seat.driver.number ||
        seats.has(entry.seatId) || drivers.has(entry.driver.id) || numbers.has(entry.driver.number))
      throw Error('Ineligible Daytona entry ' + entry.entryId);
    expected.delete(entry.entryId);
    drivers.add(entry.driver.id);
    numbers.add(entry.driver.number);
    seats.add(entry.seatId);
  }
  if (expected.size) throw Error('Incomplete Daytona grid');
}

export function mixedField(trial: MixedTrial): Field {
  if (trial.track !== 'daytona' || trial.format !== 'mixed' || !Object.hasOwn(prototypeModels, trial.model) ||
      !Object.hasOwn(gtModels, trial.gt) || (trial.size !== 20 && trial.size !== 40)) throw Error('Invalid mixed trial');
  const field = { seed: 27, weather: 'dry', laps: trial.laps, entries: grid(trial.size, trial.model, trial.gt) };
  validateMixed(field);
  return field;
}
