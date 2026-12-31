// Trial races for GP1, R500 and stock cars outside a career: a made-up RaceSetup with the Garage's
// teams, so the trial takes the same road as a career race.
import { GT3_JEWELS, GT3_NEWCOMERS, specialFor } from '../universe/data/gt3Teams.ts';
import type { RaceEntry, RaceSetup } from '../universe/types.ts';
import { openClasses, openEras, type OpenClass, type OpenEra } from '../rules/open.ts';
import { roster } from '../world/roster.ts';
import { classIdOf, openTracks, type OpenKind } from './open.ts';
import { stockField } from './stockField.ts';

export type OpenTrial = { format: 'open'; cls: OpenKind['cls']; era: OpenEra | 'late-2010s'; track: string; laps: number; seed: number;
  cautions?: boolean; overtime?: boolean; weather?: 'dry' | 'damp' | 'wet' | 'changing' };

const ERAS = Object.keys(openEras) as OpenEra[];
// Garage src/singleSeaterTeams.ts at 4c04215: id, name, number, and the car's two colours per era.
type Team = [id: string, name: string, number: number, colours: [string, string][], second?: number];
export const gp1Teams: Team[] = [
  ['phantom-talon', 'Phantom Talon', 64, [['#4a2c8e', '#17161d'], ['#bb9ceb', '#17161d'], ['#211435', '#bb9ceb']], 65],
  ['kingswood-motorsport', 'Kingswood Motorsport', 5, [['#123f30', '#f3e8ce'], ['#123f30', '#f3e8ce'], ['#f3e8ce', '#123f30']], 4],
  ['insurgent-motorsport', 'Insurgent Motorsport', 71, [['#121418', '#121418'], ['#121418', '#e2202e'], ['#121418', '#121418']], 72],
  ['imperial-racing', 'Imperial Racing', 81, [['#641b35', '#161416'], ['#641b35', '#161416'], ['#641b35', '#161416']], 82],
  ['sugar-rush-racing', 'Sugar Rush Racing', 48, [['#8a4fd0', '#f6f6f7'], ['#e20074', '#111114'], ['#111114', '#f2a7bb']], 49],
  ['al-saqr-racing', 'Al Saqr Racing', 18, [['#c6ae82', '#f1e6a8'], ['#14233c', '#c6ae82'], ['#33383e', '#c49a4e']], 19],
  ['minardi-motorsport', 'Minardi Motorsport', 66, [['#0c1730', '#f5c21b'], ['#f4f5f2', '#0c1730'], ['#0c1730', '#f5c21b']], 67],
  ['manor', 'Manor', 44, [['#fbf7ec', '#ff7900'], ['#ff7900', '#b3261e'], ['#b3261e', '#fbf7ec']], 45],
  ['monarch-works', 'Monarch Works', 88, [['#14171c', '#f8f8f5'], ['#f8f8f5', '#14171c'], ['#f8f8f5', '#f8f8f5']], 89],
  ['marc-vds-racing-team', 'Marc VDS Racing Team', 23, [['#17171a', '#17171a'], ['#6b2138', '#1f57dd'], ['#6b2138', '#ff7f1e']], 24],
  ['dragon-racing-red', 'Dragon Racing', 7, [['#a3112e', '#f4f3f1'], ['#a3112e', '#141216'], ['#a3112e', '#a3112e']]],
  ['dragon-racing-white', 'Dragon Racing', 6, [['#f4f3f1', '#a3112e'], ['#f4f3f1', '#141216'], ['#f4f3f1', '#f4f3f1']]],
];
// R500 has no liveries yet: twelve made-up teams in plain paint.
const r500Paint: [string, string][] = [['#c8161d', '#f3f1ea'], ['#f2b71f', '#1f2328'], ['#1b4fb8', '#f06a1e'], ['#0f7a4b', '#f3f1ea'],
  ['#1f2328', '#d9a441'], ['#f3f1ea', '#1b4fb8'], ['#6a2c91', '#f2b71f'], ['#e2561b', '#1f2328'], ['#19a0c4', '#f3f1ea'],
  ['#8c1c2c', '#d7d9dc'], ['#d7d9dc', '#c8161d'], ['#11284a', '#7fd13b']];

// GT3: the makes' early 2010s cars, two for each team, with the team's colours. In plain paint until they have liveries.
type Gt3Team = [id: string, name: string, make: string, model: string, numbers: [number, number], colours: [string, string]];
export const gt3Teams: Gt3Team[] = [
  ['marc-vds-racing-team', 'Marc VDS Racing Team', 'bmw', 'bmw-z4', [3, 4], ['#6b2138', '#1f57dd']],
  ['flying-lizard', 'Flying Lizard Motorsports', 'porsche', 'porsche-997-gt3', [44, 45], ['#c8161d', '#f3f1ea']],
  ['iron-lynx', 'Iron Lynx', 'ferrari', 'ferrari-458-gt3', [60, 61], ['#f5d21b', '#15161a']],
  ['minardi-motorsport', 'Minardi Motorsport', 'lamborghini', 'lamborghini-gallardo', [66, 67], ['#0c1730', '#f5c21b']],
  ['phantom-talon', 'Phantom Talon', 'audi', 'audi-r8', [64, 65], ['#4a2c8e', '#17161d']],
  ['monarch-works', 'Monarch Works', 'mercedes', 'mercedes-sls', [88, 89], ['#14171c', '#f8f8f5']],
  ['manor', 'Manor', 'mclaren', 'mclaren-12c', [14, 15], ['#ff7900', '#fbf7ec']],
  ['kingswood-motorsport', 'Kingswood Motorsport', 'jaguar', 'jaguar-xkr', [5, 6], ['#123f30', '#f3e8ce']],
  ['midnight-pack', 'Midnight Pack', 'nissan', 'nissan-gt-r', [35, 36], ['#4b2a86', '#76b900']],
  ['trident-racing', 'Trident Racing', 'aston-martin', 'aston-martin-v12', [97, 98], ['#1c4fa0', '#c9a24a']],
  ['al-saqr-racing', 'Al Saqr Racing', 'bentley', 'bentley-continental', [18, 19], ['#c6ae82', '#14233c']],
  ['extreme-speed-motorsports', 'Extreme Speed Motorsports', 'ferrari', 'ferrari-458-gt3', [56, 57], ['#15161a', '#b6e01e']],
  ['iron-force-racing', 'Iron Force Racing', 'porsche', 'porsche-997-gt3', [69, 70], ['#2a2d31', '#e2561b']],
  ['imperial-racing', 'Imperial Racing', 'audi', 'audi-r8', [81, 82], ['#641b35', '#d9b65a']],
  ['sugar-rush-racing', 'Sugar Rush Racing', 'mercedes', 'mercedes-sls', [48, 49], ['#e20074', '#f6f6f7']],
];

// The same teams in the late 2010s: those whose make has a new car race it, and two have moved to a make that is new to GT3.
const GT3_NEW: Record<string, string> = { porsche: 'porsche-991-gt3', mercedes: 'mercedes-amg-gt3', lamborghini: 'lamborghini-huracan-gt3', audi: 'audi-r8-2015-gt3',
  nissan: 'nissan-gtr-nismo-gt3', jaguar: 'emil-frey-jaguar' };
const GT3_MOVED: Record<string, [make: string, model: string]> = { 'extreme-speed-motorsports': ['acura', 'acura-nsx'] };
// The Garage's painted teams take the places of four of them.
const PLACES = ['minardi-motorsport', 'phantom-talon', 'imperial-racing', 'sugar-rush-racing'];
const lateTeams = gt3Teams.map(([id, name, make, model, ...rest]): Gt3Team => {
  const team = GT3_NEWCOMERS[PLACES.indexOf(id)];
  if (team) return [team.id, team.name, team.makeId, team.modelId.split('/')[1], team.numbers.map(Number) as [number, number], team.colours];
  return [id, name, ...(GT3_MOVED[id] ?? [make, GT3_NEW[make] ?? model]), ...rest] as Gt3Team;
});

export function parseOpen(params: URLSearchParams): OpenTrial {
  const one = (key: string) => params.getAll(key).length === 1 ? params.get(key)! : '';
  const cls = one('class') as OpenTrial['cls'], era = (one('era') || (cls === 'gt3' ? 'early-2010s' : 'early-2000s')) as OpenTrial['era'], track = one('track');
  const laps = Number(one('laps')), seed = Number(one('seed') || 27);
  const on = (key: string) => (params.get(key) ?? 'on') === 'on';
  if (params.get('open') !== 'race' || params.get('format') !== 'open' || !Object.hasOwn(openTracks, cls) || !(ERAS.includes(era as OpenEra) || (cls === 'gt3' && era === 'late-2010s'))
    || !openTracks[cls].includes(track) || !Number.isInteger(laps) || laps < 2 || laps > 500
    || !Number.isInteger(seed) || seed < 1 || seed > 0x7fffffff) throw Error('Unavailable race');
  const weather = (['damp', 'wet', 'changing'] as const).find(w => w === params.get('weather')) ?? 'dry';
  return { format: 'open', cls, era, track, laps, seed, cautions: on('cautions'), overtime: on('overtime'), weather };
}

/** The model a car of this class and era is, as the viewer knows it. R500 has a kit for ovals. */
export const openModel = (cls: OpenClass, era: OpenEra, track: string) =>
  cls === 'gp1' ? 'gp1-' + era : 'r500-' + era + (track.endsWith('-oval') ? '-oval' : '-road');

export function trialSetup(trial: OpenTrial): RaceSetup {
  const { cls, track, laps, seed } = trial, era = trial.era as OpenEra, late = trial.era === 'late-2010s';
  const drivers = roster(cls === 'gt3' ? 54 : 24);
  const eraAt = late ? ERAS.length : ERAS.indexOf(era);
  let entries: RaceEntry[];
  const classId = classIdOf({ cls, era });
  const person = (i: number) => ({ driverIds: [drivers[i].driver.id], ratings: [{ ...drivers[i].driver.ratings } as RaceEntry['ratings'][number]],
    drivers: [{ name: drivers[i].driver.name, code: drivers[i].driver.code }] });
  if (cls === 'stock') {
    entries = stockField({ seed, laps }).entries.map((e, i) => ({
      entryId: e.seatId, orgId: e.organisationId, car: i % 2 + 1, classId, number: String(e.driver.number), makeId: e.make.toLowerCase(),
      modelId: e.model, liveryId: e.livery, ...person(i), pace: 1, reliability: 1,
      team: { name: e.teamName, short: e.teamName.slice(0, 3).toUpperCase(), colours: ['#888888', '#222222'] },
    }));
  } else if (cls === 'gt3') {
    entries = (late ? lateTeams : gt3Teams).flatMap(([id, name, makeId, model, numbers, colours]) => numbers.map((n, c) => ({ id, name, makeId, model, n, c, colours })))
      .map(({ id, name, makeId, model, n, c, colours }, i) => ({
        entryId: 'gt3-' + id + '-' + n, orgId: id, car: c + 1, classId, number: String(n), makeId, modelId: 'gt3/' + model,
        ...(GT3_JEWELS.includes(track) && specialFor(id, 'gt3/' + model, c + 1) ? { liveryId: specialFor(id, 'gt3/' + model, c + 1) } : {}),
        ...person(i), pace: 1, reliability: 1, team: { name, short: name.slice(0, 3).toUpperCase(), colours },
      }));
  } else if (cls === 'gp1') {
    entries = gp1Teams.flatMap(([id, name, number, colours, second]) => (second ? [number, second] : [number]).map(n => ({ id, name, n, colours })))
      .map(({ id, name, n, colours }, i) => ({
        entryId: 'gp1-' + id + '-' + n, orgId: id.replace(/-(red|white)$/, ''), car: i % 2 + 1, classId, number: String(n), makeId: 'gp1',
        modelId: openModel('gp1', era, track), liveryId: id + '-' + era, ...person(i), pace: 1, reliability: 1,
        team: { name, short: name.slice(0, 3).toUpperCase(), colours: colours[eraAt] },
      }));
  } else {
    entries = drivers.map((seat, i) => {
      const team = Math.floor(i / 2);
      return {
        entryId: 'r500-team-' + (team + 1) + '-' + (i % 2 + 1), orgId: 'r500-team-' + (team + 1), car: i % 2 + 1, classId, number: String(seat.driver.number),
        makeId: 'r500', modelId: openModel('r500', era, track), ...person(i), pace: 1, reliability: 1,
        team: { name: 'R500 Team ' + (team + 1), short: 'T' + (team + 1), colours: r500Paint[team] },
      };
    });
  }
  const id = 'trial-' + cls + '-' + era + '-' + track;
  return { id: id + '/race', eventId: id, session: 'race', seriesId: cls + '-trial', cycleId: classId, trackId: track, year: 2002 + 5 * eraAt,
    seed, laps, weather: trial.weather ?? 'dry', entries, rules: { era, cautions: trial.cautions !== false, overtime: trial.overtime !== false } };
}
export const openTitle = (cls: OpenKind['cls']) => cls === 'stock' ? 'Gen 4' : cls === 'gt3' ? 'GT3' : openClasses[cls];
