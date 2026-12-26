# Motorsport World

[Watch the M1 race on GitHub Pages](https://zpanda20.github.io/Motorsport-World/)

Three cars each from Mazda Motorsports, Peugeot Sport, Lamborghini Squadra Corse and Volvo Motorsport race five dry laps at Hockenheim. The grid, fictional drivers and ratings are provisional. The owner leads UI design. These are temporary test controls.

- Select **Start race**. The field waits briefly on the grid before launch.
- Select a driver to follow that car. **Auto TV** returns to the live director.
- Pause, resume or choose 1×, 3×, 6×, 12× or 30×. Live gaps are seconds behind the leader after crossing the line. Final positions show total times.
- Follow #63 Nina Riva at 1× around 4:00 on lap three. Look for **Tow** on the straight and the pass for fourth at 4:07.5. On lap four follow #28 Hugo Reed at 5:40–5:50.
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
| `npm run race` | Five laps, seed 27, 30,949 ticks, checksum `9925f6439d0b1d16` and [12 results](docs/evidence/m1race.json) |
| `npm run sim` | Repeat the M0 smoke race, checksum `656ef5da21ba05cb` |
| `npm run build` | Build the browser app in `dist/` |
| `npm run preview` | Serve the build at the printed URL |
| `npm run capture` | After a root build, run Chrome on the build, exercise all follow views, TV, pause and speed, and compare the entire classification. Writes PNGs and `m1-browser.json` under `captures/` |
| `npm run capture -- http://127.0.0.1:5173/` | Check a running server instead. The capture scripts require Google Chrome |
| `npm run capture:m0` | Run the Mazda orbit and wheel checks after a root build |

## Pages deployment

Pushes to `dev/m1-hockenheim` run the [Pages workflow](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml). The workflow retains its original filename. It checks a clean install, source hashes, types, tests and both simulations. It builds with `--base /Motorsport-World/`, runs the full race in Chrome against that build and deploys only after success. Leave the old M0 branch unchanged so its historical workflow cannot replace this preview.

Read the [handoff](docs/HANDOFF.md), [contracts and credits](docs/CONTRACTS.md), [game design](docs/GAME_DESIGN.md), [roadmap](docs/ROADMAP.md) and [working agreement](AGENTS.md). Await owner review before M2.
