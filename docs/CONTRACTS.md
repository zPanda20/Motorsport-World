# Alpha world contracts

The alpha's world lives in `src/universe/`, beside the C1 career in `src/world/`, which keeps working and is not touched. Branch `alpha`; `main` stays as it is until Luke approves. Luke's messages replace "one milestone at a time" in AGENTS.md for the alpha.

Types: `src/universe/types.ts`. The door: `src/universe/api.ts`. Read both; they are short and commented. Everything in the world is plain JSON with stable ids.

## Who owns what

| Lane | Files | Touches shared files |
|---|---|---|
| Foundation | `src/universe/*.ts`, `src/universe/data/`, `src/storage/careers.ts`, `scripts/world.ts`, dependency pins | owns them |
| Tiers and rival teams | `src/universe/tiers/` | one line in `modules.ts` |
| Owner management | `src/universe/owner/` | one line in `modules.ts` |
| Dashboard and screens | `src/view/career/` | `src/view/entry.ts`, `src/view/raceScreens.ts` |
| GP1, R500, stock, GT3, LMP1/GTE racing | `src/race/`, `src/rules/`, their scripts | one line in `runners.ts`, one in `src/view/raceScreens.ts` |
| VoltX, RallyX | `src/series/voltx/`, `src/series/rallyx/` | the same two lines |

Need a new field, hook or series setting? Message the foundation thread. Don't edit `types.ts`: two lanes changing it at once is the one thing that breaks everyone. A module's own state goes in `world.modules[<module id>]`, typed in the module.

## The world

- `World` is the whole save: people, organisations, contracts, partners and deals, entries, series states, this season's calendar, standings and races, history, news, the player. It is a snapshot, not a replay of decisions, so teams can come, go and be bought.
- **People** (`world.people`) are one list for every series: drivers and staff, with `roles`. A driver has one `talent`, `experience` per discipline, and `ratings` recomputed each season. `externalIds` links a person to a game's own id (`{ voltx: '…' }`). Never tell people apart by their three-letter code.
- **Organisations** (`world.orgs`) are one list too. A team in three series is one `Org` with three sets of entries. `externalIds` holds a game's team id (`{ voltx: 'aurelle' }`).
- **Entry** = one car of a team in a series. Its id is permanent. Who drives it is a `Contract` with `entryId`.
- **Partners and deals:** makes, engine makers, tyre and oil suppliers, sponsors and rule makers are all `Partner`. What they do for someone is a `Deal` with `effects`. Only makes, simple sponsors and manufacturer support are built now.
- **Effects:** every influence on a car, on money or on a person is an `Effect` in `world.effects` or in a deal. Read them with `effectsOn(world, target, stat)`; never keep a private bonus.
- **Randomness:** only `ctx.rng('what', 'for', year)`. A stream is named by its keys and the save's seed, so lanes can't disturb each other's numbers. Never `Math.random`.
- **Series, eras, classes, cycles, tracks, makes, points** are data in `src/universe/data/`. A series changes rules cycle in a year drawn per save inside the cycle's `window`, and says so `notice` seasons ahead. RallyX and VoltX exist from the start and open in a drawn year from 2012 to 2014.
- `SeriesDef.factoryTeams` false (stock cars, GT3): every entry is `independent` with `support` 0 to 3 from its make. `ownable` false and `resultsOnly` true: the junior series.

## Calendar

`world.calendar` is the current season: one `CalendarEvent` per round of every open series, with `week` 1 to 52. Two events in the same week clash, and that is allowed. `calendarView` adds the track, the series, `mine` and `clashes`. Event ids are `<year>-<series>-r<round>`.

## A race, in and out

1. The world makes a `RaceSetup`: who races (entries with drivers, ratings as raced, car pace and reliability from effects, team name and colours and the game's own team id), track, distance, weather, seed, series rules.
2. Something turns it into a `RaceResult`: the quick model, a `Runner` (a full engine race with no picture), or a race screen (watched, or played with calls). **The world does not care which.** One format for all: `rows` with overall and class position, status, laps and time for every entry, plus pole, fastest lap, incidents and the player's `orders`.
3. `finishRace(world, ticket, result)` scores it, pays it, writes history and news. The ticket carries the world's revision, so a result from a stale tab is refused and nothing counts twice.

The save keeps setup, result, orders, runner and engine version for every race of the current season and for crown jewels and the player's races for good, so a race can be run again exactly. That, and `from` on `RaceScreen.open`, is the room left for replays. Don't build replays.

A weekend with qualifying: the runner or screen runs the sessions it needs and reports one result for the event, with `grid` on each row and `pole`. Points come from the series' `PointsTable`.

## A series' own race screen

`SeriesDef.screen` names a `RaceScreen` (`src/universe/screen.ts`) registered in `src/view/raceScreens.ts`: `open(ticket, host, opts)` draws the race in `host` and resolves with the result and the player's orders. VoltX brings its own screen and pit wall this way; the default screen is Motorsport World's viewer. `SeriesDef.runner` names the `Runner` in `src/universe/runners.ts` for the same race without a picture. A runner must give the same result for the same setup and orders.

`ticket.mode` is `watch` (staff decide everything) or `calls` (the player decides for `ticket.orgIds`; staff decide whatever the player leaves).

## Time, decisions, stops

- `advance(world, to)` runs until the next event, a date, a stop or the season's end, resolving background races on the way. It returns why it stopped, and a ticket when it stopped at a race the player may open.
- Stops are data: `world.player.stops`.
- A `Decision` is plain data with a `type`. `check` says whether it would be accepted, what it costs and, if not, why in words. `decide` applies it. Modules add types through `check` and `apply` in their `WorldModule`. AI teams use the same door.
- Hooks a module can have: `init`, `seasonStart`, `beforeEvent`, `afterEvent`, `week`, `seasonEnd`, `winter`, `stops`. They may change the world they are given.
- `seasonSummary(world, year)`: champions, promotions, relegations and refusals, retirements, rookies, transfers, rule news.
- News is `NewsItem`: a type with ids and values. `headline(world, item)` makes the words and links.

## Saves

`Save` wraps the world with `version`. `src/storage/careers.ts` lists, creates, loads, writes and deletes saves, in IndexedDB on the page and in memory in tests. An older save is brought up to date on load, and a module that is new to it gets `init`.

## Commands

- `npm run world -- --seed 7 --seasons 15`: runs the world from the command line and prints every series' champions and rule changes.
- `sampleWorld('new' | 'mid-season' | 'winter')` in `src/universe/sample.ts`: a ready world for screens and tests.

# M6 contracts and source register

## Gen 4 stock sprint

[Parc Fermé b707c86](https://github.com/zPanda20/parc-ferme/tree/b707c86f2da46ab0dcde2236ad2deaa6a55d49f3) provides the ten Gen 4 bodies, numbers, two levels of detail, 24 regular paints, 14 ovals and cameras, stock rules, scenery and helpers. 169 additional SHA-256 inputs are pinned. The parc-ferme-gen4 directory is a local namespace for the new sources to coexist with older road rules. See scripts/content.ts and scripts/ovalScenery.ts for import rewrites, calendar isolation and the stock-only 30-lap tank with 1.5 laps of spare fuel. The stock plugin uses one set of medium tyres with reduced sprint wear. Wear, fuel use, damage, recovery, grip, wheel-to-wheel battles and slipstream come from Parc Fermé. Bristol uses higher corner grip and the short Watkins Glen road package uses stronger brakes. No extra draft power applies to a solo car.

The stock worker imports [engine 0.7.0](https://github.com/zPanda20/race-manager-3d-engine/tree/367fe7215ccaf679c005f22a18d82ef52c2cbfa2) under the stock-engine alias. It shares the 60 Hz tick and 30 Hz frame protocol with v0.5.0, which continues to simulate C1, LMP900 and GT1. Stock events bump-draft, bump-run and bad-bump store pusher then recipient. Spins list the spinning car first. The active pair channel is 1 for pushes, −1 for Bristol and 0 otherwise. Draft is the fractional tow. Pair state belongs to the car. No contact outcome is scheduled. Secondary spins require actual contact with a spinning car.

See [source track credits](https://github.com/zPanda20/parc-ferme/blob/b707c86f2da46ab0dcde2236ad2deaa6a55d49f3/docs/tracks.md). Layouts © OpenStreetMap contributors via Protomaps, ODbL. Heights via USGS and Mapterhorn. Homestead-Miami also uses Miami-Dade County 2021 via NOAA Digital Coast and USDA NAIP 2025 via Microsoft Planetary Computer. Fonts and licences are in public/gen4-fonts.txt. Engine and project assets carry no general redistribution grant. Preserve project permission and review external marks before wider use.

## Content

- [Manifest](../content/sources.json) pins 283 upstream files by SHA-256. [Livery Garage](https://github.com/zPanda20/livery-garage/tree/bd87f63e029e96bb71d38f1f79c881d8589b2c17) provides 37 C1 meshes, 37 badges, the first three factory liveries per model and the mounting dimensions adapted from src/class1.ts. Extra team variants are outside this trial. Projected independent colours, graphics and number plates use the engine’s livery layout and follow the team across models.
- [Parc Fermé](https://github.com/zPanda20/parc-ferme/tree/6886484f97e4db18afda2ad10cc44af74930173b) provides the original circuit scene, cameras, maps, line packing and gravel behaviour. Only the five additional track and camera pairs for Long Beach, Cleveland, Dijon, Enna-Pergusa and Brno use [the later revision](https://github.com/zPanda20/parc-ferme/tree/f937eef673ba7514c2c96cb8ea871cb43069e79f). Scene preparation removes Monaco-only land and town imports and keeps the Imola and Surfers Paradise maps. No upstream files are modified. The shared engine and package lock are unchanged.
- See [per-layout notes](CATALOGUE.md) and [source credits](https://github.com/zPanda20/parc-ferme/blob/f937eef673ba7514c2c96cb8ea871cb43069e79f/docs/tracks.md). Shape © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via Protomaps under [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). See src/race/catalogue.ts for terrain and other credits. Retain attribution in the viewer. The rights caveat below still applies. Review Garage artwork, marks, engine and track data before any wider release.

## Race and career

- The exhibition accepts a listed track, model and format. The worker and view independently derive the same field, including stable trial seats, team and driver IDs. All use dry seed 27, five laps, the existing vehicle and 60 Hz clock. One livery per works seat and one independent scheme per team. No career orders, session writes or eligibility changes. The live broadcast reads existing frames and events.
- Real careers keep their original year-one field and calendar. The independent principal can invite a new manufacturer during the winter supplier phase. A selected make has capacity for all 12 independent teams. BMW costs 24, Mazda 12 and the other makes use provisional 12–19 prices. Unselected new suppliers stay outside AI bidding until invited.
- V3 accepts optional tyre1, tyre2, tyre3 for the factory principal or tyre54, tyre55 for the independent principal. The fields are seat decisions for the feature only, committed before practice. early pushes and stops at 46%, late runs balanced and stops at 56%, save stays out. Omission preserves the existing crew choice. The worker rejects unrecognised choices and unauthorised seats. V2, spectator and director plans gain no extra authority.

# M5 contracts and source register

## Year two

- The default page owns IndexedDB seasons/years, save v3. The saved tour contains finance, active market, staff, prior tables and closing balances, latest news, and optional winter state. Store current plans and reports alongside it. Rebuild commitments and tables on load. Preserve the completed grid until winter settlement. Include the year in round IDs, keep seat and entry IDs stable, and use a revision-checked transaction for every phase. M5 watch links include m5. M4 remains at ?m4 and M3 at ?m3.
- Each season uses the same three circuits. The seed is 27 + 1000 per elapsed year + 100 per elapsed round + the zero-based session index. The medium shortcut replays the first 15 official reports with delegated plans. Regenerate the evidence if a sporting rule, fixture, seed or AI choice changes.
- The pinned engine market owns expiration, supplier bidding, partner deals, placements, driver answers and settlement. The game supplies 54 numbered seats, eight reserves, 22 teams and 20 eligible makes. A person carries their own ratings and code. A car keeps its number, organisation and paint key. Customer paint is projected onto the new body. Factory models cannot change. Active manufacturer counts depend on the customers' choices.
- Each winter the player can accept a job at Gipfel, BMW Works or BMW Motorsport, unless spectating. The new employer owns all subsequent choices. Reconstruct the pending appointment against the old staff history on reload. The new role may issue one instruction per phase. The engine resolves remaining decisions. The independent may renew or change between BMW and Mazda, with a standing instruction to renew. Team principals can choose oil and issue one-year equal-status offers. The BMW director may exclude a seat from placement. Driver acceptance is autonomous. Staff skill and title progression are recorded separately from driver ability.
- Provisional finances use 400/320/240 team funds and 100/80/60 annual sponsorship on easy/medium/hard. Initial suppliers and driver contracts are already funded. All teams receive the same 5% share of their round prizes, rounded down by team. Apply the sponsor and single project cost at winter opening. The engine awards the additional team standings prize and settles oil income, cars and salaries once. BMW's separate 300-unit support allocation resets each year. The M4 preparation prices remain. BMW and Mazda supply cost 24 and 12 respectively in M5. Check balances at each cut. Finance never enters physics.
- The engine's entryEffects supplies the market pace multiplier. Apply it once in C1 car setup after additive preparation and alongside a single engineering multiplier. Power oil gives +0.15%. Initial setup loss on a change is 0.3%. Fuel and failure modifiers are disabled. Control tyres only. One next-season project can be built for the new employer. Spend 40 for +0.2% pace from Spa or 25 for 5% lower feature tyre wear from Fuji. The BMW director develops Works. Delegation alternates durability in even years and pace in odd years. The other team's staff still progress.
- This is a local diagnostic. Version checks enforce the sporting rules during play. Browser data is editable and has no anti-tamper guarantee.


## BMW career trial

- The browser stores the M4 career in seasons/career, separately from the existing seasons/trial. Format v2 adds the starting role and a calendar prefix of committed plans to the 54-entry result log. An empty plan delegates all decisions. Rebuild in chronological order with lockPlan and resolve. The first plan signs the season supplier. Future prizes cannot fund current purchases.
- Only the factory principal sets factory. Only the independent sets supplier and customer. Only the manufacturer sets support. Spectators have no writable sporting fields. Unknown fields, unavailable packages, overspend and changes after commitment fail before saving. Only a new career changes the role. This is a local simulation authority boundary. It does not defend against editing the database itself.
- Both workers load the requested revision from IndexedDB. They derive entry assignments and effects from the save. Career workers reject race orders, stale revisions and sessions outside the current cut or a completed replay. M4 watch links carry m4. Original unmarked M3 watch links still use the trial slot.
- BMW Works begins with 300, Gipfel 600 and the manufacturer 300 trial units. Principals receive 5% of team prize totals rounded down after a complete weekend. No BMW replenishment. Every successful works request costs the factory 40 and uses the same 120-unit package allocated by BMW. A request with no remaining funding is refused for free. AI prioritises a request, then an eligible Gipfel, then BMW Works. No other team can use the single package.
- Works feature strategy is split by seat. Keller pushes to 46% distance, West uses balanced pace until 56% and Haas saves without a scheduled stop. Backing Keller costs 80 for +0.004 to his asphalt pace factor. Coaching Gipfel costs 100 for +0.003 to both drivers. The package adds 0.005 for each recipient. Apply these once at car setup, before tyre and tow effects. The report records feature strategy, actual service and queue time from the engine.
- BMW costs 360 with access to support, Mazda 180 without it. Gipfel keeps the same seat identities and paint with either supplier. Rendering, simulation and make scoring use the contracted model. Other teams keep their M3 assignments. All rates, AI policies and fixtures are provisional. No change to the shared engine or its market module.

## M3 source register

## C1 spectator trial

- Source pins below are unchanged. The manifest extends Garage coverage to 20 C1 bodies and badges, with 30 works liveries. The other 24 seats use simple two-colour test paint via RaceCar.applyLivery. Physics uses one shared C1 vehicle. Stable seat, team and driver IDs persist between sessions.
- Fuji and Spa use the same Parc Fermé revision and shape attribution as Hockenheim. Height data via Mapterhorn comes from the [Geospatial Information Authority of Japan](https://www.gsi.go.jp/ENGLISH/) for Fuji and Service public de Wallonie under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for Spa. The view selects the credit by track.
- The content script rebuilds each line from pinned tracks, engine and C1 rules using Parc Fermé packedLines.ts. Vite fingerprints the generated files. Browser workers unpack full precision values. Node computes fresh lines. Regenerate after changes to physics or inputs.
- Each weekend has five reports. Practice and qualifying use separate solo runs under identical dry conditions with a warm-up and one flying lap per driver. Stage seeds are 27 + 100 × round index + stage index, both zero-based. Solo seeds multiply the stage seed by 1000 and add roster index. An eligible car chosen by seed retires at 75 s in Heat A to exercise exclusion.
- The fastest 48 valid times alternate between A and B. Order finishers by distance, then time plus penalty, then grid order. Preserve engine order among non-finishers. Pass official ranks to selectFeature. Vacancies transfer only after both results. Empty grids resolve without starting a race. The simulation worker and the viewer share eventFor, raceContext, startSession and classify.
- Heat points descend from 15 to 1. Feature points are 40/32/26/22/18/15/12/10/9/8/7/6/5/4/2. Only finishers score. Each team and make counts two best finishers per race. Independents are a subset of team standings. Ties use counts of wins, seconds and lower places across all scoring races, then stable ID. Standings settle on weekend closure.
- Trial prizes use 100 units plus 10 per place above last. Feature starters precede other heat entrants ordered by heat position then qualifying rank. Other qualifiers follow. Each payment is keyed by round and seat.
- IndexedDB motorsport-world-c1 holds one version 1 report log at seasons/trial. Compare revisions and commit atomically after each session. Restore derives grids and standings from reports. Replays require the current revision and matching report. A repeated finish is idempotent. Change the version or migrate before changing incompatible rules, seats or seeds. No cloud or mid-session save.


## M2 strategy trial

- No new dependencies or assets. Adapted the engine v0.5.0 pitRules example and the Parc Fermé [pit rules](https://github.com/zPanda20/parc-ferme/blob/6886484f97e4db18afda2ad10cc44af74930173b/rules/openwheel/pits.ts). Kept the 500 m commitment, 180 m approach, 80 km/h limiter and actual Hockenheim apron geometry. C1 m2.1 adds distinct 7 m queue positions, 2.5 s fixed service and a speed-dependent release gap. Cars keep collision detection at the stalls.
- Four teams use boxes 1, 4, 7 and 10 of the existing 12. Stacking uses pit arrival tick then grid order. Queue time measures waiting at the stall, hold time measures delay after service. Both are included in total pit lane time. Lane traversal time includes distance other cars cover on track. It is not the net time loss.
- The five-lap fixture consumes approximately 14%, 20% or 29% of a set per full main-route lap at Save, Balanced or Push. Respective speed factors are 0.982, 1 and 1.016. The wear penalty rises from 0 to 24.5% over the life of the set. Clean-air pace is recalculated before the approved tow. The pit route uses its own caps. All values are provisional and limited to M2.
- The crew splits the three seats between Push with lap-two service, Balanced with lap-three service and Save without service. Rotation varies by team. Returning an individual field to AI restores the crew choice or stays out if that lap has closed. A driver can run worn tyres to the finish. No failure is forced.
- The worker previews tick zero and binds authority to one team at first start. Managed sessions hold roughly 0.4–3 s of simulated lookahead depending on speed. The worker validates each order using the frozen entry list and its own pit decision state. Accepted orders in RaceSummary carry stable entry IDs and actual ticks. Per-car decisions in the classification record author and resolved value. Crew defaults use tick zero. A grid order supersedes the respective default at tick one. Replay rebuilds the same fixture and applies accepted orders at their recorded ticks.
- Live telemetry uses engine channels from the displayed frame. The optional controls live in src/view/strategy.ts. Use ?m1 for the unchanged M1 fixture, or ?m0 for the orbit diagnostic.


## Inputs and ownership

[Source manifest](../content/sources.json) pins the 51 prepared inputs by commit and SHA-256. The engine release tarball and npm dependency integrity values are in package-lock.json. Imports remain read-only. No upstream checkout or authentication is required.

| Source | Revision | Use |
| --- | --- | --- |
| [Livery Garage](https://github.com/zPanda20/livery-garage/tree/d3f1e5cc435ef8b516861e4cf0ebaf234db7e3ca) | d3f1e5cc435ef8b516861e4cf0ebaf234db7e3ca | Four C1 bodies, four badges and twelve factory WebPs, variants 1–3 per team. Adapted src/class1.ts, class1Page.ts, seriesPage.ts and games.ts for paint, lamps, badges and plates. |
| [Parc Fermé](https://github.com/zPanda20/parc-ferme/tree/6886484f97e4db18afda2ad10cc44af74930173b) | 6886484f97e4db18afda2ad10cc44af74930173b | Original tracks/hockenheim.json, tracks/cameras/hockenheim.json and the dependencies of scenery, ground and horizon from client/src/race. world.ts and broadcast.ts informed assembly and shadows. |
| [Shared engine v0.5.0](https://github.com/zPanda20/race-manager-3d-engine/tree/28a273c41fa633c249c469722c37f4d1092e8f5c) | 28a273c41fa633c249c469722c37f4d1092e8f5c | Release dist, render API, 60 Hz simulation, track and lines. Race and launch settings adapted from test/fixtures/pitRules.ts. |
| [RallyX Manager](https://github.com/zPanda20/RallyX-manager/tree/48d5feaf91953ae815545a8dfe6861f9e47de9c7) | 48d5feaf91953ae815545a8dfe6861f9e47de9c7 | Seeded repeat-run method from docs/race-sim.md and scripts/race.ts, failure monitoring pattern from scripts/drama.ts. No assets or game-specific rules imported. |

**Credits.** Factory art and paint from zPanda20's Livery Garage. Engine and circuit scene from zPanda20's shared engine and Parc Fermé. Hockenheim shape © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), via Protomaps, remains under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Heights via Mapterhorn from [LGL, www.lgl-bw.de](https://www.lgl-bw.de/) under [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0). See [upstream track notes](https://github.com/zPanda20/parc-ferme/blob/6886484f97e4db18afda2ad10cc44af74930173b/docs/tracks.md). Keep these credits visible in the browser.

The engine package declares UNLICENSED. No general redistribution grant was found for Garage art, badges or Parc Fermé code. The owner requested integration across these projects. Keep original files out of version control and confirm distribution rights before any wider release. No missing M1 files or fallback liveries were needed.

## Content and view

- Run `npm run content` before compilation. Only verified bytes are used. Generated files and the cache stay untracked. The imported scene modules reference map registries for Monaco, Imola and Surfers Paradise. Preparation removes those imports and clears the four registries. Hockenheim uses the source procedural landscape. The simulation and scenery both use the Parc Fermé runoff width. Hockenheim has grass and no mapped gravel beds. No open-wheel line cache, online rooms or Parc Fermé worker is imported. M1 uses the shared engine director.
- All dimensions are metres. The GLB axes are +Y up, +Z forward and +X driver's left. The true envelope is 5.010 × 1.948 × 1.146 (Volvo height 1.150) with a 2.750 wheelbase. The 5.2 × 2 × 1.2 box belongs to the five-panel livery projection. Check real vertex bounds, wheel nodes and paint materials on import. Load the full texture and badge explicitly so missing files fail visibly.
- The M0 diagnostic reads the engine's first grid slot or a prepared position and tangent on the C1 line near the source Nordkurve marker at 232 m. Use the engine road normal and lift. Each hub follows the rendered road triangle within a 10 mm correction budget, with residual below 0.1 mm along the car's local vertical. This is a static visual adjustment. No view state enters the race.

## Watched and headless racing

- `src/race/grid.ts` holds the provisional fixed M1 roster. Driver name, number and ratings are test data. Seat IDs determine paint. Only the session uses the grid index. There are no race commands in M1.
- `prepareContext()` and `startSession()` create the same race for both paths. The worker sends a tick-zero frame and timeline metadata. Each absolute tick request returns events and transferable frames every two physics ticks. The viewer requests one batch at a time and stays a few seconds behind the worker. Pause, focus and speed belong to the view. The race never receives them.
- `TimelineBuffer` feeds the engine's director, camera rig, field and timing. Hockenheim camera positions and scenery obstacles only affect rendering. The final tick may fall between frames. Publish results after playback reaches the last frame. Compare all driver and entry IDs, lap times, positions, statuses, ticks and checksum to [the headless fixture](evidence/m1race.json).
- Each watched run retains one race in memory. Restart reloads the page. There is no save, replay or standings write.

## C1 m1.2 handling

- Use the pinned Parc Fermé [runoff, grass and recovery definitions](https://github.com/zPanda20/parc-ferme/blob/6886484f97e4db18afda2ad10cc44af74930173b/rules/openwheel/runoff.ts) directly. The engine narrows the nominal 15 m buffer where other roads intervene. It slows spinning cars to below 1 m/s, holds for a seeded 1–2.5 s, limits the turn rate to 0.9 rad/s and checks traffic before returning from the grass. Pit branches retain their own walls.
- Adapted only tow and speed carry from [overtaking.ts](https://github.com/zPanda20/parc-ferme/blob/6886484f97e4db18afda2ad10cc44af74930173b/rules/openwheel/overtaking.ts). Import the verified config/overtaking.ts curve. Use a provisional C1 peak of 12%, a 2 s reach, 3 m lateral falloff and 2.5 s full-strength fade. The lateral multiplier is max(0, 1 − (offset / 3 m)²). A car halfway out of the wake keeps 75% of the available tow. Strength scales with the square of the leader's speed fraction. Only the strongest tow applies. Clear it for braking, bends, spins and off-track driving. The engine's flat 2% boost is disabled for M1. Engine following and traffic checks run after the speed hook.
- The timeline channels `tow` and `off` report the fractional pace increase and metres beyond the kerb. The focus line shows Tow at 1% or above, or Grass off track. Revisit this label when adding circuits with other surfaces.

## Daytona changes of direction

- Mixed rules v4 checks the racing line 40 m ahead at Daytona, including the opening lap. If the line crosses the centre by changing lateral position at least 6.5 m, check for another on-track, driving, unfinished class rival 2–9 m ahead on unwrapped progress. Only the trailing car on the departing side, offset by at most 5.5 m from the other car, adjusts its target speed.
- Limit the target to the other car’s speed plus 1.3 times the signed distance from a seven-metre gap in SI units. Clamp at zero and keep any stricter speed limit. Steering and lapping decisions still apply. Cars with less than two metres of longitudinal separation can race side by side.
- In the traffic report, `quick` counts filtered passes followed by a confirmed reverse pass by the same pair within 15 seconds, inclusive. Use the order-change times, independent of confirmation order. The return move can involve an incident. Count each unordered pair with a filtered pass once per race in `pairs`. These measurements do not influence the simulation.

## Same-class overtaking

- Mixed rules v3 adds lane spacing after lap one. Use unwrapped progress to ignore same-class lapping. Stop defending when a nearby rival is offset by 1–4 m. More than 6 m behind, the challenger must already be attacking this driver, with a cutoff at 10 m. From 8 m behind to 6 m ahead, aim for 3.1 m centre separation, constrained by 1.25 m at each edge. Hold position between conflicting neighbours. Apply cross-class spacing last.
- Mixed rules v5 keeps those distances for 20 cars. With 40 cars, start making room at 10 m and request 3.35 m between centres. Apply the same offset, commitment, recovery, edge and lapping checks. For each circuit’s three full grids compare class passes, moves without a quick reversal and distinct pairs per race summed across starts against PR #14. Cap quick reversals at 15% of filtered moves per circuit and check same-class and mixed contact and spin totals separately.
- After lap one, the peak tow from a class rival ahead by less than half a lap in a mixed race increases from 0.12 to 0.13. Preserve the existing distance and speed falloff, fade, braking rules and all other tows.
- Count a confirmed engine overtake in the same class when both drivers are past lap one at the time of the position change. Exclude either car finishing by confirmation, any off-track period, and contact, spin, barrier, mistake, off or rejoin events from six seconds before the change through two seconds after confirmation. The filter makes no judgement of fault. The engine may take up to eight seconds to confirm a move.
- The diagnostic jump searches in order of the original position change. Require six seconds of approach and wait for the full confirmation and incident window before showing a move. Use the timing filter and follow the attacker at 1×. Headless checks use individual first-lap times plus the start hold. Chrome uses the displayed timeline lap at the change, so moves exactly on the timing line can differ by a frame.

## Tight circuits and opening laps

- At Laguna Seca, Long Beach and Surfers Paradise, mixed automatic and demonstration races use the engine's balanced following and lateral margins for GT1 after lap one under green. Blue flags, local restrictions and recovery restore the cautious settings. At Laguna Seca and Surfers Paradise a GT1 challenger committed within 14 m behind a rival stops that rival from initiating a new block for half a second. Class grip, top speed, slipstream, damage and spin probabilities stay fixed.
- In the first lap of a Surfers Paradise C1 heat or controlled mixed race, sample the current line speed limit and the limits 0.8 and 1.6 seconds ahead. When any sample is at most 40 m/s (C1) or 45 m/s (mixed), match the queue within 24 m. The closing target is the other car's speed plus 0.72 times the excess gap in metres. Aim for 11 m in C1 and 10 m in mixed traffic. Leave the engine in control of steering, braking and existing overlaps. The C1 heat also uses earlier side-by-side clearance on subsequent laps.
- The reports identify an opening incident by the first listed car's first lap. A sustained pass excludes a confirmed reversal within 15 s of the order change. Compare 20 s as well. Keep the data from PR #16 in the baseline files. See `docs/evidence/tight.json` and `docs/evidence/surfers.json` for the current runs.

## Automatic flags and track selection

- All 33 road circuits in the catalogue support C1 and mixed trials. Use the same list in the worker and selector. The prototype line is packed independently of C1. Track ID, series and seat validation still apply. Mixed rules v6 preserves the Daytona calibration. On the other circuits a GT uses 0.88 grip and a 0.945 base pace multiplier relative to the prototype configuration.
- After lap one a committed class attack in automatic or demonstration mode gets space from 10 m with 3.35 m requested between centres. During lapping in a 40-car field, set up the prototype from 14 m, request 2.25 m between centres and have the GT move once the gap is below 5 m. Limit closing speed if their paths overlap. Keep impact speed and angle in engine physics. Spin chance is 0.1 in full fields and at Le Mans. There are no quotas. C1 works and customer heats use the same side-by-side logic at 8 m with 3.1 m separation and 0.2 spin chance.
- Mixed links accept one optional `control` parameter. `auto` is the default. `demo` adds drill calls at 30, 60 and 90 seconds to the normal incident response. `off` selects the comparison configuration, with previous lapping clearance and no cautions. In automatic and demonstration races, the three additional frame channels are `caution` per car, `paceCar` in metres of progress (zero while absent), and `paceLeader` as a grid index. The worker owns all three.
- On the main road, warn approaching drivers from 620 m. A local yellow runs from 300 m before to 120 m beyond a spin, recovery or excursion and clears four seconds after the hazard. Two simultaneous on-road spins, two stalled cars or a three-second obstruction call full-course yellow at 80 km/h. Two spins within 150 m, three stalled cars or a seven-second blockage call the safety car. New attacks stop under restriction. Braking and spacing still obey the engine, so a car already alongside can coast ahead.
- Flags wait for the crash. The `caution` channel shows a local yellow, the full-course yellow and the safety car 1.5 s after the last car has stopped spinning (faster than 1.5 m/s), and 16 s after the first call at the latest. A call made while cars spin is kept, also if they drive away. Drivers who can see the crash still lift and stop attacking at once (`signals`); only what is shown and the two neutralisations wait (`flags`). See docs/BROADCAST.md.
- The pace vehicle starts 280 m ahead of the first active driver, runs at 26 m/s for at least 55 seconds and accelerates away for seven seconds. Drivers follow local road order, including lapped cars. The safety car has no collision body or classification slot. There is no pit exit, multiple safety car procedure or penalty review.
- In 40-car Daytona races after lap one, keep the confirmation tick of a pass against each class rival. To attack that car again, require a closing advantage starting at 1 m/s and falling to zero over ten seconds. Let drivers pass recovering rivals immediately. The change is confined to Daytona because the Spa comparison added incidents.

## Making room in mixed traffic

- Mixed rules v2 introduced this behaviour. Apply the normal prototype drive logic first. Adapt the steering approach in Parc Fermé’s `rules/openwheel/limping.ts` for LMP900 passing a GT1. Both cars must be driving on the main circuit, on track and unfinished. Check the wrapped separation and require a prototype advantage of at least half a lap in unwrapped distance to exclude the start.
- From 28 m behind through 10 m clear, preserve the passing side when offset by more than 0.7 m. Otherwise choose the side with more space. Aim for 3.35 m between centres and leave 1.25 m at the track edge. The GT1 contributes when the gap drops below 13 m. If neighbours require conflicting lines, hold the current lateral position.
- When more than 4 m behind with less than 2.8 m lateral separation, cap the prototype speed target at GT1 speed plus 0.65 times the gap beyond 7 m, in SI units. Never raise a lower braking target. The shared engine integrates the motion and handles grip, collisions and recovery as before.
- Clear attack and defence intent during this window, including concurrent same-class moves. Track engine overtake events separately from completed lapping moves. Those events can include places gained through incidents. The traffic check compares both field sizes separately against the fixed PR #11 sample in `docs/evidence/contact-baseline.json`. Keep at least 90% of completed lapping moves in every race and reduce total mixed contacts and spins per size without increasing same-class contact totals, excursions or peak mixed closing speed.

## Mixed traffic measurement

- Each mixed layout has separate competition and season IDs. Existing Daytona links with no seed use 27. Explicit seeds must be one of 27, 51 and 83. All tracks use their prototype path. Each circuit outside Daytona preserves the prototype-only pace and gives GT1 provisional 0.88 grip and 0.945 pace multipliers. The shared contact envelope remains 4.90 × 1.992 m.
- Sample unwrapped progress on the same frame ticks with or without playback. Count one lapping move when an active LMP900 car first clears an active GT1 car by a lap plus 5 m. Retain the maximum completed advantage per pair. Spins, repasses and timing-line wraps cannot award that lap twice. A lap deficit at the flag does not mean every prototype lapped that car.
- Count each GT1 driver with a blue flag once. Count contact and spin events involving both classes on every tick. These are engine events, so a collision can produce multiple events. They include the start and all racing, including incidents outside blue flags.
- The worker timestamps changes. The tower waits for playback to reach each update. Jump requests simulate in batches of 45 seconds and pause on the first flagged frame at 1×. Cancel retains the current clock and any already computed frames. No commands are issued and the worker continues from the existing simulation.

## Daytona mixed trial

- The original mixed URL supplies Daytona, both class poles, 20 or 40 entrants and 5 or 12 laps. Each side reconstructs the same seeded field. The worker checks identity and eligibility before starting. The two classes share a Race instance. The exhibition has no save or orders.
- GT1 uses 41 more verified inputs from the same Garage revision listed below. The folder, template and paint depend on class and model. Ten makes per class, one or two seats each. The larger grid continues the existing stagger and lane spacing to 40 slots. The Node proof checks all four corners and pairwise clearance. Geometry, path, scenery and source grid data stay untouched.
- The engine takes one vehicle per race. Use 4.90 m length and 1.992 m width to cover both classes. Mass, wheelbase, acceleration and downforce are shared provisional inputs. Use the prototype path and let the engine derive the corner and braking limits for each grip factor. On Daytona only, LMP900 has 0.84 grip and 0.92 pace factors, GT1 0.745 and 0.875. Apply before seeded variation and slipstream. No time corrections.
- A GT1 car with a lapping prototype within 55 m behind it on the main path suppresses defensive moves. The blue channel holds one plus the nearest such prototype index, or zero. The camera uses the displayed frame. Last and best laps are seconds. Live class gaps subtract the class leader’s estimated overall split and clear when that leader finishes.
- After the overall winner, every remaining car takes the flag at its next crossing. Sort live finishers by distance before finish time. Final standings use engine classification and subtract the class winner’s laps down in the filtered view only.

## LMP900 trial

- Livery Garage [d2ba60d](https://github.com/zPanda20/livery-garage/tree/d2ba60de99924a9fbe0cef532f1c904068c5c78b) supplies ten bodies, ten badges, twenty team paints and src/lmp900.ts. The SHA-256 manifest pins these 41 inputs separately. Only the type import for SeriesCar is adapted. Keep Garage geometry, materials, plate normals, badge positions, embedded helmets and colours. Rights and credit caveats for Garage content still apply.
- The renderer uses class and model as the template key. The entry owns its paint, number and programme. Do not identify a car solely by manufacturer. For instance, the C1 and prototype Toyota teams use matching livery names on different surfaces.
- Both the page and worker parse a track ID, a pole model and the lmp900 format. The grid builder validates 20 eligible seats. Driver IDs are from the independent test roster. The trial never enters the career calendar.
- The prototype rules reuse the current dry racecraft, slipstream, recovery and gravel behaviour. The 4.65 m × 1.992 m envelope and 2.74 m wheelbase come from the Garage meshes. Mass 900 kg, 91 m/s maximum, 10.2 m/s² acceleration, 15.5 m/s² braking, grip 1.39 and downforce 0.00047 are provisional game inputs. npm run content separately builds lmp900-<track>.lines. The Node proof computes fresh lines.
- The engine currently reads a single rules.vehicle across the field. When changing mixed racing, recheck per-entry performance, contact dimensions, reference speeds, lap-down behaviour and class order in one simulation. Keep traffic and the clock shared. Do not simulate isolated classes and splice the results.

## Overlapping C1 races

- `eventsFor` binds a zero-based date and one engineer assignment to Cup and Trophy event IDs. Entry and seat IDs include the competition. Driver IDs stay with people. Each Mazda programme owns three cars and shares one organisation.
- `startPair` steps two independent engine sessions in a single worker on the same fixed clock. Only the chosen race writes frames. The other sends one running order per simulated second and a final sample. Hold buffered updates until the viewer reaches their time. If the watched field finishes first, simulate the remainder of the delegated race before returning the pair.
- IndexedDB store `seasons`, key `overlap`, uses the existing revision check. A v1 paired log and optional pending assignment are the only trial data. Load and validate the saved decision in the worker. Complete both classifications in one replacement transaction. Recompute the ledger and standings from the log. The watch URL contains a revision, date and viewpoint only. A replay verifies both reports and never writes. An interrupted round can restart from its saved plan.

## M0 regression checks

- `prepareSmoke()` initializes physics and builds fresh C1 lines. `runSmoke(ctx)` creates and disposes a new race. Engine indices exist only within that session. Results pair a stable entry and driver ID with the engine classification. Test seats 27 and 28 share factory paint 1. Empty command log, dry asphalt, fixed seed 27. Stop after 180 simulated seconds if unfinished. Reject invalid steps, non-finite state and incomplete classifications. The CLI compares both full outputs.
- Provisional c1/m0.1 inputs include 1,050 kg mass, 80 m/s maximum, 9 m/s² acceleration, downforce coefficient 0.0003, 1.35 grip, 14 m/s² braking and enabled slopes. Random mistakes and failures are disabled. No scheduled stops. Fresh lines on each invocation avoid stale caches. Any future line cache must include engine, rules, vehicle, surfaces, slopes and complete track definition.
- `seedHeats` accepts 54 distinct IDs with valid times. Add time penalties in milliseconds before sorting and split the top 48 by odd/even rank. `selectFeature` requires one result per grid member. Only finishers qualify. Alternate up to ten per heat and append opposite-heat transfers in adjusted order. Times assume equal distance and input order breaks ties for this fixture. Zero finishers returns an empty field. Official tie rules, lapped ranking, payments and handling a cancelled feature remain open.

## Added while the world was built (30 December 2026)

- **`advanceNow(world, to)`** in `api.ts`: `advance` without waiting. Every race comes from the quick model. For checks and reports.
- **`simulate(world, ticket, orders?)`**: staff run the race; `orders` are calls the player already made.
- **`raceRows(world, raceId)`**: the rows of any race. This season's races are in `world.races`. A past race is in `history.races` (crown jewels, the player's races and any race with calls, whole) **or** in `history.results` (short rows: no grid, best lap or stops), never in both.
- **`SeriesView.announced`** is false while a coming series is still a secret.
- **Saves:** `memorySaves()` and `browserSaves()` in `src/storage/careers.ts`. A write with an older revision is refused. `upgrade(save)` is the one place a save changes shape. Every module has a slot in `world.modules` from creation.
- **A check never writes.** `check` hands the world itself to a module's `check`, without a copy.
- **Follows:** a spectator follows every top series, and a newly opened one is added. An owner follows the series their teams race in; a decision that gives a team of theirs a car in a series adds it.
- **The winter:** week 48 season end (records, money, support levels, `seasonEnd` hooks). Week 49 people (retire, renew, release, juniors move up, rookies), then rule news, new cycles and new series (`seriesOpens` hook first, the core fills what is left). Week 50 `winter` hooks. Week 52 the turn of the year: computer teams deep in debt close (four in ten) or find a backer, evos arrive, grids are topped up, seats and staff are filled, last season's races are put away, the calendar is drawn, `seasonStart` hooks. Races are in weeks 1 to 47.
- **Old contracts and deals** that ended more than a season ago are removed at the turn of the year. `history.transfers` keeps who went where.
- **One-off cars** at crown jewels are added for computer teams only and removed after the race.
- **A series that brings its own data** replaces the stand-ins in `src/universe/data/index.ts` (VoltX does: `VOLTX_DATA`).
- **Who writes what:** `Entry.development` belongs to the owner lane (the core only resets it at a new cycle and adds an evo's step). `Org.reputation` belongs to the tiers lane. The core reads both.
- **A `qualifies` series** (RallyX World): its season record has one seat per car that took part, and its champion's team and make come from the champion's car.
