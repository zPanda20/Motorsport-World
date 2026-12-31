# Qualifying

The grid of a race in the alpha comes from a qualifying session (`src/universe/qualifying.ts`). The session is worked out, not driven: each car gets lap times from its car's pace, its quickest driver, the weather and seeded luck (a slip, or no time at all). The same race always gives the same session. A player makes no calls in it yet.

## Formats

| Id | What happens |
|---|---|
| `session` | One open session, three runs each, best lap counts. |
| `one-shot` | One lap each, alone on the track, championship leader first. The track gets a little quicker on road circuits. |
| `knockout` | Q1, Q2, Q3. From 15 cars: ten reach Q3, half of the others go out in Q1. 8 to 14 cars: two parts. Fewer: one session. |
| `groups-shootout` | Two groups by championship order, then the top five of each (fewer in small fields) in a shootout for the front rows. |
| `groups-duels` | Two groups, then the top four of each in duels: quarter-finals, semi-finals, final. |

A class qualifies on its own, and the quicker class starts ahead.

## Which series uses which (Claude's choices, the owner can overrule)

- GP1: `session` until 2002, `one-shot` 2003 to 2005, `knockout` from 2006.
- R500: `one-shot` on ovals; on road circuits `session` until 2004, then `groups-shootout`.
- Stock cars: `one-shot` on ovals, `session` on road circuits.
- GT3 and endurance: `session`.
- `qualifying` on a series in the world's data overrules this (`SeriesDef.qualifying`).
- VoltX, RallyX, Class 1 and series that only have results keep their own way of making a grid. No series uses the duels yet: try them on the **One race** page, under **Qualifying**.

## In the code

- `formatOf(def, year, track)` picks the format, `setGrid` puts the grid in `setup.grid` and the format in `setup.rules.qualifying`. `setupFor` in `src/universe/race.ts` does this for every race, so a saved career gets qualifying from its next race on. Results already stored don't change.
- `qualifyingOf(setup, data)` works the session out again for a page. The race weekend page and the One race page show it (`qualifying` in `src/view/career/pages/race.ts`).
- A runner gives its lap time with `lapMs` (open classes and endurance do). Without it the quick model's pace is used.
- Tests: `tests/qualifying.test.ts`.
