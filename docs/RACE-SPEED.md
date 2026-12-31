# How long a race run by the staff takes

Two things keep the wait short. Neither changes a race: the same setup gives the same result as before, to the last field.

**Racing lines worked out ahead of time.** Before a race the engine searches the quickest line for the road and the car, 5 to 30 seconds. `content/lines.json` holds what that search decided for every series, era and track (1 to 3 kB each), so `src/race/lineBook.ts` gets the same line back in about a quarter of a second. An entry is found by a code for the road and the car. If a track or a car's speed, acceleration, grip, brakes or downforce changes, the code changes too and the line is searched as before: slower, never wrong.

- **After such a change run `npm run lines`** and commit `content/lines.json`. It only searches what is missing. `npm run lines -- --check` says what is missing, and `tests/lineBook.test.ts` does the same.
- A new series or track pool in the career is picked up by itself; a new class of car needs a line in the list at the top of `scripts/lines.ts`.
- `npm run content` no longer makes `.lines` files.

**The race starts while its page is open.** `src/view/career/ahead.ts` runs the race of the open race page in a thread of its own (`race.worker.ts`). "Let your staff run it" takes that result if the setup is still exactly the same, waits for the rest of it, or starts a new one. It stops when the player watches a race or lets time pass. Orders given in the race screen always mean a new run.

Measure and compare: `npm run race-speed -- --save before.json`, then after a change `npm run race-speed -- --against before.json`. It runs one race of every series and era and fails if one ends differently. `--only gp1,le-mans` picks some.
