# Motorsport World • delivery roadmap

Source inspection from 26 December 2026. Recheck exact versions in M0. Runtime integration has yet to be proven.

## What to reuse

| Source and files | Reuse | Work still owned by the new game |
|---|---|---|
| [Livery Garage](https://github.com/zPanda20/livery-garage) · src/class1.ts, src/class1Page.ts, src/seriesPage.ts | 25 model IDs, shared 5.2 × 2 × 1.2 m livery box, model-specific paint, lights, badge, plate and partner placements. Read assets/class-1 and liveries/class-1 together. | Generate a versioned catalogue. Validate every GLB and WebP against the definitions. Ford lacks a factory livery list in the inspected code. Audi has one. Verify files before claiming readiness. Use explicitly marked test paint for customers until bespoke art exists. |
| [Parc Fermé](https://github.com/zPanda20/parc-ferme) · shared/track.ts, tracks/, docs/tracks.md, scripts/offlineLines.ts, server/src/sim/lines.ts | 26 real layouts plus a test circuit. All 26 real JSON files specify 24 grid slots and 12 pit boxes. The test circuit has no pit boxes. Carry over scenery, camera data and source credits where applicable. | Rebuild lines with C1 vehicle and surface data. The existing cache keys include open-wheel inputs. Validate camera framing, starts, pit entry and exit. Keep oval rules separate pending testing. |
| Parc Fermé · docs/offline.md, client/src/offline/localConnection.ts, server/src/offline/, tests/offline.test.ts | A browser worker already connects local racing to a TV viewer. Trace its dependencies before extracting the smallest usable parts. | Offline mode omits saved seasons. Own the local world, session lifecycle and persistence. Leave multiplayer rooms, logins and server infrastructure behind. |
| [Shared engine](https://github.com/zPanda20/race-manager-3d-engine) · docs/API.md, docs/MARKET.md, test/fixtures/pitRules.ts | Fixed 60 Hz stepping, command log, playback, cameras, AI director, rendering and market. | Write C1 rules, AI policy, championship and economy. Market support covers contracts and partners. Budgets, development, staff and manufacturer programme decisions need game logic. |
| [RallyX Manager](https://github.com/zPanda20/RallyX-manager) · docs/race-sim.md, config/drama.json, npm run drama | Seeded regression races, race entertainment metrics and broadcast references. | Define circuit-specific tests. Avoid importing joker laps, jumps, mixed-surface mechanics or the dependency on completing a race before playback. |

**Version check first.** Both source apps pin the shared engine at v0.4.0. The engine package reviewed declares v0.5.0 and documents the market. Verify the tag resolves, compare the same small race and car render on both versions, and pin one tested revision in the new game. Record source commits and credits in an import manifest. Keep original repositories unchanged during the proof.

## A practical layout for Codex

Proposed destination is a new TypeScript, Vite and Three.js browser project with Node 22.13+ for tooling. Start locally. Keep imports reproducible from pinned snapshots so playing a race never depends on GitHub availability.

| Area | Owns |
|---|---|
| content/ and scripts/ | Import manifests, validation, asset preparation and racing-line cache. Key by engine version, rules version, vehicle, surfaces and track definition. |
| src/rules/c1/ | C1 dimensions, handling, race starts, tyre wear, pit service, damage and race commands. Use engine rules hooks and seeded randomness. |
| src/world/ | Stable IDs, calendar, entrants, seat assignments, standings, contracts, finance, AI decisions and career permissions. |
| src/race/ | Local worker, fixed ticks, command acceptance, race events, snapshots and final classification. |
| src/view/ | TV direction, camera selection, timing tower, replays and race controls. Reads simulation output. |
| src/storage/ | Versioned IndexedDB saves, export/import, backups and migrations. |
| tests/ and docs/ | Known seeds, replays, screenshots, acceptance evidence, decisions and handoff. |

**One source of results.** Freeze the weekend entry list and setup before lights out. Each seat links a team, car model, number and livery to a driver assignment. A replacement driver inherits the seat's paint. The worker steps the same simulation for watched and accelerated races. Log commands at their accepted simulation tick. A replay reads the record without applying points again. Commit classification, points, finances, market changes and calendar advancement together under a unique round ID.

## Milestones and acceptance tests

Treat each row as a separate review. The first playable proof ends at M1. Each later milestone builds on an accepted version.

| Stage | Deliverable | Evidence required before moving on |
|---|---|---|
| M0 · Compatibility | Trace one Mazda and Hockenheim from source to browser. Record exact revisions, dependency versions, missing files, licences and the smallest viable extraction. | A clean install can render the numbered Mazda and load the circuit. A headless C1 smoke race finishes. Report any engine patch needed before expanding scope. |
| M1 · Watch a C1 race | Mazda Motorsports, Peugeot Sport, Lamborghini Squadra Corse and Volvo Motorsport, three cars each. Five dry laps at Hockenheim from a fixed grid. TV direction, timing, follow-car, pause, speed and results. | Watch start to finish. All 12 cars are identifiable. Every entrant has a result or retirement. The same seed and commands give identical results and race checksum headless and watched. Camera changes and pause leave results unchanged. |
| M2 · Manage one race | Pick one of the four works teams. Trial per-car pace and a tyre stop plan with optional live changes. AI covers every unissued decision. Show tyre state, pit queue and lap-time effects. | Run a fixed scenario twice with opposing strategies. Show the wear or pit-time difference and explain it in the debrief. Test three teammates arriving together. An order to a rival is rejected. No input still completes the race. |
| M3 · A short championship | Start with the 24-car fixture, then run a complete 54-entry C1 weekend. Trial Hockenheim, Fuji and Spa. Add practice, timed qualifying, two elimination heats, the feature, four standings tables, countback, save/resume and AI-only season progression. | Reload between rounds and compare with an uninterrupted run. A repeated finish event cannot duplicate points. A spectator completes the season with no team selected. Demonstrate a tie-break and a retirement. |
| M4 · Three playable careers | Build factory, independent and manufacturer starts against the same saved world. Introduce a limited budget, supplier deals and one scarce support allocation. | Play the BMW scenario in each role. Each has a decision unavailable to the others with a traceable consequence. Test that AI fills all unowned roles and that changing views cannot grant authority. |
| M5 · Year two | Integrate the market module, driver contracts, off-season supplier changes, partner decisions and factory placements. Feed permitted effects into C1 rules once per entry. | Simulate ten seasons from known seeds. Check all seats, contracts, budgets and standings at each transition. Verify no duplicate drivers, lost liveries or illegal factory changes. Reload mid-off-season and reproduce the next grid. |
| M6 · Catalogue and release | Validate remaining makes and circuits in batches. Add customer paint, broader strategy, broadcast polish and accessibility. | Produce a per-layout and per-model pass list. Every enabled combination loads. Stress-test a full C1 start, busy pit sequence and late battle. Exclude unresolved content explicitly from selection. |

**Decision after M1.** Watch the full five laps before expanding. Can you identify teammates, understand who is fighting and see the decisive pass? If the answer is no, fix the broadcast or racing first. After M2, check whether a different strategy feels worth trying. A title screen and an extensive economy can wait.

**Scope.** Use compressed tyre wear only in test fixtures so the five-lap proof can exercise strategy. Measure pit loss before setting competitive tyre rules. Keep multiplayer, player driving, extra classes and a new livery editor outside the opening milestones.

### After M6 · Two simultaneous C1 competitions

Use the existing dry five-lap C1 race on both circuits. Run Hockenheim and Fuji together, then swap venues. Reuse the catalogue, engine and career scoring rules. The test uses two separate 12-car grids and one Mazda budget.

- Assign a single engineer once per date. No driver, seat or entry can appear in both races.
- Watch either competition while the other runs under delegation. Show its live progress. For fixed assignments, both viewing choices and delegation must yield identical paired reports.
- Save a confirmed decision before either race. Score both together. Reload both tables and reconcile both incomes and costs exactly once. Reject stale tabs and incomplete pairs. Replays cannot spend or score.
- Keep this trial separate from existing saves. Another class, team entry and failure, manufacturer withdrawal and return, and editing remain separate future steps.

### After M6 · Tight circuits

Compare sustained GT1 moves after lap one at Laguna Seca, Long Beach and Surfers Paradise. Keep class pace distinct. Measure contacts and barrier impacts in both C1 heats and the full mixed grid at Surfers Paradise. Check the same deterministic races in GitHub Actions before using the simulation for further world development.

### After M6 · C1 and mixed races on all road layouts

Use all 33 road circuits with the existing C1, prototype and GT1 models. Check clearance, race distance, class pace, passing after lap one and contact outcomes. Preserve the owner's exclusions for ovals and ePrix tracks. Keep these events separate from saved careers.

### After M6 · Le Mans and race control

Use the existing Le Mans circuit, verify 20-car and 40-car grids and class pace, then check traffic over 12 laps. In mixed races respond to local hazards, full-course yellow and safety-car calls. Demonstrate the queue and release in Chrome. Allow natural racing contact and aim for roughly one or two spins per full-grid race with variation. Review the preview before expanding to career events.

### After M6 · Quick repasses in 40-car races

Review on `dev/quick-repasses`. Reduce the count and proportion of quick reversals at Daytona compared with PR #15. Check both 15 and 20 seconds. Preserve at least 90% of the passes without reversals, the safety checks and the smaller grids. Preserve Spa after trials increased contact. Verify a replay beyond the reversal window and keep the five-lap Nissan check.

### After M6 · 40-car overtaking

Approved in PR #15. At each circuit increase filtered passes for each class and the number of moves without a quick reversal across the three 40-car starts. Check the range of pairs racing each other, contact, spins and lapping. Preserve all six 20-car checksums. Watch a prototype battle as lapping begins at Daytona.

### After M6 · Daytona infield traffic

Approved in PR #14. Reduce same-class spins in the 20-car Daytona seed 51 start and total contacts and spins in the expanded 12-race comparison. Track quick repasses and retain at least 80% of filtered class passes for each Daytona field size and 90% of each race’s lapping moves. Preserve Spa checksums and verify the opening-lap encounter in Chrome.

### After M6 · Same-class overtaking

Review on `dev/class-passing`. Increase sustained LMP900 and GT1 passes after lap one without increasing total contact or spin events in the eight standard mixed starts. Keep the previous lapping and pace checks. Allow the owner to inspect individual passes using the existing timing filter.

### After M6 · Cross-class contact

Review on `dev/mixed-contact`. Compare the same six 20-car races plus two 40-car starts at Spa and Daytona against PR #11. Reduce contact and spin events while preserving lapping, solo pace and deterministic playback. Watch concurrent battles and report changes to overtaking. Keep contact resolution in the shared engine.

### After M6 · Mixed traffic at Spa and Daytona

- Run both layouts with seeds 27, 51 and 83. Keep existing Daytona links and seed 27 results intact. Validate the extended grid, including the last row at Spa.
- Record distinct GT1 drivers shown blue flags, completed lapping moves, cross-class contacts and spin events. Verify counters are independent of playback and exclude repeat passes for the same lap.
- Jump to the first actual blue flag in a 12-lap run. Pause on the chasing prototype. Check cancellation, changes to the seed and field, consecutive frames, and identical final Spa results in Chrome and Node. No calendar, scoring or save changes.

### After M6 · Daytona multi-class review

- On the Daytona road course, race both classes together. Check every driver over three solo flying laps against the owner’s bands. Keep the prototype-only option.
- Verify 20 and 40 cars, separate class poles and correct paint for cars sharing a make. Validate extended slots against the asphalt.
- Show lapping traffic, overall and per-class leaders, positions and lap times. Check the first blue flag and the final lap counts against the common finish.
- Compare the seeded 12-lap race in Chrome, watched simulation and headless simulation. Verify the short grid test with Nissan in both classes. No championship or save changes.

### After M6 · LMP900

- Offer the ten Garage LMP900 models with two team liveries each. Rotate the pole car while preserving the seat, paint and driver. Use the 33 approved road layouts.
- Use measured dimensions, an independent dry prototype performance profile and class-specific racing lines. Check the number plates, badges, wheel contact and consecutive frames on open and closed cars.
- Reject invalid entries and C1 setups. Compare accelerated, watched and browser results at Le Mans and Hockenheim. Preserve C1 replays and careers.
- Prepare for a later shared LMP900 and GT1 series by keeping class identity on entries. GT1 content, mixed-class traffic and career integration are separate review steps.

## How to run the work in Codex

Agree on the important game choices first. Give Codex a single milestone, a fixed scenario and an observable finish condition at a time.

1. **Keep durable instructions short.** Put scope, source-project boundaries, build commands, determinism rules and required evidence in AGENTS.md. Keep game choices in docs/GAME_DESIGN.md and shared interfaces in docs/CONTRACTS.md. Label proposals and settled decisions separately.
2. **Plan before edits.** Identify the relevant files, unknowns, smallest change, proof and exclusions. Resolve product questions before committing to major work. For M0 the main unknowns are the engine revision, model loader, C1 line preparation and offline viewer dependencies.
3. **Control overlap.** One lead owns shared types, dependency pins and integration. If parallel work is useful, split asset import, rules and broadcast into separate worktrees after agreeing on fixtures. Each task names allowed files, forbidden areas and expected tests. Keep small fixes with one owner.
4. **Run the game.** Capture console errors, missing assets and short frame sequences around lights out, a kerb, a close pass, pit exit and a camera cut. Inspect for floating wheels, clipping, flicker, mirrored numbers and unreadable timing. Compare with Garage reference views. Save a short clip of the most important decision.
5. **Measure.** Proposed desktop target at 1080p on a recorded reference machine is 60 fps median with 95th-percentile frame time below 25 ms during a full C1 start. Profile 12, 20 and 24 cars separately at normal and accelerated speed. Measure loading and releasing assets across the full 54-entry weekend. Record cold load and memory across three restarts. Revisit targets after the baseline. For balance, run 100 seeds per pilot layout, inspect extremes and record passes excluding pit cycles, finish gaps, retirements, teammate stacking and strategy outcomes.
6. **Review independently.** At milestone boundaries have a fresh reviewer inspect original requirements, changes and runtime evidence. Fix reproducible major issues and rerun failing cases. Stop after three review rounds or earlier if fixes repeat without progress. Record unresolved problems instead of advancing silently.
7. **Hand off.** Update docs/HANDOFF.md with the revision, accepted scope, decisions and reasons, commands run, seed and setup, evidence paths, known defects and next smallest task. A fresh session should reproduce the result without reading the entire chat.

### Copyable milestone card

- Outcome the player can see
- Starting revision and approved decisions
- Allowed changes and excluded work
- Test scenario, seed, expected behaviour and failure cases
- Automated checks and browser evidence
- Open questions, reviewer findings and next task
