import type { RegionId, RulesCycleDef, SeriesDef } from '../types.ts';
import { tracksOf } from './tracks.ts';

// Families share draws: every series of a family opens and changes rules in the same year.
// Windows are where the change may fall; the year is drawn per save and announced `notice` seasons ahead.
const regions: [RegionId, string][] = [['europe', 'Europe'], ['americas', 'Americas'], ['asia-pacific', 'Asia-Pacific']];
const roads = (region?: RegionId) => tracksOf(['road', 'street'], region, 'c1');
const ovals = tracksOf('oval');

type Cls = RulesCycleDef['classes'][number];
const cycle = (id: string, eraId: string, name: string, window: [number, number], rounds: number, pointsId: string, race: RulesCycleDef['race'], classes: Cls[], notice = 2): RulesCycleDef =>
  ({ id, eraId, name, window: { from: window[0], to: window[1] }, notice, classes, rounds, pointsId, race });
const one = (classId: string, cars: number, carsPerTeam = 2, more: Partial<Cls> = {}): Cls => ({ classId, cars, carsPerTeam, ...more });

const base = { factoryTeams: true, ownable: true, resultsOnly: false, numberOwner: 'team', screen: 'viewer' } as const;

const endurance = (id: string, name: string, short: string, kind: 'world' | 'regional', region: RegionId | undefined, weeks: [number, number]): SeriesDef => {
  const world = kind === 'world';
  return {
    ...base, id, name, short, family: 'endurance', kind, region, discipline: 'prototype', opens: { from: 2000, to: 2000 },
    cycles: [
      cycle('endurance-00', 'early-00s', 'LMP900 and GT1', [2000, 2000], 8, 'top-10-pole', { minutes: 20 },
        world ? [one('lmp900', 20, 1, { factoryCarsPerTeam: 2 }), one('gt1', 20, 1, { factoryCarsPerTeam: 2 })] : [one('lmp900', 6, 1), one('gt1', 18, 2)]),
      // No independent LMP1 is built yet: the worlds have factory LMP1s and more GTE cars, the regions are all GTE.
      cycle('endurance-10', 'early-10s', 'LMP1 and GTE', [2008, 2011], 8, 'top-10-pole', { minutes: 20 },
        world ? [one('lmp1', 14, 2, { factoryCarsPerTeam: 2, factoryLocked: true }), one('gte', 26, 1, { factoryCarsPerTeam: 2 })] : [one('gte', 24, 2)]),
    ],
    ...(world ? {
      feeders: regions.map(r => 'endurance-' + r[0]), relegated: 3, promotionOff: ['lmp1'],
      jewels: [{ round: 3, trackId: 'le-mans', name: '24 Hours of Le Mans', week: 24, crown: 'le-mans' as const, race: { minutes: 60 }, cars: 53 }],
    } : {}),
    runner: 'endurance', pool: roads(region), weeks: { first: weeks[0], last: weeks[1] },
    development: 'winter', money: world ? { carCost: 12000, prizeFund: 240000 } : { carCost: 4000, prizeFund: 48000 },
  };
};

const gt3 = (id: string, name: string, short: string, kind: 'world' | 'regional', region: RegionId | undefined, weeks: [number, number]): SeriesDef => ({
  ...base, id, name, short, family: 'gt3', kind, region, discipline: 'gt', opens: { from: 2010, to: 2013 },
  // GT3 is one long cycle: a first car and three evos. Its races are results only until GT3 racing lands.
  cycles: [cycle('gt3-10', 'early-10s', 'GT3', [2010, 2013], 8, 'top-10-pole', { minutes: 20 }, [one('gt3', kind === 'world' ? 36 : 30, 2)])],
  factoryTeams: false, resultsOnly: true,
  ...(kind === 'world' ? { feeders: regions.map(r => 'gt3-' + r[0]), relegated: 3 } : {}),
  runner: 'gt3', pool: roads(region), weeks: { first: weeks[0], last: weeks[1] },
  development: 'part-spec', money: kind === 'world' ? { carCost: 5000, prizeFund: 90000 } : { carCost: 2500, prizeFund: 37000 },
});

const junior = (id: string, name: string, short: string, discipline: string, classId: string, cars: number, rounds: number, opens: [number, number],
  feedsDriversTo: string[], pool: string[], weeks: [number, number], pointsId = 'top-10'): SeriesDef => ({
  ...base, id, name, short, family: id, kind: 'junior', discipline, opens: { from: opens[0], to: opens[1] },
  cycles: [cycle(id + '-1', 'early-00s', name, opens, rounds, pointsId, { minutes: 12 }, [one(classId, cars, 2)])],
  ownable: false, resultsOnly: true, feedsDriversTo, runner: 'quick', pool, weeks: { first: weeks[0], last: weeks[1] },
  development: 'spec', money: { carCost: 1500, prizeFund: cars * 600 },
});

const rallyxRegion = ([region, label]: [RegionId, string], i: number): SeriesDef => ({
  ...base, id: 'rallyx-' + region, name: 'RallyX ' + label, short: 'RX ' + label.slice(0, 3).toUpperCase(), family: 'rallyx', kind: 'regional', region,
  discipline: 'rallycross', opens: { from: 2012, to: 2014 },
  cycles: [cycle('rallyx-1', 'early-10s', 'RallyX', [2012, 2014], 6, 'rallyx', {}, [one('rallyx', 96, 4)])],
  numberOwner: 'driver', screen: 'rallyx', runner: 'rallyx', pool: tracksOf('rallycross', region), weeks: { first: 12 + i, last: 34 + i },
  development: 'spec', money: { carCost: 2000, prizeFund: 96000 },
});

export const series: SeriesDef[] = [
  {
    ...base, id: 'gp1', name: 'GP1', short: 'GP1', family: 'gp1', kind: 'single', discipline: 'formula', opens: { from: 2000, to: 2000 },
    cycles: [
      cycle('gp1-00', 'early-00s', 'GP1, early 2000s cars', [2000, 2000], 18, 'top-10', { minutes: 15 }, [one('gp1-00', 24)]),
      cycle('gp1-05', 'late-00s', 'GP1, late 2000s cars', [2005, 2007], 18, 'top-10', { minutes: 15 }, [one('gp1-05', 24)]),
      cycle('gp1-10', 'early-10s', 'GP1, early 2010s cars', [2009, 2012], 18, 'top-10', { minutes: 15 }, [one('gp1-10', 24)]),
    ],
    numberOwner: 'driver', runner: 'gp1',
    jewels: [{ round: 6, trackId: 'monaco', name: 'Monaco Grand Prix', week: 21, crown: 'monaco', race: { minutes: 20 } }],
    pool: roads().filter(t => !['le-mans', 'norisring', 'cleveland', 'enna-pergusa', 'dijon', 'daytona', 'mosport', 'laguna-seca'].includes(t)),
    weeks: { first: 10, last: 44 }, development: 'season', money: { carCost: 20000, prizeFund: 240000 },
  },
  {
    ...base, id: 'r500', name: 'R500', short: 'R500', family: 'r500', kind: 'single', discipline: 'indy', opens: { from: 2000, to: 2000 },
    cycles: [
      cycle('r500-00', 'early-00s', 'R500, early 2000s cars', [2000, 2000], 16, 'r500', { minutes: 15 }, [one('r500-00', 26)]),
      cycle('r500-05', 'late-00s', 'R500, late 2000s cars', [2004, 2007], 16, 'r500', { minutes: 15 }, [one('r500-05', 26)]),
      cycle('r500-10', 'early-10s', 'R500, early 2010s cars', [2010, 2013], 16, 'r500', { minutes: 15 }, [one('r500-10', 26)]),
    ],
    runner: 'r500',
    jewels: [{ round: 5, trackId: 'indianapolis-oval', name: 'Indianapolis 500', week: 21, crown: 'indy-500', race: { minutes: 45 }, cars: 33 }],
    pool: [...roads('americas'), 'surfers-paradise', ...ovals.filter(t => !['bristol-oval', 'talladega-oval', 'daytona-oval', 'indianapolis-oval'].includes(t))],
    weeks: { first: 9, last: 40 }, development: 'part-spec', money: { carCost: 8000, prizeFund: 104000 },
  },
  {
    ...base, id: 'stock', name: 'Stock Car Cup', short: 'STK', family: 'stock', kind: 'single', discipline: 'stock', opens: { from: 2000, to: 2000 },
    // The next generation of car isn't built, so this cycle runs through the whole alpha.
    cycles: [cycle('stock-gen4', 'early-00s', 'Gen 4', [2000, 2000], 22, 'stock', { minutes: 15 }, [one('stock-gen4', 40)])],
    factoryTeams: false, runner: 'stock', screen: 'stock',
    jewels: [{ round: 1, trackId: 'daytona-oval', name: 'Daytona 500', week: 7, race: { minutes: 30 } }, { round: 10, trackId: 'charlotte-oval', name: 'Charlotte 600', week: 22, race: { minutes: 30 } }],
    pool: [...ovals, 'watkins-glen-short'], weeks: { first: 7, last: 46 }, development: 'part-spec', money: { carCost: 10000, prizeFund: 200000 },
  },
  endurance('endurance-world', 'World Endurance Championship', 'WEC', 'world', undefined, [11, 45]),
  ...regions.map(([r, label], i) => endurance('endurance-' + r, label + ' Endurance Series', 'E-' + label.slice(0, 3).toUpperCase(), 'regional', r, [9 + 2 * i, 39 + 2 * i])),
  junior('stock-2', 'Stock Car second tier', 'STK2', 'stock', 'stock-2', 34, 18, [2000, 2000], ['stock'], [...ovals, 'watkins-glen-short'], [8, 45], 'stock'),
  junior('trucks', 'Truck Series', 'TRK', 'stock', 'truck', 30, 14, [2000, 2000], ['stock-2', 'stock'], ovals, [9, 44], 'stock'),
  junior('gp2', 'GP2', 'GP2', 'formula', 'gp2', 26, 10, [2005, 2007], ['gp1', 'r500'], roads('europe'), [12, 43]),
  junior('gt4', 'GT4', 'GT4', 'gt', 'gt4', 24, 8, [2005, 2007], ['gt3-world', 'endurance-world'], roads(), [14, 42]),
  gt3('gt3-world', 'GT3 World Championship', 'GT3', 'world', undefined, [12, 44]),
  ...regions.map(([r, label], i) => gt3('gt3-' + r, 'GT3 ' + label, 'G3-' + label.slice(0, 3).toUpperCase(), 'regional', r, [10 + 2 * i, 40 + 2 * i])),
  {
    ...base, id: 'voltx', name: 'VoltX', short: 'VX', family: 'voltx', kind: 'single', discipline: 'electric', opens: { from: 2012, to: 2014 },
    cycles: [cycle('voltx-1', 'early-10s', 'VoltX', [2012, 2014], 12, 'voltx', { laps: 20 }, [one('voltx', 24)])],
    numberOwner: 'driver', screen: 'voltx', runner: 'voltx', doubleHeaders: true,
    pool: tracksOf('street', undefined, 'voltx'), weeks: { first: 4, last: 30 }, development: 'spec', money: { carCost: 6000, prizeFund: 72000 },
  },
  ...regions.map(rallyxRegion),
  {
    ...base, id: 'rallyx-world', name: 'RallyX World Championship', short: 'RX World', family: 'rallyx', kind: 'world', discipline: 'rallycross', opens: { from: 2012, to: 2014 },
    cycles: [cycle('rallyx-1', 'early-10s', 'RallyX', [2012, 2014], 3, 'rallyx', {}, [one('rallyx', 72, 4)])],
    numberOwner: 'driver', screen: 'rallyx', runner: 'rallyx', qualifies: { from: regions.map(r => 'rallyx-' + r[0]), drivers: 24 },
    pool: tracksOf('rallycross'), weeks: { first: 39, last: 45 }, development: 'spec', money: { carCost: 0, prizeFund: 60000 },
  },
];
