# Motorsport World • M1 owner review

The owner approved M0. [PR #1](https://github.com/zPanda20/Motorsport-World/pull/1) merged at `4d9d36ced692feea6e92cdfbfa7881e69a2bdf13`. M1 is isolated on `dev/m1-hockenheim`. Race implementation `9b5d152c8afc4d9e038f8f231631f3ed20153a64` in [PR #2](https://github.com/zPanda20/Motorsport-World/pull/2). The first Pages preview was at 1e99fa8. C1 m1.1 supersedes its physics and reference result. Leave M1 unmerged until reviewed. Do not begin M2 yet.

## M1 physics revision

Reused Parc Fermé grass, recovery and barrier definitions plus its tow curve. The engine already supported all three. Checked upstream engine 5d64fbd and Parc Fermé 13e6e62 against the pins. No dependency upgrade required. See [handling notes](CONTRACTS.md#c1-m11-handling).

Seed 27, same grid with the new runoff rules and tow hooks enabled versus disabled, reached field peaks of 295.2 versus 283.0 km/h. The highest actual tow was 8.9%. The provisional C1 cap is 10%. These are single-run observations, including traffic and incidents. A separate forced spin travelled 10.9 m beyond the kerb without hitting a barrier. Independent source review found no blocking issues. Pinned the M0 checksum and tightened the stopped-car assertion.

## Run and review

[Pages race](https://zpanda20.github.io/Motorsport-World/) · [Actions](https://github.com/zPanda20/Motorsport-World/actions/workflows/m0-pages.yml) · [Roadmap](ROADMAP.md) · [Contracts and source revisions](CONTRACTS.md)

Choose **Start race**. Select any timing row to follow, then **Auto TV** to return. Follow #42 at 1× around 0:24–0:36 on lap one. Contact at 24.40 s, off at 25.80, tyre wall at 26.98, stationary at 28 and back on the road at 35.22. Switch to #14 at 40 s to check the tow. The grid waits for launch. Restart reloads this scenario. The owner leads UI design. Keep these HTML controls replaceable.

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

Open [localhost](http://127.0.0.1:5173/). See [README](../README.md) for the Pages base path and commands for an already running server. First setup downloads 51 pinned files and npm dependencies. The production browser uses same-origin assets. The existing workflow filename now targets M1. GitHub's github-pages environment allows main, the original M0 branch and this exact branch. Keep the previous branch idle. Check the latest Actions run and deployed revision before diagnosing an old build.

## Scope and implementation

- Fixed dry Hockenheim, five laps and twelve seats from four factory teams. Provisional fictional drivers, car numbers and ratings live in `src/race/grid.ts`. Each car uses its own Livery Garage variant with matching body, badge and number. The scene reuses Parc Fermé scenery and camera positions. No new assets in upstream projects.
- The worker uses the same `startSession` and C1 rules as the CLI. Physics runs at 60 Hz. Playback receives 30 Hz frames with bounded lookahead and interpolates them locally. Timing and car poses read the timeline. TV direction uses the engine live director, with chase fallback if an accelerated shot leaves camera range. No race commands, strategy, saves or career UI.
- The reference is [seed 27](evidence/m1race.json). All 12 finished all five laps. #27 Mika Sato won in 8:19.267, #63 Nina Riva finished 0.467 s behind. Checksum `54bf18a079699755` at tick 31,156 includes the engine cooldown. The result uses the full race.
- The [original Mazda viewer](https://zpanda20.github.io/Motorsport-World/?m0) remains available. M0 proof and archived captures are in [M0](M0.md) and [evidence](evidence/). The one-lap two-Mazda smoke remains at 6,662 ticks and `656ef5da21ba05cb`. M0 eligibility covers P48/P49 and 625 finisher combinations.

## Verification and open risks

[Local production browser log](evidence/m1-browser.json) · [Lap-one battle](evidence/m1-battle.png)

The first Linux Actions run passed the build and simulation tests, then missed a narrow time window during capture. At that point the slower software renderer had advanced to 19 s during the launch sequence. The harness now pauses via the actual controls at race-time checkpoints before reading pixels. Leave the browser race and checksum checks enabled.

- 15 automated tests passed including irregular worker batches versus headless. Chrome completed the race with camera, pause and speed changes. Every lap time, position, stable ID and checksum matched. Four models, four badges and twelve liveries loaded. `npm run capture` writes start, launch, follow-0 through follow-11, corner, spin and tow checks, eight consecutive battle frames, laps 2–5, results and m1-browser.json in captures/.
- Visual checks found a blank fixed shot on pause caused by zero time multiplied by infinite interpolation rate. Snap on zero delta, guard camera transforms and check screenshots for blank frames. A cold Vite start also reloaded mid-download. Include the director in dependency optimisation and distinguish dev URL modules from downloaded art.
- Independent review reproduced the classification and found a cropped start and misleading pre-line gap estimates. Widened the start shot and withheld gaps until crossing. Round two passed including all eight battle frames. No obvious reversed heading, wheel separation, flicker or stretched numbers in sampled views. The moving field uses engine road poses. Only the static Mazda test measures each wheel against rendered triangles.
- The field settles early. All 17 recorded passes were on lap one, several due to one spin. Check race interest before tuning. No multi-seed balance or sustained frame-rate benchmark. Large WebGL and physics bundles trigger Vite size warnings. Verify rights before wider distribution.
- Next decision belongs to the owner. If the race reads clearly and M1 is approved, scope M2 to one team's pace and tyre-stop choices. Test three teammates queueing with twelve boxes and reject rival orders. Leave unrelated management and season work for later.
