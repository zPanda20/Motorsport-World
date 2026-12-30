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

## The racing with the world's drivers

VoltX was tuned for drivers with pace 78 to 85. `npx tsx scripts/voltxDrama.ts` takes a VoltX race out of a real world and races it with other seeds, beside the same race with VoltX's own ratings. Measured on 2026-12-30, 20 laps, background races:

| Circuit, world seed | Ratings | Pace | Win by | 10th at | Places moved per car | Out | Winners |
|---|---|---|---|---|---|---|---|
| Monaco, 7 (10 races) | VoltX's own | 78-85 | 1.9 s | 13.7 s | 6.6 | 0.6 | 9 |
| | the world's, first season | 75-82 | 1.3 s | 12.1 s | 6.2 | 0.3 | 8 |
| | the world's, five seasons on | 79-87 | 1.3 s | 12.3 s | 6.9 | 1.0 | 8 |
| Hong Kong, 8 (10 races) | VoltX's own | 78-85 | 2.2 s | 11.2 s | 6.1 | 0.8 | 6 |
| | the world's, first season | 75-82 | 2.0 s | 11.3 s | 6.5 | 0.6 | 5 |
| | the world's, five seasons on | 79-86 | 1.1 s | 11.8 s | 5.9 | 0.6 | 5 |
| Bern, 8 (6 races, car swaps) | VoltX's own | 78-85 | 1.0 s | 9.8 s | 7.7 | 1.5 | 6 |
| | the world's, first season | 75-82 | 0.7 s | 9.2 s | 7.0 | 1.0 | 4 |

- **Nothing needs retuning.** The racing is the same within what ten races can show. Few races: read it as "no clear change", not as exact numbers.
- In the first season every driver is about 3 points slower than in VoltX, all alike: the world takes pace off a driver who is new to electric racing. The gaps between them are VoltX's own, so the racing doesn't change, and it wears off with experience.
- Five seasons on, 9 or 10 of VoltX's 24 first drivers still race there, and the field is a little closer in pace (spread 1.6 to 1.8 points against 2.3).
- The car's pace (1.000 to 1.006 between teams) is folded into the driver's pace, about 1 point for every 0.0006.
- The finishing order follows pace only weakly (0.0 to 0.2), with VoltX's own ratings too. That is VoltX: a pack, where the tow, energy and contact decide more than a few points of pace.

## Open

- Replays: not built. A result keeps the seed, the grid and every order, which is all a replay needs.
- A credits screen of Motorsport World should list VoltX's track credits.
