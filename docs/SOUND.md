# Sound

Stock car races have engine sound since 2026-12-31: Parc Fermé's V8, which Luke asked for there as "deep and guttural".
It is in career races, `?open=race` trials and the older `?stock=` trials. RallyX has its own sound, and the other classes have none yet.

- **The code and the two recordings are Parc Fermé's**, pinned with the other Gen 4 files in `content/sources.json` (`client/src/audio/`, `assets/sounds/`).
  How the V8 is made and tuned: [its docs/sound.md](https://github.com/zPanda20/parc-ferme/blob/b707c86f2da46ab0dcde2236ad2deaa6a55d49f3/docs/sound.md).
  `v8.wav` comes from RallyX Manager's `deep-engine.wav`; `v12.wav` from a recording Luke supplied. The V12 is loaded too, because the mixer wants both.
- **Our V8 is tuned deeper** (`src/view/stockV8.ts`). Luke heard a turbo in Parc Fermé's: "They are deep NA V8s". There is none in the code,
  but the rush of air with the throttle, the gear whine and one smooth rising note sounded like it. The pinned files stay unchanged: `src/view/soundProcessor.ts` sets our numbers before it plays.
  Keep `drive` low: louder low notes at Parc Fermé's setting were cut off flat, and Luke heard that as crackling. `bangs` is off for the same reason.
- `src/view/sound.ts` starts it, keeps the button and the volume (`motorsport-world.sound` in the browser's storage), and hands over each picture from `src/view/race.ts`.
  The camera is the microphone. It only reads the timeline, so sound never changes a race.
- Browsers play nothing before a click or a key. A race starts with a click on **Start race**, so that is always there.
- Paused, looking for a moment, finished or in a hidden tab, it is silent.
- **Another class:** the same code has a V12 and a V10 for single seaters. Change the line with `raceSound(` in `race.ts` to say what each car has.

Claude's choices, not Luke's: on by default at 60% (as in Parc Fermé), quieter above 3x (`src/view/soundLevel.ts`), and no slider on phones, which have volume keys.

`tests/sound.test.ts` listens to the start and a flat-out lap at Daytona.
