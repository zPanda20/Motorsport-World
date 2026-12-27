import { roster, type Seat } from '../world/roster.ts';
import { layouts, type Layout } from './catalogue.ts';
import type { Field } from './session.ts';

// Garage src/lmp900.ts. The model key alone cannot distinguish an Audi from its C1 counterpart.
export const prototypeModels = {
  audi: 'Audi R8', panoz: 'Panoz LMP-1', bentley: 'Bentley Speed 8', cadillac: 'Cadillac LMP-02',
  toyota: 'Toyota GT-One', acura: 'Acura LMP900', chrysler: 'Chrysler LMP', nissan: 'Nissan R391',
  porsche: 'Porsche LMP2000', bmw: 'BMW V12 LMR',
} as const;
export type Prototype = keyof typeof prototypeModels;
export type PrototypeTrial = { track: Layout; model: Prototype; format: 'lmp900' };

export function parsePrototype(params: URLSearchParams): PrototypeTrial {
  const track = params.get('track'), model = params.get('model');
  if (params.get('format') !== 'lmp900' || !track || !Object.hasOwn(layouts, track) ||
      !model || !Object.hasOwn(prototypeModels, model))
    throw Error('Unavailable LMP900 race. Choose a listed circuit and prototype.');
  return { track: track as Layout, model: model as Prototype, format: 'lmp900' };
}

// Two Garage paints per team. Cadillac's first two liveries are numbered 5 and 6.
type Team = [name: string, paint: string, firstNumber: number, organisation?: string];
const teams: Record<Prototype, Team> = {
  audi: ['Audi Sport', 'audi-sport', 1],
  panoz: ['Sugar Rush Racing', 'ici-paris-xl', 3, 'sugar-rush-racing'],
  bentley: ['Phantom Talon', 'talon', 7, 'phantom-talon'],
  cadillac: ['Cadillac Racing', 'cadillac-racing-lmp-02', 5, 'cadillac-racing'],
  toyota: ['Toyota Gazoo Racing', 'toyota-gazoo-racing', 9],
  acura: ['Strakka Racing', 'strakka-racing', 11],
  chrysler: ['Silver Bullet Racing', 'silver-bullet', 13, 'silver-bullet-racing'],
  nissan: ['Nismo', 'nismo', 15],
  porsche: ['Porsche Motorsport', 'porsche-motorsport', 17],
  bmw: ['BMW Works Racing', 'bmw-works-lmp900', 19, 'bmw-works-racing'],
};
const models = Object.keys(prototypeModels) as Prototype[];

// Bind people and paint to the two seats before rotating either row of the grid.
function registrations(): Seat[] {
  const drivers = roster(54);
  return [0, 1].flatMap(slot => models.map((model, i) => {
    const [teamName, paint, first, organisationId = paint] = teams[model];
    const programmeId = organisationId + '-lmp900';
    const seatId = programmeId + '-seat-' + (slot + 1);
    return {
      entryId: 'lmp900-trial-01-' + seatId, seatId, organisationId, programmeId,
      competitionId: 'lmp900-trial', seasonId: 'lmp900-trial-01', classId: 'lmp900',
      teamName, independent: model === 'panoz' || model === 'bentley' || model === 'acura' || model === 'chrysler',
      model, make: prototypeModels[model].split(' ')[0], livery: paint + '-' + (slot + 1),
      driver: { ...drivers[2 * i + slot].driver, team: organisationId, number: first + slot }, calls: {},
    };
  }));
}

export function validatePrototypes(field: Field) {
  const expected = new Map(registrations().map(e => [e.entryId, e]));
  const drivers = new Set<string>(), numbers = new Set<number>();
  for (const e of field.entries) {
    const seat = expected.get(e.entryId);
    if (!seat || e.classId !== seat.classId || e.competitionId !== seat.competitionId || e.seasonId !== seat.seasonId ||
        e.seatId !== seat.seatId || e.programmeId !== seat.programmeId || e.organisationId !== seat.organisationId ||
        e.model !== seat.model || e.make !== seat.make || e.livery !== seat.livery || e.teamName !== seat.teamName ||
        e.independent !== seat.independent || e.driver.team !== seat.organisationId || e.driver.id !== seat.driver.id ||
        e.driver.number !== seat.driver.number || drivers.has(e.driver.id) || numbers.has(e.driver.number))
      throw Error('Ineligible LMP900 entry ' + e.entryId);
    expected.delete(e.entryId);
    drivers.add(e.driver.id);
    numbers.add(e.driver.number);
  }
  if (expected.size) throw Error('Incomplete LMP900 grid');
}

export function prototypeField(trial: PrototypeTrial): Field {
  const start = models.indexOf(trial.model);
  if (start < 0 || trial.format !== 'lmp900' || !Object.hasOwn(layouts, trial.track)) throw Error('Invalid LMP900 trial');
  const seats = registrations();
  const entries = [0, models.length].flatMap(base =>
    models.map((_, i) => seats[base + (start + i) % models.length]));
  const field = { entries, seed: 27, laps: 5, weather: 'dry' };
  validatePrototypes(field);
  return field;
}
