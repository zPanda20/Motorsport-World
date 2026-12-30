# VoltX in Motorsport World

VoltX stays its own game (`zPanda20/VoltX`). Motorsport World runs its calendar, contracts and money, and uses VoltX's own rules, qualifying and race screen for the racing. Nothing of VoltX is copied into this repository.

## What is pinned

`content/sources.json` names one VoltX commit (`revisions.voltx`) and the sha256 of each of its 252 files that are used: `rules/`, `config/street.json`, `shared/`, `liveries/`, `data/`, `tracks/`, `src/race/`, `src/play/`, `src/season/`, the car models and `docs/tracks.md`. `npm run content` fetches them into `content/generated/voltx/`, unchanged: VoltX and this game run the same engine version.

To move to a newer VoltX: `npx tsx scripts/pinVoltx.ts ../voltx <commit>`, then `npm run content`, `node --import tsx --test tests/voltx.test.ts` and `npm run capture:voltx`. If VoltX's rules version changed, the reference checksum in the test changes with it: take the new one from VoltX's handover.

The pinned commit is on VoltX's branch `claude/project-thread-nqhgwn`, not yet on its `main`. It adds `src/race/hosted.ts` and a hosted mode to `src/race/main.ts`; no rule changed, and VoltX's own 225 tests pass.

## The parts (`src/series/voltx/`)

| File | What |
|---|---|
| `field.ts` | VoltX's 12 teams and 34 drivers, written out of its `data/`. A test compares it with the pinned files. |
| `data.ts` | `VOLTX_DATA`: the 15 layouts of its 14 circuits, a car model for each powertrain make, its points table and the series with its two rule cycles. The foundation's data takes these. |
| `module.ts` | Opens the series (teams, cars, drivers, contracts, through `universe/build.ts`) and puts the cycle's rules into each race's setup. |
| `event.ts` | A race setup of the world as a VoltX weekend, and VoltX's result as the world's. |
| `runner.ts` | A weekend without a picture: VoltX's own qualifying, then the race, with the player's orders. |
| `screen.ts`, `page.ts`, `voltx-race.html` | VoltX's race screen in a frame. It gets the weekend, and gives back the result and the orders that were made. |
| `sample.ts` | A world with only VoltX in it, for the test and the browser check. |

- A team is found by `externalIds.voltx` on the organisation (`aurelle` is Renault Racing). VoltX takes colours, chassis and painted liveries from it. An organisation with a VoltX team's name becomes that team.
- VoltX always qualifies by itself: groups, then a shootout. `RaceSetup.grid` is not used.
- Rule cycles: `voltx-car-swap` (the first years), then `voltx-attack-mode` from 2017 to 2019, by save. Yellows, safety car and tire wear are always on. Weather: damp is showers, wet is wet.
- A watched weekend gives the same result as the same weekend without a picture with the same orders. `npm run capture:voltx` checks that in a browser (here with `CHROMIUM=/opt/pw-browsers/chromium`).
- Reference race (seed 1001, 5 laps, Hong Kong, car swaps): checksum `8c888b4e24fdf1bc`, as in VoltX's handover.

## Credits

The circuits' credits are in VoltX's `docs/tracks.md` (pinned) and in each track file, and VoltX's race screen shows them as it does in VoltX. A credits screen of Motorsport World should list them from there.

## Open

- **The racing with the world's drivers.** VoltX was tuned for drivers with pace 78 to 85. The world gives VoltX's 34 drivers their own pace, and makes the other ratings itself. Measure again once the world runs whole seasons.
- Replays: not built. A result keeps the seed, the grid and every order, which is all a replay needs.
