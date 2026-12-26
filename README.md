# Motorsport World

[Manage a team on GitHub Pages](https://zpanda20.github.io/Motorsport-World/) · [Approved M1 spectator race](https://zpanda20.github.io/Motorsport-World/?m1)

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

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) in a WebGL 2 browser. In PowerShell use `npm.cmd` if script execution is disabled. Initial setup needs npm, GitHub codeload and raw.githubusercontent.com. Preparation verifies 51 inputs, checks each model and computes the diagnostic corner pose. Repeat after changing the sources, vehicle or handling. Verified content is cached locally. All race assets ship with the built site.

## Verify

| Command | Expected outcome |
| --- | --- |
| `npm run typecheck` | Check the app, scripts, configuration and tests |
| `npm test` | Check the field, line, worker batches against headless, failure guards, P48/P49 and all 625 heat cases |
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

Pushes to `dev/m2-strategy` run the [Pages workflow](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml). The workflow retains its original filename. It checks a clean install, source hashes, types, tests and both simulations. It builds with `--base /Motorsport-World/`, runs M1 and M2 in Chrome against that build and deploys only after success. Leave the M0 and M1 branches idle so their historical workflows cannot replace this preview.

Read the [handoff](docs/HANDOFF.md), [contracts and credits](docs/CONTRACTS.md), [game design](docs/GAME_DESIGN.md), [roadmap](docs/ROADMAP.md) and [working agreement](AGENTS.md). Await owner review before M3.
