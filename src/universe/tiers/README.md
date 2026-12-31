# Tiers and rival teams

Module `tiers` (`world.modules.tiers`). Promotion and relegation, and what the other teams do each winter.

## What happens when

- **Week 48, `seasonEnd`:** reputations follow the final tables. If a team of the player is first in line for a place in a world championship, an inbox item `tiers/promotion-offer` is posted (`refs.orgId`, `refs.seriesId` = the world series, `values.classId`, `values.from`, `values.year`). The module reports a `promotion` stop while one is open.
- **Week 50, `winter`,** in this order:
  1. Tiers, per class of each world series with feeders. Each region offers its place to its champion, then down the table (five teams deep). A refusal costs nothing. The bottom teams of the worlds (`SeriesDef.relegated`) go to the series of their home region. The worlds never shrink through this: when fewer come up, fewer go down. Factory teams of a `factoryLocked` class stay.
  2. Failures. An independent team two winters in the red, or far in it, folds. One that is short of money gives up its dearest programme. A factory never folds: it closes a programme.
  3. Factories. After relegation one pulls out, spends big for two seasons (money and a pace effect on its cars) or stays. Three seasons in the bottom third can end a programme. A make with a car and no team may start one where a series allows factory teams.
  4. Expansion. Independent teams with money and a name add a car or enter another series they know.
  5. Balance. Every class is brought back between its smallest grid and its car limit: the last teams of a full grid lose a car, new teams fill a thin one. The player's cars are never removed.
  6. Health of each series (`SeriesState.health`): how full it is, how many makes race, whether the same team always wins, and the odd good or bad year. A struggling series may run smaller grids, never under half its limit, and never closes here.
  7. Drivers. The other teams fill their empty seats: better teams choose first, a driver can say no to a team beneath them, a team prefers the drivers it had, and now and then a strong team buys a driver out of a weaker one.

## For screens and the owner lane

- Decision `{ type: 'tiers/answer-promotion', orgId, seriesId, classId, accept }`. No answer by week 50 means the team goes up.
- Movements are in `summary.movements` and, for every season, in `world.modules.tiers.log` (`Movement` plus `year`). `entered`, `left` and `folded` use an empty string for the missing side.
- News types: `tiers/promoted`, `tiers/relegated`, `tiers/refused`, `tiers/left`, `tiers/folded`, `tiers/comeback`, `tiers/factory-enters`, `tiers/entered`, `tiers/new-team`, `tiers/series-struggles`, `tiers/bought-out`.
- `tiers/rescued`: a team out of money found a backer and carries on (refs orgId).
- `tiers/challenge`: a team spends to catch one that won twice running, a named rival (`../stories.ts`) already after one title (refs orgId, otherOrgId, seriesId; values classId, cost).
- `gridRange(world, data, def, classId)` gives a class's smallest and largest grid for next season.

## Measuring

`npm run tiers -- --seeds 5 --seasons 10` writes `docs/evidence/tiers.md`. It runs on a stand-in for the core (`harness.ts`: a sample endurance family, GP1 and stock cars, seasons as tables only), so the numbers say that the module holds together, not how the real world is balanced. Tuning numbers are in `state.ts`.
