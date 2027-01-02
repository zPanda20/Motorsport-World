# The career's screens

Open the page with `?career`. The old Class 1 career stays at the page without it.

- `src/view/career/app.ts` is the frame: the bar, addresses (`#standings/gp1`), saving, passing time and opening races.
- `src/view/career/pages/` has one file for each group of pages, listed in `pages/index.ts`. A page is a function that reads the world and returns HTML. It holds no rules: every button is a decision that the world checks, and shows the world's own reason when it can't be done.
- `src/view/career/career.css` is the whole look. The colours, lines and font are at the top. Change that file, not the pages, to restyle.
- `src/view/career/stage.ts` is the poster at the top of every page (`PageView.stage`) and the small posters. A page can name the title, colours, car, track map and logo; without them the player's own team stands there.
- `clock.worker.ts` lets time pass off the page, four weeks at a time, so that a skip can be stopped.
- Saves are in the browser (`src/storage/careers.ts`), with export and import on the first page and under Settings.

## The look

Luke chose it on 30 December 2026: a race poster in the team's colours on every page, white tiles below, and the feel of a modern video game.

- Pink is only for what the player can do next or has picked. The team's colours come from the world.
- Letters are Anton (titles, numbers) and Hanken Grotesk (everything else).
- Keys: Space is the next event, 1 to 9 open the pages of the bar, Backspace goes back.
- Animations play only when the page changes, and not for players who ask their computer for less motion.

## The portraits

`src/view/career/portraits/` draws everybody: drivers, staff and team bosses. Luke chose the look on 31 December 2026 (soft shading, big heads, ink outlines).

- `draw.ts` draws a person as an SVG out of data only, in one or two milliseconds. `faces.ts` turns a person of the world into that data.
- **Nothing is saved.** The face follows from the person's id, country and gender, so it is the same for a whole career and in careers from before the portraits. Don't change the order in which `draw.ts` takes its random numbers, or everybody gets another face.
- **Age** changes with the calendar: softer faces before 29, then lines, grey hair, thinner hair, a beard once they are old enough, and for some another haircut.
- **Women's faces** come in five kinds, chosen by Luke from a sheet: mostly softer (`soft`), with lashes and high brows (`lash`), or with light makeup as well (`makeup: 1`), a few with full makeup (`2`), and a few plain ones as at first. The kind is drawn with random numbers of its own, by the person's id. Many wear eyeliner, about half of it winged (`liner: 1` and `2`). Nobody under 18 wears makeup or eyeliner. All eight hairstyles Luke liked are in `styles`.
- **The suit** has the team's colours, letters and logo. Its cut is in `cuts` for the teams Luke saw, every other team gets one by its id. Staff wear a jacket, race engineers a headset. Without a team it is grey.
- **People with a look of their own** are in `known`, by their id in `src/universe/data/stories.ts`. The first is Papa Fox.
- `figure()` is the large one on a person's page (one on a page, because its outline filter has an id). `faceOf()` is the small one beside names. The page only names it, and `showFaces` draws it when it comes into sight.
- What each country's people look like is a rough mix, Claude's choice.

## The pictures

`src/view/career/art.ts` finds them. Nothing here is drawn live, so a page opens at once.

- **Cars** (`public/career/cars/`) are drawn from the models and liveries in `livery-garage`, from the front and the side. A team without a painting in a class gets the class's blank car in its own colours. A class without a car model (trucks, GT4, RallyX) shows no car.
- **Logos** (`public/career/logos/`) and **badges** are the garage's, for light and dark ground. Those of Sugar Rush Racing, Insurgent Motorsport and Phantom Talon are Luke's own drawings; the masters and the scripts are in the project's files under `references/team-logos/`.
- **Trophies** (`public/career/trophies/`) are drawn from the garage's `assets/trophies/` with `trophy.html`, `trophy.cjs` and `trophy.py`. On the Triple Crown page they stay dark until the player has won them, and a crown race shows its trophy beside the winner.
- **The Triple Crown's emblem** is drawn after Luke's sketch. The big one (`public/career/triple-crown.svg`) stands on the Triple Crown page once the player, or a team of theirs, has won all three races. The small one (`triple-crown-mini.svg`) stands beside the name of every person, team and make that has: `personLink` and `teamLink` add it by themselves, and `crownMark` does it anywhere else. Its lap is Monaco's, so keep that recognizable in any new version.
- **Track maps** (`outlines.json`) are the centre lines of the tracks.
- `art.json` lists what there is. After a new livery or car in the garage, draw the pictures again: the scripts are `pack.ts` and `logos.ts` (run in a copy of the garage), kept in the project's files under `career-look/source/`. A new track: `npx tsx scripts/outlines.ts`.

## Races

A race weekend offers **Make the calls**, **Watch** or **Let your staff run it**. The first two open the screen named by the series (`SeriesDef.screen`) out of `src/view/raceScreens.ts`. A lane that adds a line there needs nothing else here. `canShow` there says which races a screen can open; the others, such as wet races in the game's own viewer, go straight to the result. Screens in `watchOnly` take no calls yet, so the page leaves out **Make the calls**. If the player leaves early, the world finishes the race with the calls made so far.

The race screen sits outside the career's own element, so the career's styles don't reach it.

## The playlist

`#playlist` (linked from the first page) plays one short race on every track, every class in turn, for Luke's watch-through of 6 January 2027. It lives in `src/view/playlist/`:

- `races.ts` is the list: which cars race where, in what order, how many laps. Every race has a fixed seed, so a note can be looked up again. **A new circuit or oval needs a line in `groups`** (`tests/playlist.test.ts` says so). VoltX's and RallyX's tracks come by themselves. Class 1 uses its trial, as it is no series of the world yet.
- `player.ts` opens the same race screens as the career and presses their own buttons (start, pause, speed). It reads the page in the frame: `#play` or `#pause`, `[data-speed]`, `#tv`, `#results`, `.results`. Rename one of those and `npm run capture:playlist` fails.
- `notes.ts` keeps the voice (one recording for each race), the words Chrome writes down, and the drawings in IndexedDB, and packs them into two zips.

## Checks

`tests/career-pages.test.ts` draws every page on a new world and after a season, follows their links, and answers a promotion offer.

## The alpha's page

`.github/workflows/alpha-pages.yml` runs on every push to `alpha` (documents alone don't count). It publishes two builds as one site: the current game from `dev/quick-repasses` at its usual address, unchanged, and the alpha at [/alpha/](https://zpanda20.github.io/Motorsport-World/alpha/), which opens the career without `?career`. The type check, the tests of the world, career, owner and tiers, and the offline check must pass, or nothing is published. The racing tests don't hold the page up: their own job turns red. The long racing checks (`npm run tight`, `npm run traffic` and so on) don't run here. The `github-pages` environment has to allow the branch `alpha`.

A push to `dev/quick-repasses` publishes the current game alone and so takes the alpha's page away. Run the last Alpha page workflow again after that.

`npm run build:alpha` makes the same build (`.env.alpha`). Only there, the first page and Settings offer **Play without internet** (`src/offline/`): the page saves every file listed in `offline.json`, checked by its hash, and from then on `sw.js` runs the game from that copy, also when there is internet. A newer alpha is offered as an update that fetches only changed files. Careers are not part of the copy and stay. New files in the build need nothing: `scripts/offline.ts` lists whatever is in `dist/`. A page may not load anything from another address, or it is missing offline.

The first page and Settings show which version this is (`<alpha-version>`). When a newer one is out, a pink bar at the foot of every page says so (`<new-version>` in `src/offline/save.ts`): one button updates the saved copy, or reloads the page where there is none. The page looks when it opens, when the player comes back to its tab, and every ten minutes, because a tab on a tablet can stay open for days. The bar hides during a race. The build checks that the site it uploads holds this alpha, and the deploy job opens an address that only this build has (`build-<version>.txt`). Until 31 December 2026 the cache of the current game held the first alpha, so every later one landed in `alpha/dist/` and nobody saw it.

`npm run capture:offline` tests all that in Chrome with the server stopped, one race of each race screen included.

## Picking races and one race outside a career

- The calendar shows every event as a square with its track: grey-blue, gold for the Triple Crown, the team's colour where the player races. A pale square gives a result only.
- A spectator picks what to watch there: one race, a whole series, every race, only the Triple Crown, or none. The choice is the decision `player/watch`; single picks are in `Player.picks`, and `toWatch` in `src/universe/core.ts` puts them together with the series followed and the Triple Crown stop. Time stops only for picked races.
- `#single` is one race outside a career: series, cars, track, weather and distance. `singleRace` in `src/universe/single.ts` makes a small world for it, which is never saved. It works without a career and from inside one. Weather is offered only where the race screen can show it, distance only where the screen can change it.
- The track maps are in `src/view/career/outlines.json`. After adding a track, run `npx tsx scripts/outlines.ts`: it draws only those that are missing.

## Debt

Luke's choice (31 December 2026): a debt limit, then a rescue. The rule is in `src/universe/owner/debt.ts`, its numbers in `TUNE.debt`.

- A team may owe three quarters of what its cars cost in a season, and always $5m. Past that it can't hire, buy or upgrade. Signing sponsors, renewing, releasing people, handing cars back and leaving a series still work.
- When a season ends past the limit, the player is warned. When the next one ends past it too, a backer pays the debts and the team is no longer the player's. With no team left, the player picks a free one with a reputation of 45 or less, or founds one.
- Sponsors pay small teams nearly the same share of their costs as big ones (`TUNE.sponsor.level`), or a well-run new team went broke within a few seasons.
