# LMP1 with GTE

Hybrid LMP1 prototypes and GTE cars race by the rules of LMP900 with GT1: the same racing lines, traffic, blue flags and automatic race control. Only the pace of the classes differs. Branch `claude/project-thread-joao97`, into `alpha`.

- **Two stages, each at its own pace:** the early car of every make (2012 times) and the late one (2017 times). Luke's GTE times are the late cars'; the early ones are 4 s slower at Le Mans and 2 s at Spa and Fuji. Within a class every car is equal for now. The development curve between the stages belongs to the career.
- **Watch one:** `npm run dev`, then `/?lmp1=setup`, or straight to `/?lmp1=race&format=lmp1&track=le-mans&stage=early&laps=5`. Options: `stage=early|late`, `size=40|20`, `laps=1..24`, `seed=27|51|83`, `model=` and `gt=` for the cars on pole, `control=auto|off|demo`.
- **Pace** is `pace` in `src/rules/lmp1.ts`: a class's share of the prototype line's grip and of its speed. Grip and speed alone can't fit Le Mans, Spa and Fuji at once (Spa comes out about 2% quick against the other two), so those three have a speed of their own and every other circuit runs at their mean. `npm run lmp1 -- --fit` finds the numbers again, which is needed after any engine change that moves lap times.
- **Check:** `npm run lmp1` runs every car alone at the three circuits (two flying laps each, all inside Luke's windows, or it fails) and a 40-car race at each, and writes `docs/evidence/lmp1.json`. `--early`, `--late`, `--solo`, `--races` narrow it. `npm run capture:lmp1 -- http://127.0.0.1:5173/` loads both stages in Chrome (`CHROME_PATH=` for another Chromium) and takes pictures.
- **Cars:** `src/race/lmp1.ts`, after the Garage's `src/lmp1.ts` and `src/gte.ts` at 4c04215, pinned in `content/sources.json` under `livery-garage-endurance`, a folder of its own beside the older Garage revision. 14 LMP1 and 12 GTE models with 78 factory liveries. A full grid is 21 prototypes and 19 GTE cars: the nineteenth is a privateer Ferrari in plain paint (a stand-in until the world supplies entries), so the grid has the 40 cars the traffic rules are tuned for. A few race numbers differ from the Garage's where two cars on one grid would share one.
- **Shared code touched:** `src/race/classes.ts` now says which classes are prototypes and which are GT cars, and `mixed.ts`, `passing.ts` and `traffic.ts` ask it instead of comparing with `gt1` and `lmp900`. LMP900 and GT1 races are unchanged (157 earlier tests pass, checksums included). The rules keep the id `mixed`, because the tow between class rivals asks for it; `isEnduranceRules` tells them apart by version.
- **Not done yet:** the world's runner and race screen for these classes. They plug into the shared table of formats that the GP1 lane is building (`src/race/formats.ts`); until it is on `alpha` the races run from the address above. No pit stops, as in LMP900 with GT1. Hybrid power is only in the pace: there is no energy to manage.

## Lap times and races

Solo laps are flat out, alone, dry, no tow: the fastest and slowest flying lap over every car of the class. Races are 40 cars, seed 27, automatic race control. "Pairs lapped" counts each prototype that lapped each GTE car, 399 at most.

### Early cars (2012 pace)

| Circuit | Class | Solo laps, all cars | Target | Race | Finishers | Fastest race lap | Pairs lapped | Contacts | Spins |
|---|---|---|---|---|---|---|---|---|---|
| le-mans | LMP1 | 3:23.2 to 3:24.7 | 3:22.3 to 3:25.9 | 10 laps, 36 min | 40 of 40 | 3:22.6 | 399 | 60 | 2 |
| le-mans | GTE | 3:54.5 to 3:56.4 | 3:54.0 to 3:57.0 | | | 3:54.2 | | | |
| spa | LMP1 | 2:00.2 to 2:01.1 | 1:59.5 to 2:02.0 | 10 laps, 23 min | 40 of 40 | 1:59.7 | 321 | 24 | 1 |
| spa | GTE | 2:16.4 to 2:17.5 | 2:16.0 to 2:18.0 | | | 2:16.4 | | | |
| fuji | LMP1 | 1:26.5 to 1:27.3 | 1:26.0 to 1:28.0 | 12 laps, 19 min | 40 of 40 | 1:26.1 | 398 | 25 | 1 |
| fuji | GTE | 1:38.9 to 1:39.8 | 1:38.0 to 1:40.7 | | | 1:38.5 | | | |

### Late cars (2017 pace)

| Circuit | Class | Solo laps, all cars | Target | Race | Finishers | Fastest race lap | Pairs lapped | Contacts | Spins |
|---|---|---|---|---|---|---|---|---|---|
| le-mans | LMP1 | 3:14.6 to 3:16.0 | 3:14.0 to 3:17.0 | 10 laps, 36 min | 40 of 40 | 3:14.3 | 399 | 76 | 3 |
| le-mans | GTE | 3:50.5 to 3:52.3 | 3:50.0 to 3:53.0 | | | 3:50.4 | | | |
| spa | LMP1 | 1:54.4 to 1:55.2 | 1:54.0 to 1:55.9 | 10 laps, 21 min | 40 of 40 | 1:54.0 | 399 | 25 | 2 |
| spa | GTE | 2:14.4 to 2:15.6 | 2:14.0 to 2:16.0 | | | 2:14.4 | | | |
| fuji | LMP1 | 1:22.5 to 1:23.1 | 1:22.0 to 1:23.7 | 12 laps, 19 min | 40 of 40 | 1:22.0 | 399 | 22 | 1 |
| fuji | GTE | 1:37.0 to 1:37.7 | 1:36.0 to 1:38.7 | | | 1:36.6 | | | |

## In a career

The world's endurance series (`runner: 'endurance'`) run through `src/race/endurance.ts`: LMP900 with GT1 until the rules change, then LMP1 with GTE, and the regions' GTE-only years. The year runs at the late pace once half the field has the newer cars. Each car's own development (`entry.pace`) and its driver come on top of the class pace. The viewer's side is `src/view/enduranceView.ts`: a team wears its Garage livery where it has one for that car, else plain paint.

- Wet races are left to the quick model, as in the other classes.
- Pit stops (`src/rules/endurancePits.ts`), in career races only, so the trial races are as they were: fuel and tyres, one stop in a race of about twenty minutes and three in an hour, team mates on different laps. A full tank costs 0.5% of a lap and worn tyres up to 0.8%, more at the very end of their life. A circuit without a usable pit lane runs without stops.
- Calls for the player's own cars, kept with their tick so the race can be run again: `mode` with `push`, `balanced` or `save` (lap time, fuel and tyres), and `pit` with `both` (fuel and tyres at the next pit entry), `fuel` (a shorter stop) or `stay` (past the planned stop; a car short of fuel still comes in). The buttons are the shared calls panel (`src/view/calls.ts`), with a key for each.
- `npm run capture:endurance [series id]` watches a career race in a browser and compares it with the background result.

## Rain in career races

A career endurance race that is damp, changing or wet runs in the full engine and can be watched and played (`src/rules/endurancePits.ts`, `rainOf` in `src/race/endurance.ts`). It uses the weather and the tyre numbers of GP1 and R500 (Parc Fermé's `shared/weather.ts` and `openwheel/tyres.ts`), so the race screen's weather line and spray work as they do there.

- Three sets: slicks, intermediates, wets. Every car starts on the set for the road as it is.
- A crew changes tyres when the forecast for the next two laps says another set has 5 to 10% more grip (each car has its own threshold, so the field does not come in together). A tyre stop fills the tank, and a planned stop the car then no longer needs is dropped.
- Rain tyres wear faster on a dry road. In a race with rain, drivers make mistakes, a few spin, and tails step out. Dry races keep the rules they had: their results are the same as before, to the tick.
- The team's buttons in the rain: Box leaves the set to the crew, Box slicks, Box inters and Box wets name it, Stay out keeps the crew from calling the car in for two laps.
- A race by the clock has fewer laps in the rain (a wet lap takes about 20% longer).
- Claude's choices, not Luke's: all the numbers above, and no new rule for the safety car or red flags in heavy rain.

Check: `WEATHER=wet CHROMIUM=/opt/pw-browsers/chromium npm run capture:endurance endurance-asia-pacific` (add `calls` to play it). Measured in 16 races of 20 minutes (24 cars at Fuji and Surfers Paradise, 40 at Le Mans and Spa): every car finished; 3 to 13 spins and about 20 mistakes a race; one stop in a steady wet race, two or three when the weather changes. A 40-car wet race at Le Mans takes about 110 s in the background, the others 20 to 40 s.
