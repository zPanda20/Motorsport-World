# Motorsport World • M0 owner review

Branch `dev/m0-c1-integration` from `ed446a45680b4d05d45a6e375c804d69af1418a5`. Implementation commit `fde8cc8894e2c45e505a62323aba9fe53a0288ce`, tree `dca4cd337a364022c25792c3ae46fcaaf48040be`. The following commit adds documentation and evidence only. **Stop here until the owner approves.** No M1 work or merge.

## GitHub Pages preview

[Open the public M0 diagnostic](https://zpanda20.github.io/Motorsport-World/) or inspect the [workflow runs](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml). Only pushes to `dev/m0-c1-integration` trigger this workflow. It verifies the content, types, tests and repeated simulation, builds with `npm run build -- --base /Motorsport-World/`, then checks that exact build in Chrome before deploying `dist/`. The race results appear in the Actions log. The website is the static orbit diagnostic.

## Resume and reproduce

Read [M0](M0.md), [contracts and credits](CONTRACTS.md) and the [input manifest](../content/sources.json). Tested on Windows with Node 24.16.0, npm 11.13.0, TypeScript 7.1.2, Vite 8.4.5, Three.js 0.188.0, Rapier compat 0.21.0, tsx 4.23.16, Playwright 1.56.1 and Chrome 158.0.8127.109. Use Node 22.13+.

```sh
npm ci
npm run content
npm run typecheck
npm test
npm run sim
npm run build
npm run capture
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the diagnostic](http://127.0.0.1:5173). Use Left, Right, Front ¾, Rear ¾, drag and zoom. Switch to Nordkurve for the corner. Use `npm run capture -- http://127.0.0.1:5173` from a second terminal for a live server check. Chrome is needed for the capture command. Initial install and preparation require internet. Browser runtime is local.

## Results

- A separate clean worktree passed locked installation, 32 source checks, GLB measurements, typecheck, [10/10 tests](evidence/tests.txt), production build, CLI and browser captures. Vite warns about the main JS chunk at 786 kB minified, 219 kB gzip. No engine patch needed.
- Seed 27, one dry lap, two entries, no commands. [Both v0.5.0 runs](evidence/v05.json) took 6,662 ticks at 60 Hz. Checksums `656ef5da21ba05cb` and `656ef5da21ba05cb`. P1 m0-mazda-27 in 103.800 s, P2 m0-mazda-28 in 104.516667 s. Both finished without penalty. The simulation tick count also includes time outside the measured lap.
- Compared the same fixture and Chrome captures in an isolated install of [v0.4.0](https://github.com/zPanda20/race-manager-3d-engine/tree/c001356c251fe701ada4a5c77cbf9ba813097a69), the tag used by Garage and Parc Fermé. [Both older runs](evidence/v04.json) match except for the version label. Grid, sides, rear and corner PNGs match exactly. Of 15 images, 13 matched byte for byte. Six pixels in orbit frame 6 and one roof pixel differed by one channel level at most. Chose v0.5.0 for compatibility with the current contract. Its optional risk multiplier defaults to 1 and the separate market is unused.
- Eligibility checked all 625 pairs from 0 to 24 finishers. P48 advanced, P49 missed, odd/even heats were disjoint. All fields contained exactly min(20, A+B) unique official finishers. Checked penalties before cuts, P11 onward in order, classified retirements, DSQ, DNS and an empty field. The 54 IDs are a capacity fixture only.

## Browser and independent QA

[Grid](evidence/grid.png) · [Left](evidence/left.png) · [Right](evidence/right.png) · [Nordkurve](evidence/nordkurve.png) · [Eight consecutive orbit frames, row order](evidence/orbit.png) · [Browser log](evidence/browser.json)

- Verified the Vite dev server in Chrome and checked the production bundle through Playwright file routing. Separate sandbox processes initially timed out on loopback. Starting Chrome and Vite in one session succeeded. All required model, badge and paint requests returned 200, no console errors or failed requests.
- Compared Mazda Motorsports variant 1 with Garage's factory side reference. Orange/green panels, white stitching, wing markings, both badges, readable #27 on both doors and roof aligned with the source. No visible flicker, stretching, reversed heading or levitation in the captured poses. The final orbit frame matched the stationary hold. Full-resolution sequence, rear and roof regenerate in captures/.
- Initial grid gaps up to 5.4 mm came from the analytical road and triangle mesh differing. Adjusted hubs to the mesh, verified zero residual at displayed precision on all four wheels at both sites, and raised hemisphere lighting for the shaded side. Independent review round 1 found the splitter cropped on high camera angles. Widened vertical field of view as the camera rises and repeated checks. Round 2 passed with the whole car visible.

## Limits and next decision

The owner leads UI design. Only the diagnostic view exists. No moving race broadcast, strategy, championship persistence or performance target has been verified. The dry handling is provisional. Confirm redistribution rights before broader release. Keep the 12 pit boxes distinct from the 24 grid places. Up to 20 teams could reach the feature, so M2 must test queues and safe release. No decision yet on zero-finisher policy, points or prizes.

After approval only, start M1 with an identity and asset check for three seats each at Mazda, Peugeot, Lamborghini and Volvo. Then verify the 12-car five-lap dry Hockenheim race with identical watched and headless classifications and checksums across camera, pause and speed changes.
