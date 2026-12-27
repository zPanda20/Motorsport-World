# Motorsport World • LMP900

[PR #8](https://github.com/zPanda20/Motorsport-World/pull/8) approved and merged at ed7dc3f157e5e386b557b2ca88b7f7fa5db43db8. Work continues on dev/second-class with its own exact github-pages deployment rule. Hold for owner review.

- Owner selected LMP900 and specified future multi-class racing with GT1. The standalone [LMP900 trial](https://zpanda20.github.io/Motorsport-World/?lmp900) defaults to Audi R8 at Le Mans. Five laps, 20 entrants, ten models and two paints per team. Driver ratings come from the existing fictional roster. No new tracks, ovals, ePrix, career edits or new save format.
- Garage d2ba60de99924a9fbe0cef532f1c904068c5c78b adds 41 pinned inputs. Class-specific asset paths and generated lines prevent C1 collisions. Engine and dependency versions remain as in M6 below. See CONTRACTS for provisional tuning and the mixed-class constraint.
- Run npm ci, npm run content, npm run typecheck, npm test, npm run lmp900, npm run build -- --base /Motorsport-World/ and npm run dev. In a second terminal run npm run capture:lmp900 -- http://127.0.0.1:5173/ using Chrome. Windows can use npm.cmd. The workflow includes C1 and overlap regressions before deployment.
- Local verification passed 72/72 tests and type checking. Content verified 324 inputs, all forty-seven bodies and ground contact on four wheels each. Checked 172,241 packed samples across 33 prototype layouts for valid speeds and clearance. Full race comparisons cover two of these layouts. Seed 27, Audi on pole at Le Mans, 503c6b991c675109 with 215 overtake events. Bentley on pole at Hockenheim, c03f4717c8666241 with 42. All 20 finished both. See docs/evidence/lmp900.json and lmp900-browser.json. Timing, overtake rates and abbreviated five-lap races are trial values. In particular, inspect high-speed drafting at Le Mans before settling the multi-class balance.
- Independent review caught Vite URL modules being counted as vehicle downloads, the obsolete C1 tab title, and non-LMP900 entries defaulting to C1. Corrected all three, including a session regression check for an unregistered GT1 entry. The reporting script uses the engine's overtake event. The first Le Mans finish shot froze damage smoke on screen, so the viewer now clears transient particles on the results frame. Inspected Le Mans and Hockenheim grids, all ten chase views and three consecutive frames for the Audi and Bentley. No obvious alignment, wheel, paint or flicker problems in those samples. Existing large bundle warning remains.
- Next proposed step after approval is a shared LMP900 and GT1 traffic test on one circuit with overall and per-class results. Confirm class pace ranges, lapping etiquette and scoring before expanding the series.

## Two C1 competitions archive

M6 approved. [PR #7](https://github.com/zPanda20/Motorsport-World/pull/7) merged to main at c4b16ff15da677f41d35ed8b2e4ff9b16cba5bc6. The next step follows the first After M6 item in GAME_DESIGN. Branch dev/c1-overlap has its own exact github-pages deployment rule. Hold for owner review.

- Open [the trial](https://zpanda20.github.io/Motorsport-World/?overlap). Two simultaneous five-lap 12-car C1 races. Cup at Hockenheim, Trophy at Fuji, then switch venues. Original works drivers in Cup. BMW, Toyota, Nissan and a second Mazda trio in Trophy. No new vehicles, circuit data, ovals or ePrix layouts. The career calendar, dependency versions and source pins from M6 remain unchanged.
- Provisional budget starts at 100 units. Each programme pays 10, the one shared travelling engineer costs 30 and adds 0.5% preparation for the chosen trio. Mazda heat points pay one unit each. See CONTRACTS for the worker and IndexedDB boundary. There is no mid-race save or switching of the live camera between circuits.
- Run npm ci, npm run content, npm run typecheck, npm test, npm run overlap, npm run build -- --base /Motorsport-World/ and npm run dev. In a second terminal run npm run capture:overlap -- http://127.0.0.1:5173/ with Chrome installed. Windows can use npm.cmd. The Pages workflow runs this after the earlier Chrome checks against a clean production build.
- With the engineer at Cup then Trophy, date one seeds 27/127 give 47a932dd64c46390 and c40bddf9f6cd9fad. Date two seeds 227/327 give 2821e940c19e79d2 and afa0c1e03a1ef318. Balances 101 and 111. Without the engineer, Cup changes to 6079b658d6371588 and Trophy is unchanged. Both viewing orders and delegation agree on complete race reports. Local tests passed 69/69.

- Independent review found the first finish left Restart pointing at a stale revision. The write now supplies the current revision, replaces the URL and offers Replay. A Playwright context fix also lets the test open a competing tab. Retested in Chrome 158.0.8127.109 on the Pages build. Stale assignment, restart after scoring, opposite replay, reload, reset and delegation passed. No console, page or request errors. See docs/evidence/overlap.json and overlap-browser.json. Regenerate captures/overlap-*.png with capture:overlap. Inspected grid, chase and TV shots and three consecutive frames on each circuit. No obvious new contact, alignment, paint or flicker issues in these samples. This is not exhaustive camera coverage.
- The overlap branch was approved after the clean Pages checks and public Chrome verification. Its successor is the LMP900 trial above.

## M6 archive

M5 approved and [PR #6](https://github.com/zPanda20/Motorsport-World/pull/6) merged as cb9a72710fb27e6ece7865c8cd16740cdb2093cc. M6 was reviewed on dev/m6-catalogue.

## M6 review build

- Open [race trial](https://zpanda20.github.io/Motorsport-World/?m6). Keep the original three rounds and IndexedDB slots. The catalogue is an independent URL setup. No new save format. Controls in src/view are temporary pending owner design.
- Run npm ci, npm run content, npm run typecheck, npm test, npm run catalogue, npm run build -- --base /Motorsport-World/ and npm run dev. Windows can use npm.cmd. In another terminal run npm run matrix -- http://127.0.0.1:5173/ against the dev server. Run npm run capture:m6 -- http://127.0.0.1:5173/ in Chrome. CI checks a clean content build, type checks, tests, M0 and M1 simulations and Chrome M1 through M6 before deploying. The longer matrix and catalogue runs are separate. New pushes supersede stale Pages runs. Keep other development branches idle.
- The first clean Actions run returned HTTP 503 on the raw Garage endpoint. CI now fetches the three pinned trees with a blob filter and checks out only manifest paths in temporary directories. SHA-256 validation still runs before use. Locally npm run content -- --git requests the same path. Individual verified downloads remain the fallback. Fetch selected object ids together to avoid a network request per asset. Disable automatic CRLF conversion only on the temporary restore command. Windows converted bridge.ts before verification and correctly failed the digest check.
- No dependency upgrade. Node 24.16.0, npm 11.13.0, Three 0.188.0, Vite 8.4.5, TypeScript 7.1.2, tsx 4.23.16, Playwright 1.56.1 and shared engine 28a273c41fa633c249c469722c37f4d1092e8f5c. Refresh the ignored content/generated directory with npm run content after switching branches. Pin updates in content/sources.json including per-file overrides. See [contracts](CONTRACTS.md) and [pass list](CATALOGUE.md).
- src/race/catalogue.ts lists 37 models and 33 road layouts. The worker parses src/race/trial.ts independently. Only use the listed ids. No oval or ePrix import. Charlotte Roval and Monaco are held back. The two Watkins Glen layouts count separately. Daytona and Indianapolis are road courses. The Brno trial skips the last stall because 11.7 m remains to release. All models share C1 physics.
- Works use three Garage textures per make. src/view/paint.ts maps the 12 independent teams to team paint on the current model. Old test-* keys remain save identifiers. src/world/market.ts allows all 37 suppliers when Gipfel negotiates. src/world/career.ts validates optional per-seat strategy. Without these choices historical simulations keep crew plans.
- Seed 27 Hockenheim, Lexus on pole. Works checksum f1242a7a9f5fa452. Shared pit test cd6983255d3360b3, longest wait 8.8 s, last pass at 486.22 s. Browser evidence under captures/m6-*. First winter switch to Hyundai, then lock late for #54 and save for #55. Separate seed 31 Hockenheim feature comparison with the original year-one grid gave 74d6263a71779819 under default plans and 94084c5201e1672a under #1 Save and #3 Late.
- Local verification passed type checking, 65 tests and the production build. All 36 race fixtures finished, with 660 distinct stops and exits across the 33 shared pit tests. After fixing Montreal and Laguna Seca, the full repeat Chrome sweep passed all 1,221 combinations. It includes 111 works and 37 customer photos at Hockenheim. I inspected one works and one independent sample per make, the 24-car grid, a chase cut, busy pit lane, Brno start and late battle. The [final local Chrome check](evidence/m6-browser.json) counted all 20 cars in the lane. #29 waited 7.1 s. On lap five #16 passed #42 for P18. No console or request errors. Check Actions at the branch head for the final clean run.
- Review caught an undercount in the browser pit probe and missing unique-service checks. The new checks count actual timing rows, require distinct releases and exits, and verify finishers. The static fixture fits the chassis at the four contact points on the Montreal grid and compares planar heading on Laguna Seca's slope. Live moving cars use the engine's timeline poses. At 3×, chase framing jumped when the simulated frame interval crossed 180 ms. Accelerated chase now holds a fixed offset. I inspected three consecutive frames each near the start, pit exit and late battle. The result checksum stayed unchanged.
- GitHub’s software renderer could finish the race while Playwright waited for an in-motion screenshot. The harness now pauses on the in-page race clock for each still, resumes for consecutive frames and accelerates only between test sections. The game code and race clock remain independent of the harness. The older M1 smoke test sampled #63 around a brief loss of tow at 40.30–40.42 s. Seed-27 tick inspection also found a gap at 241.37–241.48 s. Use the stable 41 s and 242 s checkpoints. The race rules and expected pass remain unchanged.
- Limits include dry trials, sampled motion checks, software-rendered Chrome and large Vite chunks. No hardware performance certification, 100-seed balance study, external rights clearance or full moving-car inspection for each combination. Keep the UI temporary. Next review the owner's selection of layouts and test race camera coverage on the approved set.

## Approved M5 archive

M4 approved. [PR #5](https://github.com/zPanda20/Motorsport-World/pull/5) merged into main at 4d9a5607d744c51bbf5c91544d794ab0203767a2. The M5 branch was dev/m5-year-two.

### M5 review build

- [Pages](https://zpanda20.github.io/Motorsport-World/) now targets dev/m5-year-two via the existing Actions workflow and an exact branch rule on github-pages. Push checks a clean install, content, types, tests, M0 and M1 headless proofs and Chrome captures for M1 through M5 before publishing. Review the run attached to the branch head. The old [M4](https://zpanda20.github.io/Motorsport-World/?m4) and [M3](https://zpanda20.github.io/Motorsport-World/?m3) slots are independent. Keep older development branches idle.
- No version or source changes. Node 24.16.0, npm 11.13.0 locally, Three 0.188.0, Vite 8.4.5, TypeScript 7.1.2, tsx 4.23.16, Playwright 1.56.1 and race-manager-3d-engine 28a273c41fa633c249c469722c37f4d1092e8f5c. Run npm ci, npm run content, npm run typecheck, npm test, npm run build -- --base /Motorsport-World/ and npm run dev. Use npm.cmd on Windows if necessary. README.md gives the Chrome and headless commands.
- Start a fresh year or use **Start at first off-season** on medium. The latter resolves [15 actual session reports](evidence/m5-opening.json) under AI plans. Try a job change before opening winter, or stay at Gipfel and sign Mazda. Resolve a phase before delegating the rest. See [contracts](CONTRACTS.md) for provisional costs, dates, effects and authority.
- src/world/years.ts keeps current and pending states separate and archives the four tables, payouts and team balances. src/world/market.ts adapts the engine's market with 54 stable seats, 22 teams and eight reserves. src/world/staff.ts owns appointments, promotions and projects. src/world/season.ts restores v3 with the original year and saved decisions. The years slot has its own revision check. src/view/years.ts is temporary. No M4 conversion or permanent interface.
- Local checks passed type checking, all 55 tests and the production build. Chrome 158 checked a hard-budget start, spectator delegation, switching employers, excluding #1 to put Koch in the second BMW, a Mazda and Arc deal, a renewal, reloading at two phases and returning from Heat A with the M4 slot intact. The watched year-two heat recorded f5a7512411173cd3. See captures/m5-browser.json, m5-market.png, m5-year2.png, m5-grid.png and m5-frame-0.png through m5-frame-2.png after npm run capture:m5 -- http://127.0.0.1:5173/. I inspected the replacement #54 Mazda and the grid. The number, stripe, lighting and track alignment stayed consistent across sampled frames.
- The [decade proof](evidence/m5-decade.json) ran all 150 sessions from seeds 27 through 9027 in steps of 1000. npm run decade alternates Gipfel between Mazda and BMW. Each of ten winter reloads reproduced the delegated grid through year eleven. All rounds kept 54 unique entries, 22 teams, valid contracts at each start and nonnegative funds. The lowest closing team balance was 347.92. Year ten Spa checksum 42617d8c852e295d. Koch won nine of ten titles in this fixture. Review the balance separately before retuning pace or finance. The long run began before the stricter winter save validation landed. Targeted reload tests and Chrome were rerun with that validation.
- Independent review found that an inconsistent pending appointment could be used before settlement and an M4 explanation had changed. The loader now reconstructs the expected appointment and rejects mismatches. The M4 text is preserved. The reviewer confirmed both corrections and reproduced the same delegated winter after every phase for all four roles.
- Limits include local-only saves, active-year replays, one instruction per phase, a two-engineer prototype, provisional spending, AI values and customer paint, the inherited scripted retirement and a large Three.js chunk warning. Visual checks sampled the M5 Hockenheim start. They do not certify all model and circuit combinations.
- After owner approval, begin M6 with a catalogue of verified model and layout combinations. Validate customer paint after a supplier change and test busy starts and pit stops in small batches before exposing more content. Keep the owner in charge of interface design.

## Approved M4 archive

M3 was approved. [PR #4](https://github.com/zPanda20/Motorsport-World/pull/4) merged into main at 06ade0881c20d4e98f7fb406bab73910061fbc46. Continue on dev/m4-careers. Stop for owner review before M5. Keep the M3 spectator slot independent of the career test.

## M4 review build

- [Pages](https://zpanda20.github.io/Motorsport-World/) serves the development branch after the workflow passes. The environment has a branch-specific rule. The [M3 link](https://zpanda20.github.io/Motorsport-World/?m3) continues the original IndexedDB slot, including unmarked watch links. M4 has a separate single slot with a confirmed reset. No dependency, asset or engine revision changes from M3.
- From a clean checkout follow README.md. Use npm ci, npm run content, npm run typecheck, npm test, npm run careers and npm run build. Run npm run dev and point npm run capture:m4 -- http://127.0.0.1:5173/ at the server with Google Chrome installed. The same workflow retains all three earlier Chrome checks.
- Start as BMW Works, Gipfel, BMW director or AI spectator. Confirm a plan before practice, then watch or simulate. Simulate weekend returns control at Fuji or Spa. Delegate rest of season commits empty plans for future rounds. The read-only report view changes no authority. See [contracts](CONTRACTS.md) for costs, supplier rules and save versions.
- src/world/career.ts resolves each decision and balance deterministically. src/world/season.ts replays plans and official race reports together. src/race/savedEvent.ts reconstructs fields by slot and revision for the two workers. src/view/career.ts is a temporary diagnostic panel. Race playback reuses the shared engine. The first 54-entry seat list, calendar and seeds are unchanged.
- Local evidence includes 43 tests, type checking, the production build, [headless comparisons](evidence/m4-roles.json) and Chrome captures in captures/m4-*. With the same seed, AI gave Gipfel support and Koch won. Backing Keller improved his qualifying lap from 98.483 to 98.200 seconds and his feature position from fourth to second. A director backing the works team put Keller first and Koch third. With Mazda and coaching, Koch qualified and finished second. The delegated director season ended at Spa with 60 units and feature checksum e533ead634067076.
- Browser checks cover all four starts, worker rejection of rival orders, protecting the M3 slot, reloads, reports, full manufacturer season and Mazda replay. Inspect m4-motion-0 through 2 for the #54 test livery. The independent review found an unaffordable request could incur a fee and unmarked legacy links could select the wrong slot. Both fixes were reviewed and retested.
- Limitations include one season, one local career at a time, trial budget values and fixed AI policy, temporary independent paint, dry single-seed race fixtures and inherited M3 retirement. Large bundle warning remains. Keep builds reproducible and owner-led UI replaceable.
- After approval only, start M5 with a reproducible season rollover and the engine market. Verify seat identities, driver contracts, supplier renewals and finances across reloads before expanding to the ten-season proof.

## Approved M3 archive

M2 approved. [PR #3](https://github.com/zPanda20/Motorsport-World/pull/3) merged at f2d2abe061ab4e204b08e0a00e2f414bc7bb88b9. M3 uses dev/m3-championship. Keep it separate from main until the owner reviews the season. M4 is out of scope.

## M3 review build

Use [Pages](https://zpanda20.github.io/Motorsport-World/) or follow the commands in README.md. On a clean checkout run npm ci, npm run content, npm run typecheck, npm test, npm run season and npm run build. Start npm run dev and use npm run capture:m3 -- http://127.0.0.1:5173/ with installed Chrome. The workflow on this branch builds for /Motorsport-World/ and runs each browser regression before deployment. The Pages environment allows this exact branch.

- Dependencies unchanged. CI Node 24.16.0, engine 0.5.0 at 28a273c41fa633c249c469722c37f4d1092e8f5c, Three 0.188.0, Vite 8.4.5, TypeScript 7.1.2, tsx 4.23.16 and Playwright 1.56.1. The 106 verified inputs now include Parc Fermé Fuji and Spa. Generated assets stay out of git.
- src/world/season.ts derives the field and standings from one versioned log. src/storage/season.ts guards one browser save against stale tabs. src/race/championship.ts is shared by the season worker, watched races and CLI. src/view/championship.ts contains temporary controls. The [contracts](CONTRACTS.md) detail provisional scoring, penalties, transfers, shared pit boxes, seeds and credits.
- Start with the 24-car Hockenheim test. Watch Heat A, return when saved, then simulate the rest. Replay A to check unchanged points. Start a 54-car season to replace the test. Simulate or watch each race. An interrupted race starts again from the last cut. Past races are reproducible from the same build and revision. A new season uses the same seeds.
- [Reference save](evidence/m3-season.json) contains 15 session reports. Each of three rounds has 54 entrants, 48 heat starters, 20 feature starters and 54 payments. Seeds start at 27. Feature winner times are 36:37.067, 35:33.600 and 35:19.883 over 22/22/16 laps. At 3× allow about 12 minutes plus time for the rest of the field. Checksums are 8ef1610c18b8e5c8, d9169896dcaa281e and e038b809c30a4e8a. Mia Koch wins with 147 points. P20/P21 tie on 17 and a seventh place decides it.
- Local checks include typecheck, 34 tests, build, Node replay of every cut with repeated events, Chrome 158 watched and replayed short heat a2b53b66a915ae8e and full season. The capture script compares the browser log against the Node reference, checks tables, cuts, requests and errors and writes captures/m3-*. Inspect the feature starts for orientation and contact. CI provides the clean install and final release gate.
- Review caught a scheduled service missed after a spin at Spa. Feature AI now retries before the last lap. BMW #3 went from 244.567 to 49.2 seconds behind. M2 live calls retain their exact lap. Also fixed the circuit label and rank lapped cars by distance first. Only the Spa feature changed in the reference.
- Limitations include one local save, no mid-session checkpoint, no cross-version migration, dry conditions, timed solo laps, a scripted retirement in Heat A of each round, equal car performance, temporary independent paint and provisional rewards. Validate balance over more seeds before adopting these rules. Vite warns about large chunks. Confirm rights before broader distribution.
- After owner approval only, M4 should start with BMW factory, independent and manufacturer decisions in the same saved world, with an authority check and a traceable budget or support consequence. Keep UI decisions with the owner.

## Approved M2 archive

M1 was approved and [PR #2](https://github.com/zPanda20/Motorsport-World/pull/2) merged into main at f289d1129ba42fa6f9eebc343921cd660841f58c. M2 lives on dev/m2-strategy.

## One race under management

[Pages](https://zpanda20.github.io/Motorsport-World/) now opens M3. Append ?m2 for the M2 trial. Keep ?m1 for the approved spectator test and ?m0 for the single Mazda. Before Start, select any works team or leave the field with the crews. The choice locks at launch. Set each driver's pace and one tyre change separately, or delegate either to the crew. Live changes apply at the first available simulation tick. Paused changes wait for resume.

Choose Lamborghini, set #63 Save, #64 Balanced, #65 Push and all three to Pit lap 1. Follow #65 at 1× from 1:55 through 2:25. The team shares a single box. On seed 27 the third car queues 3.15 s. The pit lane crosses the timing line, so the tower can show lap two during the first stop. Try returning #63 to AI pace and #65 to Save after the exit. The debrief shows the resulting lap times.

## M2 evidence and limitations

The [contract](CONTRACTS.md) describes the worker, temporary crew policy and compressed test wear. No dependency, asset or reference revision changed. From a clean checkout use Node 24.16.0 with npm 11.13.0 and installed Chrome. Run `npm ci`, `npm run content`, `npm run typecheck`, `npm test`, `npm run strategy`, `npm run build`, `npm run capture:m2`. Use `npm run dev` locally. The workflow retains its original filename and now targets only dev/m2-strategy. The Pages environment allows this branch. Leave the earlier development branches idle.

- [Comparison](evidence/m2-comparison.json) changes only Mazda #27's orders. Save without a stop finished first in 516.100 s with 31% tyre life. Push with a lap-two stop finished third in 519.633 s with 17% left. Push was 3.117 s quicker on lap one. The stop cost track position, with 34.8 s in the lane including 2.5 s of service. A separate solo run without degradation measured net loss of 14.133 s over two laps. The later laps include traffic. These times do not establish an optimal strategy.
- 22 automated tests passed. The unattended run finished all 12 cars, checksum `8ff2dc769f969d2b`. Tests reject rival and spectator orders, invalid laps and late cancellation. The shifted grid test checks stable identity. The shared-box test uses seed 1 for two waiting cars and 27 for an unrelated Peugeot which needed 0.35 s to release safely and never queued for Mazda. Neither test required ghosting through another car.
- [Chrome log](evidence/m2-browser.json) and [queue screenshot](evidence/m2-queue.png). The capture compares all classifications, commands, telemetry results and the checksum with a headless replay at the same accepted ticks. Real-time clicks can land on different ticks. Set PIT_CLIP=1 to also write captures/m2-pit.webm. Inspected the approach, queue, tyre service, exit sequence and results with no obvious wheel separation, reversed cars, flicker or clipping.
- Review revealed an invalid assertion about simultaneous waiting, index-based order IDs on reordered grids and repeated edits during pause. Split the arrival cases, validated the actual seat ID and coalesced pending selections per field. The capture changes two fields twice on pause and checks five accepted orders in all. The independent reviewer verified the fixes in round two.
- The 20-team check uses a synthetic allocation and release case. The stock apron cannot fit 20 full-size boxes. A synthetic longer apron accommodates the extra stalls. No scheduled stops in heat policy tests. No championship, extra track geometry or long-run balance work. Review queue cost, tyre choices and timing readability with the owner. Only after M2 approval, start M3 with the 24-entry weekend and idempotent result handling.

## Approved M1 archive

The owner approved M0. [PR #1](https://github.com/zPanda20/Motorsport-World/pull/1) merged at `4d9d36ced692feea6e92cdfbfa7881e69a2bdf13`. M1 was developed on `dev/m1-hockenheim`. Race implementation `9b5d152c8afc4d9e038f8f231631f3ed20153a64` in [PR #2](https://github.com/zPanda20/Motorsport-World/pull/2). The first Pages preview was at 1e99fa8. C1 m1.2 supersedes its physics and reference result.

## M1 slipstream revision

C1 m1.2 follows the owner's request for more passing after lap one on top of d9591f8. Kept the seed, grid, driver ratings, collision rules, grass and recovery unchanged. Compared the original 10% cap (17/0/0/0/0 confirmed passes by lap), a 12% cap alone (7/0/0/0/0) and 12% with quadratic lateral falloff (13/0/1/4/0). Picked the last because it sustains the tow as drivers pull alongside. The same three-metre width and braking cutoffs still apply. The new seed-27 run has eight contacts and no spins. Both grass tests now use controlled slides so they remain independent of race order.

The regression in tests/session.test.ts counts confirmed overtake events by move time against leader lap crossings. Other trial seeds 28, 29 and 30 produced 9, 1 and 1 later passes. A spin accounted for much of the first count. Keep this small sample in mind before further tuning.

## M1.1 physics history

Reused Parc Fermé grass, recovery and barrier definitions plus its tow curve. The engine already supported all three. Checked upstream engine 5d64fbd and Parc Fermé 13e6e62 against the pins. No dependency upgrade required. See [handling notes](CONTRACTS.md#c1-m12-handling).

Seed 27, same grid with the new runoff rules and tow hooks enabled versus disabled, reached field peaks of 295.2 versus 283.0 km/h. The highest actual tow was 8.9%. The initial C1 cap was 10%. These are single-run observations, including traffic and incidents. A separate forced spin travelled 10.9 m beyond the kerb without hitting a barrier. Independent source review found no blocking issues. Pinned the M0 checksum and tightened the stopped-car assertion.

## Run and review

[Pages race](https://zpanda20.github.io/Motorsport-World/) · [Actions](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml) · [Roadmap](ROADMAP.md) · [Contracts and source revisions](CONTRACTS.md)

Choose **Start race**. Select any timing row to follow, then **Auto TV** to return. Follow #63 at 1× from 4:00 to 4:10 on lap three for the pass on #15. On lap four follow #16 around 5:26 and #28 around 5:48. The grid waits for launch. Restart reloads this scenario. The owner leads UI design. Keep these HTML controls replaceable.

Use Node 22.13+ and installed Chrome. Tested on Windows with Node 24.16.0, npm 11.13.0, TypeScript 7.1.2, Vite 8.4.5, Three.js 0.188.0, Rapier compat 0.21.0, tsx 4.23.16, Playwright 1.56.1 and Chrome 158.0.8127.109. Shared engine v0.5.0 at `28a273c41fa633c249c469722c37f4d1092e8f5c` remains unpatched.

```sh
npm ci
npm run content
npm run typecheck
npm test
npm run sim
npm run race
npm run build
npm run capture
npm run capture:m0
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [localhost](http://127.0.0.1:5173/). See [README](../README.md) for the Pages base path and commands for an already running server. First setup downloads 51 pinned files and npm dependencies. The production browser uses same-origin assets. At M1 the workflow targeted dev/m1-hockenheim. Keep the previous branch idle. Check the latest Actions run and deployed revision before diagnosing an old build.

## Scope and implementation

- Fixed dry Hockenheim, five laps and twelve seats from four factory teams. Provisional fictional drivers, car numbers and ratings live in `src/race/grid.ts`. Each car uses its own Livery Garage variant with matching body, badge and number. The scene reuses Parc Fermé scenery and camera positions. No new assets in upstream projects.
- The worker uses the same `startSession` and C1 rules as the CLI. Physics runs at 60 Hz. Playback receives 30 Hz frames with bounded lookahead and interpolates them locally. Timing and car poses read the timeline. TV direction uses the engine live director, with chase fallback if an accelerated shot leaves camera range. No race commands, strategy, saves or career UI.
- The reference is [seed 27](evidence/m1race.json). All 12 finished all five laps. #14 Luc Garnier won in 8:18.617, #27 Mika Sato finished 0.700 s behind. Checksum `9925f6439d0b1d16` at tick 30,949 includes the engine cooldown. The result uses the full race.
- The [original Mazda viewer](https://zpanda20.github.io/Motorsport-World/?m0) remains available. M0 proof and archived captures are in [M0](M0.md) and [evidence](evidence/). The one-lap two-Mazda smoke remains at 6,662 ticks and `656ef5da21ba05cb`. M0 eligibility covers P48/P49 and 625 finisher combinations.

## Verification and open risks

[Local production browser log](evidence/m1-browser.json) · [Lap-three tow](evidence/m1-battle.png)

The first Linux Actions run passed the build and simulation tests, then missed a narrow time window during capture. At that point the slower software renderer had advanced to 19 s during the launch sequence. The harness now pauses via the actual controls at race-time checkpoints before reading pixels. Leave the browser race and checksum checks enabled.

- 15 automated tests passed including irregular worker batches versus headless. Chrome completed the race with camera, pause and speed changes. Every lap time, position, stable ID and checksum matched. Four models, four badges and twelve liveries loaded. `npm run capture` writes start, launch, follow-0 through follow-11, corner, tow and pass checks, eight consecutive battle frames, laps 2–5, results and m1-browser.json in captures/.
- Visual checks found a blank fixed shot on pause caused by zero time multiplied by infinite interpolation rate. Snap on zero delta, guard camera transforms and check screenshots for blank frames. A cold Vite start also reloaded mid-download. Include the director in dependency optimisation and distinguish dev URL modules from downloaded art.
- Independent review reproduced the classification and found a cropped start and misleading pre-line gap estimates. Widened the start shot and withheld gaps until crossing. Round two passed including all eight battle frames. No obvious reversed heading, wheel separation, flicker or stretched numbers in sampled views. The moving field uses engine road poses. Only the static Mazda test measures each wheel against rendered triangles.
- Passing still varies by lap. No passes were confirmed on laps two or five in this fixture. No broad balance or sustained frame-rate benchmark. Large WebGL and physics bundles trigger Vite size warnings. Verify rights before wider distribution.
