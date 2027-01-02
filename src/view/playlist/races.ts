// The playlist (#playlist): one short race on every track, every class in turn. Only what is raced where; player.ts plays it.
import { data, singleRace } from '../../universe/api.ts';
import type { Make } from '../../race/catalogue.ts';

/** What can race: a series with its cars of one era, or the Class 1 trial, which is not a series of the world yet. */
const kinds = {
  'gp1-00': { name: 'GP1, early 2000s', series: 'gp1', kmh: 205 }, 'gp1-05': { name: 'GP1, late 2000s', series: 'gp1', kmh: 205 }, 'gp1-10': { name: 'GP1, early 2010s', series: 'gp1', kmh: 205 },
  'r500-00': { name: 'R500, early 2000s', series: 'r500', kmh: 190 }, 'r500-05': { name: 'R500, late 2000s', series: 'r500', kmh: 190 }, 'r500-10': { name: 'R500, early 2010s', series: 'r500', kmh: 190 },
  'stock-gen4': { name: 'Stock Car', series: 'stock', kmh: 165 },
  'endurance-00': { name: 'LMP900 and GT1', series: 'endurance-world', kmh: 190 }, 'endurance-10': { name: 'LMP1 and GTE', series: 'endurance-world', kmh: 200 },
  'gt3-10': { name: 'GT3, early 2010s', series: 'gt3-world', kmh: 165 }, 'gt3-late': { name: 'GT3, late 2010s', series: 'gt3-world', cycle: 'gt3-10', year: 2020, kmh: 165 },
  'c1': { name: 'Class 1', series: '', kmh: 175 },
  'voltx-car-swap': { name: 'VoltX, car swap years', series: 'voltx', kmh: 105 }, 'voltx-attack-mode': { name: 'VoltX, Attack Mode years', series: 'voltx', kmh: 105 },
  'rallyx-europe': { name: 'RallyX', series: 'rallyx-europe', cycle: 'rallyx-1', kmh: 80 }, 'rallyx-americas': { name: 'RallyX', series: 'rallyx-americas', cycle: 'rallyx-1', kmh: 80 },
  'rallyx-asia-pacific': { name: 'RallyX', series: 'rallyx-asia-pacific', cycle: 'rallyx-1', kmh: 80 },
} satisfies Record<string, { name: string; series: string; cycle?: string; year?: number; kmh: number }>;
type Kind = keyof typeof kinds;

const voltx = data.tracks.filter(t => t.source?.catalogue === 'voltx').map(t => t.id);
const rallyx = (region: string) => data.tracks.filter(t => t.source?.catalogue === 'rallyx' && t.region === region).map(t => t.id).join(' ');
/** Which cars race where. Each group is spread over the whole list, and its kinds take turns, so every class comes up early. */
const groups: [Kind, string][][] = [
  [['gp1-10', 'monaco spa montreal'], ['gp1-00', 'silverstone suzuka hockenheim'], ['gp1-05', 'imola barcelona red-bull-ring']],
  [['r500-10', 'indianapolis-oval watkins-glen-long michigan-oval lava-coast pocono-oval'], ['r500-00', 'surfers-paradise auto-club-oval cleveland milwaukee-oval'], ['r500-05', 'chicagoland-oval long-beach kansas-oval mosport']],
  [['stock-gen4', 'daytona-oval bristol-oval talladega-oval watkins-glen-short charlotte-oval dover-oval las-vegas-oval homestead-oval']],
  [['endurance-10', 'le-mans nurburgring interlagos portimao'], ['endurance-00', 'laguna-seca daytona fuji valencia']],
  [['gt3-late', 'mount-panorama pedras-negras indianapolis mugello'], ['gt3-10', 'monza brno dijon chang']],
  [['c1', 'chongqing norisring shuto-c1 sachsenring kyalami enna-pergusa']],
  [['voltx-attack-mode', voltx.filter((_, i) => i % 2 === 0).join(' ')], ['voltx-car-swap', voltx.filter((_, i) => i % 2).join(' ')]],
  [['rallyx-europe', rallyx('europe')], ['rallyx-americas', rallyx('americas')], ['rallyx-asia-pacific', rallyx('asia-pacific')]],
];
const makes: Make[] = ['mazda', 'bmw', 'nissan', 'alfa-romeo', 'porsche', 'lexus'];

export type PlaylistRace = {
  /** The track's id: there is one race on each. */
  id: string; n: number; track: string; kind: Kind; cars: string; laps: number;
  /** At normal speed, roughly. */
  minutes: number; seed: number; make?: Make;
};

export const races: PlaylistRace[] = groups.flatMap(group => {
  const lists = group.map(([kind, tracks]) => tracks.split(' ').map(id => ({ kind, id })));
  const turns = Array.from({ length: Math.max(...lists.map(l => l.length)) }, (_, i) => lists.flatMap(l => l[i] ?? [])).flat();
  return turns.map((t, i) => ({ ...t, at: (i + 0.5) / turns.length }));
}).sort((a, b) => a.at - b.at).map(({ id, kind }, i) => {
  const ref = data.tracks.find(t => t.id === id), { name, kmh } = kinds[kind];
  if (!ref) throw Error('There is no track ' + id);
  const km = kind.startsWith('rallyx') ? ref.lapKm * 4 : kind.startsWith('voltx') ? 8 : ref.kind === 'oval' ? 12 : 9;
  const laps = Math.max(kind.startsWith('voltx') ? 3 : 2, Math.round(km / ref.lapKm));
  const make = kind === 'c1' ? makes[groups[5]![0]![1].split(' ').indexOf(id)] : undefined;
  return { id, n: i + 1, track: ref.name, kind, cars: name, laps, minutes: laps * ref.lapKm / (ref.kind === 'oval' ? kmh * 1.5 : kmh) * 60 + 0.3, seed: 1001 + i, ...(make ? { make } : {}) };
});

/** The race itself, always the same one, so that a note can be looked up again. Class 1 has an address in place of a ticket. */
export function raceOf(race: PlaylistRace) {
  if (race.make) return './?' + new URLSearchParams({ m6: 'race', track: race.id, model: race.make, format: 'works', laps: String(race.laps) });
  const kind: { series: string; cycle?: string; year?: number } = kinds[race.kind];
  const made = singleRace({ seed: race.seed, seriesId: kind.series, cycleId: kind.cycle ?? race.kind, trackId: race.id, ...(kind.year ? { year: kind.year } : {}) });
  const { setup } = made.ticket;
  if (!race.kind.startsWith('rallyx')) { setup.laps = race.laps; delete setup.minutes; }
  // No qualifying to sit through.
  if (race.kind.startsWith('voltx')) setup.rules.quick = true;
  return made;
}
