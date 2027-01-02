import type { RaceContext, RulesPlugin, TrackDef } from 'race-manager-3d-engine';
import { dragSpins, driveInGravel } from '../../content/generated/parc-ferme/rules/openwheel/gravel.ts';
import { roster, type Seat } from '../world/roster.ts';
import { strategyRules } from '../rules/c1/management.ts';
import { c1Rules } from '../rules/c1/rules.ts';
import { approachStreetCorner, raceSideBySide } from '../rules/passing.ts';
import { layouts, makes, models, type Layout, type Make } from './catalogue.ts';
import { parseStock, type StockTrial } from './stock.ts';
import { stockField } from './stockField.ts';
import { parseMixed, mixedField, type MixedTrial } from './multiclass.ts';
import { enduranceField, parseEndurance, type EnduranceTrial } from './lmp1.ts';
import { parsePrototype, prototypeField, type PrototypeTrial } from './prototypes.ts';
import { worksPaint } from './worksPaint.ts';
import type { Field } from './session.ts';

export const formats = {
  works: '24 cars · Works heat',
  customer: '24 cars · Independent heat',
  feature: '20 cars · Split strategies',
  pit: '20 cars · Shared pit test',
};
export type Trial = { track: Layout; model: Make; format: keyof typeof formats; laps?: number };
export function parseTrial(params: URLSearchParams): Trial {
  const track = params.get('track'), model = params.get('model'), format = params.get('format'), laps = Number(params.get('laps'));
  if (!track || !Object.hasOwn(layouts, track) || !model || !Object.hasOwn(makes, model) ||
      !format || !Object.hasOwn(formats, format)) throw Error('Unavailable C1 race. Choose a listed layout, make and grid.');
  return { track, model, format, ...(Number.isInteger(laps) && laps >= 2 && laps <= 50 ? { laps } : {}) } as Trial;
}

export function parseExhibition(params: URLSearchParams) {
  if (params.has('stock')) {
    if (['mixed', 'm6', 'lmp900', 'm1', 'm2', 'watch', 'overlap'].some(key => params.has(key))) throw Error('Conflicting race modes');
    return parseStock(params);
  }
  if (params.has('lmp1')) {
    if (['mixed', 'm6', 'lmp900', 'm1', 'm2', 'watch', 'overlap'].some(key => params.has(key))) throw Error('Conflicting race modes');
    return parseEndurance(params);
  }
  if (params.has('mixed')) {
    if (['m6', 'lmp900', 'm1', 'm2', 'watch', 'overlap'].some(key => params.has(key))) throw Error('Conflicting race modes');
    return parseMixed(params);
  }
  if (params.has('lmp900')) {
    if (['m6', 'm1', 'm2', 'watch', 'overlap'].some(key => params.has(key))) throw Error('Conflicting race modes');
    return parsePrototype(params);
  }
  return parseTrial(params);
}

export function exhibitionField(trial: Trial | PrototypeTrial | MixedTrial | StockTrial | EnduranceTrial) {
  if (trial.format === 'lmp1') return enduranceField(trial);
  if (trial.format === 'stock') return stockField(trial);
  if (trial.format === 'mixed') return mixedField(trial);
  return trial.format === 'lmp900' ? prototypeField(trial) : trialField(trial);
}

// Exhibition grids reuse the fictional drivers and numbers, independently of the
// saved championship. The selected make starts first. Its teammates share a box.
export function trialField({ model, format, laps = 5 }: Trial): Field {
  const roster54 = roster(54);
  const works = roster54.filter(e => !e.independent);
  const customers = roster54.filter(e => e.independent);
  const feature = format === 'pit' || format === 'feature';
  const start = models.indexOf(model);
  const makeAt = (index: number) => models[(start + index) % models.length];
  const slots: Seat[] = [];
  const factoryTeams = format === 'works' ? 8 : feature ? 4 : 0;
  const customerTeams = format === 'customer' ? 12 : feature ? 4 : 0;
  const teams = [...new Set(works.map(e => e.organisationId))];
  for (let seat = 0; seat < 3; seat++) {
    for (let t = 0; t < factoryTeams; t++) {
      const car = works.filter(e => e.organisationId === teams[t])[seat];
      const id = makeAt(t);
      const team = 'works-' + id;
      const key = team + '-seat-' + (seat + 1);
      slots.push({ ...car, model: id, make: makes[id], livery: worksPaint[id][seat],
        driver: { ...car.driver, team }, organisationId: team, teamName: makes[id] + ' Works',
        programmeId: team + '-c1', entryId: 'trial-' + key, seatId: key,
        calls: { feature, split: format === 'pit' ? 0 : seat } });
    }
    if (seat === 2) break;
    for (let t = 0; t < customerTeams; t++) {
      const car = customers[2 * t + seat];
      const id = makeAt(factoryTeams + t);
      slots.push({ ...car, model: id, make: makes[id],
        calls: { feature, split: format === 'pit' ? 0 : (t + seat) % 3 } });
    }
  }
  return { entries: slots, seed: 27, laps, weather: 'dry' };
}

export function trialContext(ctx: RaceContext, trial: Trial): RaceContext {
  const heat = trial.format === 'works' || trial.format === 'customer';
  const street = heat && trial.track === 'surfers-paradise';
  const base: RulesPlugin = heat ? c1Rules : strategyRules;
  return { ...ctx, rules: {
    ...base, version: (street ? 'm6.3-' : heat ? 'm6.2-' : 'm6.1-') + trial.format, maxLapSeconds: trial.track === 'le-mans' ? 450 : 260,
    // C1 heats have 24 starters. Keep contact severity and angle in the engine,
    // but reduce the chance a knock turns a car around in close traffic.
    knobs: heat ? { ...base.knobs, spinChance: 0.2 } : base.knobs,
    beforeTick(race, dt) { base.beforeTick!(race, dt); dragSpins(race, dt); },
    drive(race, car, target) {
      base.drive!(race, car, target);
      driveInGravel(race, car, target);
      if (street) approachStreetCorner(race, car, target, false);
      if (heat) raceSideBySide(race, car, target, street);
    },
  } };
}

// Browser-only dynamic imports keep the catalogue out of career workers.
export async function loadLayout(id: Layout): Promise<TrackDef> {
  const files = import.meta.glob<TrackDef>('../../content/generated/parc-ferme/tracks/*.json', { import: 'default' });
  const data = id === 'hockenheim' ? (await import('../../content/hockenheim.json')).default :
    await files['../../content/generated/parc-ferme/tracks/' + id + '.json']();
  if (data.id !== id) throw Error('Inconsistent circuit definition');
  return data as TrackDef;
}
