// What the tiers module keeps in the save, under world.modules.tiers, and its tuning numbers.
import type { Id, Movement, World } from '../types.ts';

export const TIERS = 'tiers';

export type DatedMove = Movement & { year: number };
export type TiersState = {
  // The player's answer to a promotion offer, by `${year}:${orgId}:${seriesId}:${classId}`.
  answers: Record<string, 'accept' | 'refuse'>;
  // Winters in a row an organisation has ended in the red.
  debt: Record<Id, number>;
  // A factory that went down and chose to spend its way back: until which season.
  comebacks: Record<Id, number>;
  // Seasons in a row a factory finished in the bottom third of a series, by `${orgId}:${seriesId}`.
  poor: Record<string, number>;
  // Every movement since the career began, for the end-of-season screen and the report.
  log: DatedMove[];
};

export const TUNING = {
  // A class's grid is kept between these shares of its car limit.
  fill: { world: 0.85, regional: 0.6, single: 0.8, junior: 0.7 },
  // A struggling series may shrink to this share, and no further. It never closes early.
  floor: 0.5,
  // How far down a regional table a promotion offer travels before the region sends nobody.
  offerDepth: 5,
  // Classes whose factory teams are locked into the world championship.
  lockedFactories: ['lmp1'] as Id[],
  // What one car costs to run for a season, in thousands, before effects.
  carCost: { world: 9000, regional: 3500, single: 7000, junior: 1500 },
  // Money a new independent team starts with, as seasons of running one car.
  newTeamSeasons: 1.6,
  // Chances, per winter.
  acceptPromotion: 0.88, factoryContentInRegion: 0.3, factoryPullsOutAfterRelegation: 0.3,
  factoryEnters: 0.12, factoryLeavesAfterPoorYears: 0.35, poorYears: 3,
  expand: 0.25, poach: 0.15,
  // The chance that a team out of money finds a backer instead of closing.
  backer: 0.55,
  // A title challenge: part of a car's cost per car, for a faster car the next season; at most this many teams per class.
  challenge: { cost: 0.3, pace: 1.004, specPace: 1.003, teams: 2 },
};

export function stateOf(world: World): TiersState {
  const s = (world.modules[TIERS] ??= {}) as Partial<TiersState>;
  s.answers ??= {}; s.debt ??= {}; s.comebacks ??= {}; s.poor ??= {}; s.log ??= [];
  return s as TiersState;
}
export const answerKey = (year: number, orgId: Id, seriesId: Id, classId: Id) => `${year}:${orgId}:${seriesId}:${classId}`;
