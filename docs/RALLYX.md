# RallyX in Motorsport World

RallyX is in the world as it is: its own race code, event format, tracks, cars, liveries, broadcast and sound, built unchanged from one pinned commit. Motorsport World runs the calendar, the opening year, contracts and money. Lane files: `src/series/rallyx/`, `scripts/rallyx.ts`, `scripts/rallyxCheck.ts`, `tests/rallyx.test.ts`.

## How it comes in

- `content/sources.json` pins `rallyx` to a RallyX commit (now `2149c33`, the first with Skeleton Coast, Mont Saint-Michel, Pikes Peak and Tail of the Dragon). `npm run rallyx` (also part of `npm run content`) downloads that commit, installs it and builds two things, both untracked:
  - `content/generated/rallyx/headless.js`: RallyX's race code, event format and data as one module. Only `src/series/rallyx/upstream.ts` imports it, and gives it types.
  - `public/rallyx/`: RallyX's own pages, 176 MB with cars, liveries, tracks and sound. Only `race.html`, its broadcast, is used.
- Nothing in RallyX is edited, and `RallyX-manager` itself is not touched. To move to a newer RallyX, change the commit and run `npm run rallyx && npm run rallyx:check && npm test`. The checksums below change when its racing changes.
- New tracks there also need a line here: a row in `src/universe/data/tracks.ts` under their region, then `npx tsx scripts/outlines.ts` for their maps. `tests/rallyx.test.ts` fails while one is missing. That puts a track in **One race** and in the draw for the seasons.
- RallyX races on its own sim (with Rapier), not on the shared engine, so Motorsport World's two engine versions don't matter to it.

## One event is one race for the world

The world hands over one `RaceSetup` per round. `event.ts` turns it into a RallyX event and back:

- **Who starts:** 75 of a region's 96 cars (`rules.entry`). The first 30 of `rules.standing` get in (`rules.automatic`), the rest are drawn from the setup's seed, and the player's team keeps at least two cars (`rules.playerMinimum`). Whoever stays at home is a `dnq` row.
- **The races:** RallyX's own format: four heat rounds, quarter-finals, semi-finals, Last Chance Qualifier and a final, 28 races for 75 cars. Each race's seed follows from the setup's seed and the race's name.
- **The result:** RallyX's event classification, one row per car in that order. Everyone who started is `finished` and scores by place, as RallyX's championship counts. `pole` is the best driver over the heats, as RallyX has no qualifying. `timeMs` is the final's time for finalists.
- **Drivers:** an entry id is the driver's id inside RallyX, so nothing is told apart by a three-letter code. The world's five ratings go in as they are. Gravel, tarmac and jump skill are offsets from pace: RallyX's own for its own drivers (`world.modules.rallyx.surfaces`, added to `rules.surfaces` by the module's `setup` hook), and a fixed draw by person id for everyone else.
- **Cars:** a percent of car pace from the world's effects is two points of pace rating (my guess, not measured). A team's reliability sets RallyX's `engineRisk`.
- **Weather:** `changing` is raced as damp, because RallyX's weather is the same for a whole race.

## Skipped and watched

- **Runner** `rallyx` (`runner.ts`): a whole event without a picture takes 10 to 15 seconds on the cloud machine, so by default it only races events with one of the player's cars in them. Other events fall back to the world's quick model. `rules.background: 'full'` races all of them.
- **Screen** `rallyx` (`screen.ts`): the event's stages, the next grid and the event points. Each race can be watched or skipped, with shortcuts to the player's next race, to the final and to the end. A watched race plays in RallyX's own broadcast in a frame, through RallyX's own hand-off (`src/contracts/raceSpec.ts` there): the race goes into `sessionStorage`, the broadcast plays it and leaves the outcome. Skipped races run in RallyX's race code on the page.
- **Calls:** RallyX has pre-race calls only (Decided there). In `calls` mode the player sets joker, aggression, start, tyres and setup for each of their cars before each race. A call is a `RaceOrder` at tick 0: `{ kind: 'calls', value: { race: 'heat1-r2', calls } }`. What the player leaves alone is RallyX's own AI call, the same one a skipped race uses.
- A watched event and the same event without a picture give the same checksum for the same setup and calls. Checked in the browser on 30 December 2026.

## Season

Three regional series (`rallyx-europe`, `rallyx-americas`, `rallyx-asia-pacific`; RallyX calls the third `africa-asia-pacific`), then `rallyx-world`: the best 24 drivers of each region, three rounds, from zero points. The number of rounds is the world's setting (6 per region today). Regions have 9 or 10 tracks, and every season draws its rounds from all of them, so a track is in most seasons but not in all. A career that is under way keeps its season's calendar; new tracks join the draw from the next season. The world makes the World Championship's field (`SeriesDef.qualifies`); this lane only runs its events, where everyone starts.

`seed.ts` is RallyX's field for the world: 72 teams (name, region, colours, car) and 288 + 44 drivers. Sauber Racing is Alfa Corse and Ralliart is Mitsubishi Motorsports in the world (`WORLD_NAME`). The world's `Org.externalIds.rallyx` is RallyX's team id, which finds the car and the livery.

When a regional series opens, `seriesOpens` in `module.ts` draws that region's 24 teams, their 96 cars and drivers and its free agents into the world (`rallyx-world` gets no field of its own). A team the world already has under the same name becomes the same team. A driver is born so that their RallyX age is their age that year, keeps RallyX's pace and race number, and gets the world's own other ratings. Gravel, tarmac and jump skill stay in `world.modules.rallyx.surfaces` and go into every RallyX race through the `setup` hook. From the second season on, seats change through the world's shared market.

## Reference checksums

`npm run rallyx:check`, seed 1001, round 1, dry, RallyX's own field, empty standing:

| Region | Track | Checksum | Winner |
|---|---|---|---|
| europe | track-01 | `3091bf7834b0a553` | Angus Munro |
| americas | track-07 | `638e6c24ca1e589b` | Caio Bastos |
| asia-pacific | first of its region | `38fe6304066c5d69` | Hiroshi Shinomiya |

`npm run rallyx:check -- --season` runs three regions and the World Championship to their champions.

## Try it

`npm run dev`, then `/src/series/rallyx/demo.html?region=europe&team=audi-sport&mode=calls` (or `mode=watch`, `weather=wet`, `seed=`, `skip`). At the end it compares the result with the same event without a picture.

## Not done, and things to know

- Tried in real careers (seeds 7, 8, 9 from 2010): RallyX opens in 2014, 2012 and 2014, the field joins the winter before (72 teams, 288 cars, nine of the teams also race elsewhere in the world), and every season ends with three regional champions and a world champion. As the owner of Audi Sport, round 1 ran through this lane's runner in 16 s: 96 entered, 75 started, 60 points to the winner. Not tried: opening the event from the career's own screens in the browser.
- The world's list of RallyX car models (12, in `src/universe/data/static.ts`) is not RallyX's (26 in `data/cars.json`). Until it is, a team whose car is missing there is shown with a car of the same make, or any rallycross car. In a race RallyX uses its own car for each of its teams either way.
- A whole season of all three regions and the World Championship in full takes 5.3 minutes without a picture (21 events), so only events with the player's car run in full by default (`rules.background`); the others need the world's quick model.

- A team RallyX never had (a new team in the world) has no livery or badge in RallyX's broadcast. It races in its own colours, car and name: event.ts sends them with the driver (`ownTeam`), and scripts/rallyx.ts changes one line of RallyX's `teamOf` in the copy it builds, so that the broadcast uses them. RallyX itself is untouched.
- One-off liveries and manufacturer changes of a team are not passed on yet (`liveries` and `cars` of RallyX's spec).
- Incidents are not reported to the world (`incidents` is empty), so no RallyX injuries.
- Skipped races run on the page's main thread, about half a second each. A worker would keep the page smooth.
- RallyX's music player is not started; a race has its own sound.
- The offline build has to carry `public/rallyx/` (176 MB).
