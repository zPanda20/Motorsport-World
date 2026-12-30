# The career's screens

Open the page with `?career`. The old Class 1 career stays at the page without it.

- `src/view/career/app.ts` is the frame: the bar, addresses (`#standings/gp1`), saving, passing time and opening races.
- `src/view/career/pages/` has one file for each group of pages, listed in `pages/index.ts`. A page is a function that reads the world and returns HTML. It holds no rules: every button is a decision that the world checks, and shows the world's own reason when it can't be done.
- `src/view/career/career.css` is the whole look. The colours, lines and font are at the top. Change that file, not the pages, to restyle.
- `clock.worker.ts` lets time pass off the page, four weeks at a time, so that a skip can be stopped.
- Saves are in the browser (`src/storage/careers.ts`), with export and import on the first page and under Settings.

## Races

A race weekend offers **Make the calls**, **Watch** or **Let your staff run it**. The first two open the screen named by the series (`SeriesDef.screen`) out of `src/view/raceScreens.ts`. A lane that adds a line there needs nothing else here. A race without a screen, or on a track without a source, can only go straight to the result. If the player leaves early, the world finishes the race with the calls made so far.

The race screen sits outside the career's own element, so the career's styles don't reach it.

## Checks

`tests/career-pages.test.ts` draws every page on a new world and after a season, follows their links, and answers a promotion offer.
