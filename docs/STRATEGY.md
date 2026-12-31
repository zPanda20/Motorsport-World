# Driving styles, engine modes and fuel

The team's calls on how a car is driven, in every class of the alpha with fuel in its tank: GP1, R500, stock cars, GT3 and the endurance classes. The numbers are in `src/rules/strategy.ts`. All of them are Claude's and meant to be tuned by watching. Cars of other teams run balanced on a standard engine.

## The two calls

| Driving style | What it does |
|---|---|
| Push | Quicker, harder on the tyres, a little more fuel. |
| Balanced | The usual. |
| Gentle | Slower, easy on the tyres. |
| Lift and coast | The driver comes off the power before the big braking zones, which you can see. Saves the most fuel, costs some time, a little kinder to the tyres. |

| Engine mode | What it does |
|---|---|
| Rich | Quicker, about 12% more fuel. |
| Standard | The usual. |
| Lean | Slower, about 13% less fuel. |

Rich and Lean are one key each: the same key again goes back to standard. A row of the calls panel has ten keys, so in the rain the open classes offer one slick instead of three, and the endurance classes drop the two plain stops for the three that name a tyre.

## Fuel

- Fuel is counted in laps. It weighs the car down (0.12% of its speed for each lap of fuel in GP1, R500, stock cars and GT3 on road circuits and ovals; half a percent for a full tank in endurance) and burns off.
- **Refuelling is a setting of the race:** `rules.refuelling` in a setup, true or false. Without it, every series refuels except GP1 from 2010 (as in Formula 1). Where it is allowed a car starts with fuel to its first stop and is filled at each stop for the next stint. Where it is banned it starts with fuel for the whole race.
- A crew that sees the tank run short has the driver save (lean, and lifting) at the last moment that still gets the car to its stop or the flag. The panel then says "Saving fuel". Where refuelling is allowed and saving won't do, the car comes in.
- On ovals the tank is Parc Fermé's, as before. The engine mode and lifting change what it burns.

## Solo laps (two cars far apart, same tyres, same fuel; laps 2 and 3)

GP1 at Hockenheim, against balanced and standard: push 0.35 s a lap quicker with a third more tyre wear, gentle 0.5 s slower with 30% less wear, lift and coast 0.4 s slower with 20% less fuel, rich 0.4 s quicker, lean 0.3 s slower. LMP900 at Fuji: push 0.25 s quicker, gentle 0.4 s slower, lift and coast 0.4 s slower with 16% less fuel, rich 0.15 s quicker, lean 0.5 s slower. At Le Mans lifting saves only 8%: there are few braking zones.

## Limits

- Filling the tank adds no time to a stop on a road circuit.
- A tow does not save fuel on road circuits yet.
- Engine size does not change fuel use yet. Electric cars (VoltX) keep their own energy rules.
- Other teams never change style or engine mode, except to save fuel when short.
- No setting on the One race page for refuelling yet.

## In the code

- `src/rules/strategy.ts`: the tables, `coast` (the lift), and `withStrategy`, which wraps Parc Fermé's rules for GP1, R500, stock cars and GT3 (`rulesFor` in `src/race/open.ts`).
- `src/rules/endurancePits.ts` uses the same tables for the endurance classes.
- Calls: `style` (push, balanced, gentle, coast) and `engine` (rich, standard, lean). The old `mode` call still works.
- Buttons: `openCalls` in `src/view/worldRace.ts`, `calls` in `src/view/enduranceView.ts`.
- Tests: `tests/raceStrategy.test.ts`. In a browser: `npm run capture:viewer gp1 calls`, `npm run capture:endurance -- endurance-world calls`.
- Rules versions raised: `OPEN_RULES` and `ENDURANCE_RULES` are 3.
