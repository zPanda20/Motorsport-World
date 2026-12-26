# Motorsport World

[Test the M3 championship](https://zpanda20.github.io/Motorsport-World/) · [Approved M2 team race](https://zpanda20.github.io/Motorsport-World/?m2) · [Approved M1 spectator race](https://zpanda20.github.io/Motorsport-World/?m1)

## Spectator championship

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

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) in a WebGL 2 browser. In PowerShell use `npm.cmd` if script execution is disabled. Initial setup needs npm, GitHub codeload and raw.githubusercontent.com. Preparation verifies the inputs listed in content/sources.json, checks all 20 models, packs C1 lines for three circuits and computes the diagnostic corner pose. Repeat after changing the sources, vehicle or handling. Verified content is cached locally. All race assets ship with the built site.

## Verify

| Command | Expected outcome |
| --- | --- |
| `npm run typecheck` | Check the app, scripts, configuration and tests |
| `npm test` | Check the field, line, worker batches against headless, failure guards, P48/P49 and all 625 heat cases |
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

Pushes to `dev/m3-championship` run the [Pages workflow](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml). The workflow retains its original filename. It checks a clean install, source hashes, types, tests and both simulations. It builds with `--base /Motorsport-World/`, runs M1, M2 and M3 in Chrome against that build and deploys only after success. Leave the M0, M1 and M2 branches idle so their historical workflows cannot replace this preview.

Read the [handoff](docs/HANDOFF.md), [contracts and credits](docs/CONTRACTS.md), [game design](docs/GAME_DESIGN.md), [roadmap](docs/ROADMAP.md) and [working agreement](AGENTS.md). Await owner review before M3.
