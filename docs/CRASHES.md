# Tyre barriers and huge crashes

Both come from the engine (0.9.0, `docs/API.md` there: "What a barrier is made of" and "Huge crashes") and are switched on for the career's races in `src/rules/crashes.ts`. Trials that build their rules directly (`npm run lmp900`, `stock`, `control` and the like) race as before.

## Tyre barriers

- The sim has a tyre wall where the scenery draws one: on the outside of corners tighter than 110 m, up to 24 m after them, not on ovals or in chicanes, and only where two rows fit (`tyresAt`, the same rule as Parc Fermé's `tyreWalls`). A city circuit's own scenery can differ a little.
- A brush costs speed at once and drags the car along the tyres; it drives on. A hit at more than 3.5 m/s into the wall, or by a spinning car, stops it, and it digs itself out in 1.5 to 5 s. The numbers are the engine's `TYRE_WALL`.
- Plain walls and oval walls are unchanged. Tyre stacks don't move or scatter.

## Huge crashes

- `CRASH_RATE` is the mean number per race for each class, with more on ovals and one a race at Le Mans and at Indianapolis. Only at more than 60 % of the car's top speed (`FAST`). They come out of a battle, a contact or a barrier hit, and if none offers itself, out of a failure.
- A wreck spins, can leave the ground and bounce, can collect others, ends on its wheels and retires with the note `crash`. Results show the reason `crash` and one `big-crash` incident.
- **Every huge crash brings a safety car.** Endurance uses race control (`src/rules/control.ts`), which waits until the wrecks lie still. Stock cars use their cautions, also on road courses. GP1, R500 and GT3 had no safety car, so `withCrashes` gives them a simple one: the field queues behind the leader at 26 m/s while the wrecks move and lie there, then a restart.
- Race control now sends a `flag` event with the note `safety` whenever its safety car comes out.

## Measuring and looking

- `npm run crashes -- [--only gp1,le-mans] [--seeds 8] [--rate 1] [--plain] [--parallel 3]` runs career races and prints, per race, huge crashes, wrecks, tyre hits, cars caught, wall hits, spins, yellows and retirements. `--plain` turns the tyres back into walls, `--rate` forces crashes.
- In the mixed trial, `&crashes=3` in the address forces three. `npx tsx scripts/captureCrash.ts seed=51 at=150.6 car=29 name=le-mans crashes=3` films one from the dev server (`car=tv` for the TV camera).

## Not done

Damage models, parts that fly off, a wreck model of its own, wrecks that end on their roof, replays of the crash.
