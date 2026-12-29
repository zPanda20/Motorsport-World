# Motorsport World

[Try mixed traffic at Spa](https://zpanda20.github.io/Motorsport-World/?mixed=setup&track=spa) · [Race LMP900 and GT1 at Daytona](https://zpanda20.github.io/Motorsport-World/?mixed) · [Test LMP900](https://zpanda20.github.io/Motorsport-World/?lmp900) · [Try the two C1 competitions](https://zpanda20.github.io/Motorsport-World/?overlap) · [Test M6](https://zpanda20.github.io/Motorsport-World/?m6) · [Play M5](https://zpanda20.github.io/Motorsport-World/) · [Resume M4](https://zpanda20.github.io/Motorsport-World/?m4) · [Resume M3](https://zpanda20.github.io/Motorsport-World/?m3) · [Approved M2 team race](https://zpanda20.github.io/Motorsport-World/?m2) · [Approved M1 spectator race](https://zpanda20.github.io/Motorsport-World/?m1)

## GT1 overtaking and street starts

[Laguna Seca](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=laguna-seca&format=mixed&model=audi&gt=viper&size=40&laps=12&seed=27&control=auto) · [Surfers Paradise](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=surfers-paradise&format=mixed&model=audi&gt=viper&size=40&laps=12&seed=27&control=auto) · [Long Beach](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=long-beach&format=mixed&model=audi&gt=viper&size=40&laps=12&seed=27&control=auto) · [Surfers Paradise C1 works heat](https://zpanda20.github.io/Motorsport-World/?m6=race&track=surfers-paradise&format=works&model=lexus)

In a mixed race, choose **GT1** in the timing filter and press **Next class pass**. Press **Resume** to watch from six seconds before the move. For the C1 opening, follow #43 through the braking zone around 0:40.

## Racing checks for world development

Use Node 24.16.0 and Git with access to the pinned source repositories. From a fresh checkout run `npm ci`, `npm run content`, then `npm run check:racing`. This runs the type checker, automated suite, headless race, two C1 heats, mixed races and production build. No browser or saved career is required. The [Headless racing checks](.github/workflows/racing.yml) workflow runs for source and test changes in pull requests to main. It has read-only access and does not deploy. Once on the default branch it can also be run manually.

Run `npm run surfers` and `npm run tight` for the focused checks. After those commands, start `npm run dev` and in another terminal run `npm run capture:tight -- http://127.0.0.1:5173/` with Chrome installed. See [the handoff](docs/HANDOFF.md) for comparisons and the boundary between exhibitions and careers.

## C1 and LMP900 + GT1 on 33 road circuits

[Choose a C1 heat](https://zpanda20.github.io/Motorsport-World/?m6) · [Choose a mixed race](https://zpanda20.github.io/Motorsport-World/?mixed=setup)

Select a circuit and a pole car, then load the race. C1 offers 37 makes. Mixed trials have 10 makes in each class. Use **40 cars**, **12 laps** and **Automatic** for lapping traffic and incident response. The shorter 20-car races can finish before the two classes meet. The saved calendar stays separate.

After `npm ci` and `npm run content`, use `npm run c1-circuits` and `npm run mixed:circuits` for headless sweeps. Append `-- hockenheim mount-panorama` to check a subset. With the local server running, `npm run capture:circuits -- http://127.0.0.1:5173/ hockenheim mount-panorama` checks both starts in Chrome. Omit the circuit names to check all 33.

## Le Mans and race control

[Race 40 cars at Le Mans](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=le-mans&format=mixed&model=audi&gt=viper&seed=27&size=40&laps=12&control=auto) · [Run the five-lap flag demonstration](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=le-mans&format=mixed&model=audi&gt=viper&seed=27&size=40&laps=5&control=demo)

Choose **#1 Audi** in Timing and **Start race** in the demonstration. Look for the local yellow at 0:30 and full-course yellow at 1:00. At 1:30 choose **Follow safety car queue**. The safety car pulls away at 2:25. The field returns to green at 2:32 if the track is clear. Choose **Change trial** to switch circuits, field sizes or race control. Automatic responds to incidents. Green running only reproduces the comparison races without race control and uses the previous lapping margins.

With Node 24.16.0 run `npm ci`, `npm run content`, then `npm run dev`. Open `http://127.0.0.1:5173/?mixed=setup&track=le-mans`. Run `npm run le-mans` to check both grid sizes, `npm run control` for a deterministic demonstration and then `npm run capture:control` with the dev server and Chrome available.

## 40-car overtaking

[Race 40 cars at Daytona](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=daytona&seed=51&format=mixed&model=audi&gt=viper&size=40&laps=12) or [try Spa](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=spa&seed=51&format=mixed&model=audi&gt=viper&size=40&laps=12). Choose **LMP900** or **GT1** in Timing, then **Next class pass** and **Resume**. For a repeatable check at Daytona on seed 51, select Green running only. Pause near 14:00 and choose LMP900, Next class pass and Resume to follow #5.

## Daytona · Traffic through the infield

[Open the 20-car Daytona race on seed 51](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=daytona&seed=51&format=mixed&model=audi&gt=viper&size=20&laps=12). Select **#13 Chrysler** in the timing list, choose **1×** and start the race. Watch the two prototypes change direction around 21 seconds. For denser traffic try [40 cars on seed 83](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=daytona&seed=83&format=mixed&model=audi&gt=viper&size=40&laps=12).

## Spa and Daytona · Same-class passes

[Start Spa](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=spa&seed=27&format=mixed&model=audi&gt=viper&size=20&laps=12) and select **LMP900** in Timing, or [start Daytona](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=daytona&seed=27&format=mixed&model=audi&gt=viper&size=20&laps=12) and select **GT1**. Choose **Next class pass**, then **Resume** to follow the attacker from six seconds before the pass. **Overall** finds passes from either class. The control skips the opening lap and passes near recorded incidents. It simulates ahead and may take a few moments.

## Spa and Daytona · Lapping traffic

[Open Spa on the grid](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=spa&seed=27&format=mixed&model=audi&gt=viper&size=20&laps=12). Press **Jump to first blue flag**, then **Resume** to follow the approaching prototype at 1×. The simulation runs every tick up to the catch, so the jump takes a little time. You can cancel it and resume at the original position.

Use **Change trial** to try seeds 27, 51 and 83 or the 40-car grid. A seed repeats the same race with the same field and poles. The counts show distinct GT1 drivers flagged, completed lapping moves, and contacts and spins involving both classes. The jump is available on 12-lap runs. Spa performance is provisional.

The prototype now sets up a passing lane before it reaches a GT1. Watch the gap through braking and the return to the racing line. For a busier example try [40 cars at Daytona](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=daytona&seed=27&format=mixed&model=audi&gt=viper&size=40&laps=12).

Use `npm run traffic -- --dense` to compare six 20-car races and six 40-car races in green running against PR #13, #14 and #15. The original eight starts also retain the PR #11 contact and PR #12 overtaking checks. Use `npm run traffic` to compare just the six 20-car runs and `npm run capture:traffic -- http://127.0.0.1:5173/` with the dev server running for Chrome verification.

## Daytona road course · Multi-class trial

[Open the 12-lap grid](https://zpanda20.github.io/Motorsport-World/?mixed=race&track=daytona&format=mixed&model=audi&gt=viper&size=20&laps=12) and press **Start race**. At 30×, slow down as the leader starts lap 9. Select **Blue flag** when it lights up to follow the approaching prototype. **Timing** switches between overall, LMP900 and GT1. Each class shows its leader and fastest lap. Select any driver for the last lap. Class gaps marked ≈ are estimates. **Change trial** lets you pick both pole cars, 20 or 40 starters and five or twelve laps. A short race can finish before the classes meet.

Use Node 24.16.0, `npm ci`, `npm run content`, then `npm run dev`. Open `http://127.0.0.1:5173/?mixed`. Run `npm run daytona` to measure 120 solo flying laps and check both race sizes. With the server running, use `npm run capture:daytona -- http://127.0.0.1:5173/` for Chrome verification. Dry exhibition only. No career progress or points.

## LMP900 · Five-lap prototype trial

[Start at Le Mans](https://zpanda20.github.io/Motorsport-World/?lmp900=race&track=le-mans&model=audi&format=lmp900) and press **Start race**, or open **LMP900 race trial** to choose the circuit and pole car. All ten models race with two cars per team. Click any driver to follow, use Escape for Auto TV and Shift+Space to pause. **Change trial** returns to the selected grid. The race uses dry settings and no scheduled stops, with no effect on career saves.

Run `npm run content` after updating, then `npm run dev` and open `http://127.0.0.1:5173/?lmp900`. Use `npm run lmp900` to compare watched and headless results. Run `npm run capture:lmp900 -- http://127.0.0.1:5173/` for Chrome checks. The standalone trial uses the same Daytona pace settings as the mixed field.

## After M6 · Overlapping C1 races

Open **Two C1 competitions** or visit `?overlap`. Assign the Mazda engineer to one competition or neither. Confirm, then watch either circuit with **Start race** or choose **Delegate both**. While watching, check the other circuit’s lap, leader and Mazda positions above the clock. Use **Both competitions** after the finish to see both tables and the shared budget. Replay either result without charging again. Round two swaps the circuits.

This two-round trial has its own local save. Closing a race before it finishes keeps the confirmed engineer assignment and restarts both races next time. Reset affects only this trial. Costs and the preparation benefit are provisional.

Use `npm run overlap` for a headless comparison and `npm run capture:overlap -- http://127.0.0.1:5173/` with Chrome and the development server running for the save, replay and visual checks.

## M6 · Catalogue trial

[Choose a car and circuit](https://zpanda20.github.io/Motorsport-World/?m6) or [try the shared pit test](https://zpanda20.github.io/Motorsport-World/?m6=race&track=hockenheim&model=lexus&format=pit). Choose **Load race** and **Start race**. Change trial returns to the last selection. The five-lap dry races use seed 27 and leave career saves alone.

- **Works heat** puts the selected make on pole and fields three factory cars for each of eight makes. Start with Lexus to see Subaru, Volkswagen and Hyundai alongside it.
- **Independent heat** fields twelve two-car teams. **Split strategies** and **Shared pit test** mix 12 works and eight independent cars. The pit test calls all 20 in on lap two.
- Select a row to follow a car. In timing, use the arrow keys, Home or End and Enter. Escape returns to Auto TV. Shift+Space starts or pauses. The gap button switches to intervals. The battle button follows a chasing car within a second. Reduced motion starts in chase view at 1×.
- In the multi-year career, choose any of the 37 makes when negotiating a new supply deal as Gipfel. Factory and independent principals can choose a feature strategy per seat before practice. Leave it to the crew to keep existing behaviour.

See the [model and circuit checks](docs/CATALOGUE.md) for the 33 road layouts, exclusions and coverage. The saved championship keeps its three-round calendar.

## M5 · Year two

Choose a job and finance preset, then **Start year one**. To try the market immediately, leave finance on medium and choose **Start at first off-season**. The shortcut loads the [15 delegated session reports](docs/evidence/m5-opening.json) from seed 27. Both starts use a new browser save, separate from M3 and M4.

1. As Gipfel, choose a project and **Open off-season**. Compare BMW renewal with a switch to Mazda. Select a supplier and **Resolve this phase**. Try Arc oil, then reload the tab. Inspect **Contracts and budgets** and **Market news**.
2. Advance to renewals to send a one-year offer, or **Delegate rest of off-season**. A selected instruction must be resolved or cleared first. Next year starts at Hockenheim with a new grid, fresh standings and last year's champions under **Staff, engineering and champions**.
3. **Confirm weekend**, simulate practice and qualifying, then watch Heat A. To test a promotion or change of employer, start another off-season and choose a new job. As BMW director, step through suppliers and partners. Exclude #1 from factory placement to send Koch to #2 in the reference winter.
4. The game saves after each completed session, commitment and market phase. **New career** asks before replacing the M5 slot. Earlier seasons retain standings and closing funds. Replays are available for the active season.

The provisional three-round calendar, prices, roles and market rules are in [CONTRACTS.md](docs/CONTRACTS.md). Independent paint follows the team across supplier changes.

## M4 · The BMW weekend

Select a role on the same 54-entry calendar. Each start uses the same drivers, seeds and circuits. One M4 save lives in this browser. **Change career** asks before replacing it. The M3 championship has its own slot.

| Role | Try this before Hockenheim |
| --- | --- |
| Factory principal | Back #1 Keller for 80, run the split plans free, or request the works package for 40 |
| Independent principal | Choose BMW for 360 with eligibility for BMW support, or Mazda for 180. Consider spending 100 on coaching |
| Manufacturer director | Allocate one package to BMW Works or Gipfel for 120. The 300-unit reserve covers two weekends. Keep funds now to spend at Spa |
| Spectator | Accept all AI decisions for the same career simulation |

Inspect the preview and **Decision notes**, then **Confirm weekend**. Your plan locks before practice. **Simulate weekend** stops before the next commitment. To watch, simulate practice and qualifying separately and choose **Watch Heat A**. **Delegate rest of season** lets AI handle later weekends. An interrupted session restarts from the last save. The read-only report selector changes whose results you see without granting control.

Compare [four reference runs](docs/evidence/m4-roles.json). In the seeded Hockenheim feature, Keller finishes fourth under AI, second with personal backing, and wins with BMW support for the works team. These are test outcomes, not guaranteed effects for other choices. Supplier contracts last all three rounds. Prices and bonuses are provisional. No off-season runs in M4.

## M3 · Spectator championship

Start with **New 24-car test** for one shortened Hockenheim weekend, or use the default **54-car season** for Hockenheim, Fuji and Spa. Replacing a season clears its results. Progress saves in this browser after each session. Reloading during a race returns to the last completed session.

1. Select **Simulate Practice**, then **Simulate Timed qualifying**. Check P48 and P49 in the full field.
2. Select **Watch Heat A**, then **Start race**. Choose a driver, use Auto TV or adjust speed. Return via **Championship** once the save is confirmed. Simulate or watch Heat B and the feature the same way.
3. Alternatively choose **Simulate rest of season**. Stop after any session. Select an earlier round and race for **Replay**. Replays check the original result and leave the save untouched.
4. Inspect weekend results, points and trial prizes for every entrant. Select Drivers, Teams, Manufacturers or Independents to compare completed rounds. Check the 17-point tie at P20/P21 in the [reference season](docs/evidence/m3-season.json).

The UI is temporary. AI crews run all cars. Heat A includes a seeded test retirement. Independent liveries, points, prize units, pit plans and distances are provisional.

## Earlier race tests

Three cars each from Mazda Motorsports, Peugeot Sport, Lamborghini Squadra Corse and Volvo Motorsport race five dry laps at Hockenheim. The grid, fictional drivers and ratings are provisional. The owner leads UI design. These are temporary test controls.

- Before launch, select one team or leave **Spectate** selected. Set Save, Balanced or Push for each driver. Choose a pit lap from 1 to 4 or stay out. AI handles every unset field.
- You can change plans live or pause to issue orders for resume. Select AI pace or AI stop to delegate again. The pit call closes about 500 m before the lane splits. Each car can change tyres once in this trial.
- Try Lamborghini with #63 Save, #64 Balanced and #65 Push. Call all three in on lap one. Follow #65 from 1:55 to 2:25 for the [shared pit box](docs/evidence/m2-queue.png). The debrief shows tyre life, pit lane time, queuing, service and lap times.
- Select **Start race**. The field waits briefly on the grid before launch.
- Select a driver to follow that car. **Auto TV** returns to the live director.
- Pause, resume or choose 1×, 3×, 6×, 12× or 30×. Live gaps are seconds behind the leader after crossing the line. Final positions show total times.
- In the archived M1 race, follow #63 Nina Riva at 1× around 4:00 on lap three. Look for **Tow** on the straight and the pass for fourth at 4:07.5. On lap four follow #28 Hugo Reed at 5:40–5:50.
- **Restart** reloads the same seed. [Inspect the original M0 Mazda](https://zpanda20.github.io/Motorsport-World/?m0) separately.

## Run locally

Use Node 22.13+ and npm. CI uses Node 24.16.0. From the repository root run

```sh
npm ci
npm run content
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) in a WebGL 2 browser. In PowerShell use `npm.cmd` if script execution is disabled. Initial setup needs npm, GitHub codeload and raw.githubusercontent.com. Preparation verifies the inputs listed in content/sources.json, checks all 37 models, packs C1 lines for 33 circuits and computes the diagnostic corner pose. Repeat after changing the sources, vehicle or handling. Verified content is cached locally. For bulk downloads use `npm run content -- --git` with Git installed. Actions uses this path automatically. All race assets ship with the built site.

## Verify

| Command | Expected outcome |
| --- | --- |
| `npm run typecheck` | Check the app, scripts, configuration and tests |
| `npm test` | Check the field, line, worker batches against headless, failure guards, P48/P49 and all 625 heat cases |
| `npm run catalogue` | Simulate all 33 pit tests and three more Hockenheim grids. Write captures/m6-races.json |
| `npm run matrix -- http://127.0.0.1:5173/` | With the dev server running, render 37 models per layout in Chrome. Save grid photos and captures/m6-matrix.json |
| `npm run capture:m6 -- http://127.0.0.1:5173/` | Test the chooser, camera controls, pit race, winter supplier and feature plans in Chrome |
| `npm run decade` | Simulate ten seasons and compare each reloaded winter with uninterrupted play. Writes the opening reports and [decade summary](docs/evidence/m5-decade.json) under `captures/` |
| `npm run capture:m5 -- http://127.0.0.1:5173/` | Check the browser save, appointments, supplier, partner, offer, year-two grid and watched heat. Writes frames and a browser log under `captures/` |
| `npm run careers` | Play the Hockenheim cases and delegate the director's remaining season. Add `-- --full` for all four complete seasons |
| `npm run capture:m4 -- http://127.0.0.1:5173/` | Exercise the four starts in Chrome, reject unauthorized requests in the worker, reload plans, compare results with Node and inspect the Mazda replay |
| `npm run season -- --small` | Short 24-entry weekend with reloads and duplicate delivery checks |
| `npm run season` | All 15 sessions with fresh lines. Outputs the save JSON and reports per-session timings on stderr |
| `npm run capture:m3 -- http://127.0.0.1:5173/` | Run Chrome against the local server. Check the short weekend and its replay, compare the full season with the reference and capture all three starts. Add `--quick` to run only the short weekend |
| `npm run strategy` | Compare Mazda #27 saving without a stop against pushing with a lap-two stop on seed 27 |
| `npm run capture:m2` | After a root build, check a three-car queue, live changes, delegation and the full replay in Chrome. Optionally set PIT_CLIP=1 to record the stop |
| `npm run race` | M1, five laps, seed 27, 30,949 ticks, checksum `9925f6439d0b1d16` and [12 results](docs/evidence/m1race.json) |
| `npm run sim` | Repeat the M0 smoke race, checksum `656ef5da21ba05cb` |
| `npm run build` | Build the browser app in `dist/` |
| `npm run preview` | Serve the build at the printed URL |
| `npm run capture` | After a root build, run Chrome on the M1 build path, exercise all follow views, TV, pause and speed, and compare the entire classification. Writes PNGs and `m1-browser.json` under `captures/` |
| `npm run capture -- http://127.0.0.1:5173/` | Check a running server instead. The capture scripts require Google Chrome |
| `npm run capture:m0` | Run the Mazda orbit and wheel checks after a root build |

## Pages deployment

Pushes to `dev/m6-catalogue` run the [Pages workflow](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml). The workflow retains its original filename. It checks a clean install, source hashes, types, tests and both simulations. It builds with `--base /Motorsport-World/`, runs M1 through M6 in Chrome against that build and deploys only after success. Leave the M0 through M5 branches idle so their historical workflows cannot replace this preview.

Read the [handoff](docs/HANDOFF.md), [contracts and credits](docs/CONTRACTS.md), [game design](docs/GAME_DESIGN.md), [roadmap](docs/ROADMAP.md) and [working agreement](AGENTS.md). Await owner approval before merging M6.
