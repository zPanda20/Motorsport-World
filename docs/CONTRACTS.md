# M2 contracts and source register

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

## M0 regression checks

- `prepareSmoke()` initializes physics and builds fresh C1 lines. `runSmoke(ctx)` creates and disposes a new race. Engine indices exist only within that session. Results pair a stable entry and driver ID with the engine classification. Test seats 27 and 28 share factory paint 1. Empty command log, dry asphalt, fixed seed 27. Stop after 180 simulated seconds if unfinished. Reject invalid steps, non-finite state and incomplete classifications. The CLI compares both full outputs.
- Provisional c1/m0.1 inputs include 1,050 kg mass, 80 m/s maximum, 9 m/s² acceleration, downforce coefficient 0.0003, 1.35 grip, 14 m/s² braking and enabled slopes. Random mistakes and failures are disabled. No scheduled stops. Fresh lines on each invocation avoid stale caches. Any future line cache must include engine, rules, vehicle, surfaces, slopes and complete track definition.
- `seedHeats` accepts 54 distinct IDs with valid times. Add time penalties in milliseconds before sorting and split the top 48 by odd/even rank. `selectFeature` requires one result per grid member. Only finishers qualify. Alternate up to ten per heat and append opposite-heat transfers in adjusted order. Times assume equal distance and input order breaks ties for this fixture. Zero finishers returns an empty field. Official tie rules, lapped ranking, payments and handling a cancelled feature remain open.
