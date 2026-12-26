# Motorsport World

Single-player motorsport management and spectator simulation. Browser first, desktop later. **M0 is a compatibility proof.** Inspect Mazda Motorsports #27 at the Hockenheimring, then run the separate two-car race and championship capacity checks.

![Mazda #27 on the starting grid](docs/evidence/grid.png)

## GitHub Pages preview

[Open the public M0 diagnostic](https://zpanda20.github.io/Motorsport-World/) or inspect the [workflow runs](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml). Only pushes to `dev/m0-c1-integration` trigger this workflow. It verifies the content, types, tests and repeated simulation, builds with `npm run build -- --base /Motorsport-World/`, then checks that exact build in Chrome before deploying `dist/`. The race results appear in the Actions log. The website is the static orbit diagnostic.

## Launch the diagnostic

Use Node 22.13+ and npm. Tested on Windows with Node 24.16.0 and npm 11.13.0. From the repository root run

```sh
npm ci
npm run content
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173) in a WebGL 2 browser. On Windows PowerShell, use `npm.cmd` if script execution is disabled. Drag to orbit, scroll to zoom, choose a side or switch from the grid to Nordkurve. The car stays still. These controls are temporary.

First setup requires npm, GitHub codeload and raw.githubusercontent.com. Content preparation checks 32 pinned inputs, validates the GLB and computes a corner pose. Repeat after changing the sources, vehicle or handling. Verified inputs are cached locally. The built site needs no GitHub connection.

## Verify

| Command | Expected outcome |
| --- | --- |
| `npm run typecheck` | Check application, scripts and tests |
| `npm test` | Check the line, repeatability, failure guards, P48/P49 and all 625 heat cases |
| `npm run sim` | Two dry, one-lap runs with seed 27 and no commands. Both finish in 6,662 ticks with checksum `656ef5da21ba05cb` |
| `npm run build` | Build the browser proof in `dist/` |
| `npm run preview` | Serve the build at the printed URL |
| `npm run capture` | After building, run Playwright against the actual files in `dist/`. Requires installed Google Chrome. Writes PNGs and `browser.json` in `captures/` |
| `npm run capture -- http://127.0.0.1:5173` | Run the same checks against the running dev server |

Check the [visual evidence and handoff](docs/HANDOFF.md), [contracts and credits](docs/CONTRACTS.md), [M0 task](docs/M0.md), [game design](docs/GAME_DESIGN.md), [roadmap](docs/ROADMAP.md) and [working agreement](AGENTS.md). Await owner review before M1.
