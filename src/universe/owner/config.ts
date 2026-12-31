// Every number the owner's game is tuned with. All shares are of SeriesDef.money.carCost,
// what running one car for a season costs, so a new series needs no numbers of its own.
import type { StaffRole } from '../types.ts';

export const TUNE = {
  entryFee: 0.05,              // per car, each time a team enters
  carPrice: 0.25,              // buying one car
  gridPlace: 0.2,              // per car, paid to the team whose grid places are taken over when the grid is full
  teamValuePerCar: 0.5,        // what an entry adds to a team's price
  foundingCapital: 1.8,        // a founded team's money, as car-seasons of its first series
  foundingDefault: 25000,
  foundedReputation: 20,
  maxYears: 5,
  // A driver's asking salary: share = top * ((value - floor) / (100 - floor)) ^ curve, never under `least`.
  driver: { top: 0.55, floor: 45, curve: 2.2, least: 0.008 },
  staff: { principal: 0.05, technical: 0.07, engineer: 0.025, scout: 0.012 } as Record<Exclude<StaffRole, 'driver'>, number>,
  staffFloor: 30, staffCurve: 2,
  buyoutSeasons: 1.5,          // default buyout = salary * this * seasons left
  payoff: 0.5,                 // share of the remaining salary paid on release
  askAgainWeeks: 4,
  // Offers: answer is yes when score + luck >= accept.
  accept: 0.5, luck: 0.1, keen: 0.62, reluctant: 0.38,
  scout: { blind: 12, best: 2 },   // half width of a rating range with no scout, and with a perfect one
  // What staff are worth. Skill 50 is neutral.
  engineerPace: 0.003, engineerReliability: 0.02, principalIncome: 0.04,
  technical: { none: 0.5, low: 0.6, high: 1.4 },   // factor on what an upgrade brings
  flop: { none: 0.3, best: 0.05, keeps: 0.2 },     // chance an upgrade disappoints, and what it still brings
  wearOff: 40, leadCost: 150,                                     // how fast later gains shrink inside one rules cycle
  debt: {
    limit: 0.75, least: 5000,  // a team may owe this share of its cars' season, and never less than `least`
    backer: 0.4,               // what a backer leaves in the bank, as a share of the same
    trust: 45,                 // the best reputation of a free team after losing one
  },
  sponsor: {
    cover: 0.7,                // sponsors cover this share of a team's running costs, times the factors below
    level: 1.25, reputation: 0.06,   // nearly the same share for small teams as for big ones: a well-run small team can live
    title: 0.6, minor: 0.2,    // split of that between the title sponsor and each of two others
    steadyBonus: 0.1, ambitiousPay: 0.7, ambitiousBonus: 0.6, winBonus: 0.2,
    moodUp: 8, moodDown: 6, offerWeeks: 6,
  },
};

type Upgrade = { id: string; name: string; area: 'engine' | 'aero' | 'chassis' | 'reliability' | 'preparation'; cost: number; stat: 'pace' | 'reliability'; low: number; high: number; weeks: number | 'next-season'; perSeason: number };
// What each of Luke's four upgrade modes lets a team do. `cost` is per car, as a share of carCost.
export const UPGRADES: Record<'spec' | 'part-spec' | 'winter' | 'season', Upgrade[]> = {
  spec: [
    { id: 'prep', name: 'Extra preparation', area: 'preparation', cost: 0.03, stat: 'reliability', low: 0.005, high: 0.015, weeks: 2, perSeason: 1 },
  ],
  'part-spec': [
    { id: 'prep', name: 'Extra preparation', area: 'preparation', cost: 0.03, stat: 'reliability', low: 0.005, high: 0.015, weeks: 2, perSeason: 1 },
    { id: 'dampers', name: 'Damper programme', area: 'chassis', cost: 0.06, stat: 'pace', low: 0.001, high: 0.003, weeks: 4, perSeason: 1 },
    { id: 'engine-lease', name: 'Engine lease upgrade', area: 'engine', cost: 0.07, stat: 'pace', low: 0.001, high: 0.003, weeks: 4, perSeason: 1 },
  ],
  winter: [
    { id: 'engine', name: 'Engine project', area: 'engine', cost: 0.12, stat: 'pace', low: 0.003, high: 0.008, weeks: 'next-season', perSeason: 1 },
    { id: 'aero', name: 'Aero project', area: 'aero', cost: 0.12, stat: 'pace', low: 0.003, high: 0.008, weeks: 'next-season', perSeason: 1 },
    { id: 'chassis', name: 'Chassis project', area: 'chassis', cost: 0.1, stat: 'pace', low: 0.002, high: 0.006, weeks: 'next-season', perSeason: 1 },
    { id: 'reliability', name: 'Reliability project', area: 'reliability', cost: 0.06, stat: 'reliability', low: 0.01, high: 0.03, weeks: 'next-season', perSeason: 1 },
  ],
  season: [
    { id: 'step', name: 'Aero step', area: 'aero', cost: 0.08, stat: 'pace', low: 0.002, high: 0.005, weeks: 6, perSeason: 4 },
    { id: 'engine', name: 'Engine project', area: 'engine', cost: 0.12, stat: 'pace', low: 0.003, high: 0.008, weeks: 'next-season', perSeason: 1 },
    { id: 'chassis', name: 'Chassis project', area: 'chassis', cost: 0.1, stat: 'pace', low: 0.002, high: 0.006, weeks: 'next-season', perSeason: 1 },
    { id: 'reliability', name: 'Reliability fixes', area: 'reliability', cost: 0.05, stat: 'reliability', low: 0.01, high: 0.025, weeks: 4, perSeason: 2 },
  ],
};
export const MODE_TEXT = {
  spec: 'Spec series: every car is the same. Only extra preparation can be bought.',
  'part-spec': 'Partly spec: a few parts are free, and they arrive within weeks.',
  winter: 'Development is frozen during the season. Projects started now arrive for next season.',
  season: 'Open development: small steps arrive during the season, big projects for next season.',
};
