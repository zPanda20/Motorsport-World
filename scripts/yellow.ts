// When does race control neutralise a mixed race, and is the crash over by
// then? `npm run yellow -- le-mans --seeds=27,51,83`.
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRace, step, raceChecksum, raceResults, TICK_RATE } from 'race-manager-3d-engine';
import { prepareContext } from '../src/race/context.ts';
import { mixedField, mixedLayout, type MixedTrial } from '../src/race/multiclass.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { raceControl } from '../src/rules/control.ts';

const args = process.argv.slice(2);
const option = (name: string, fallback: string) => args.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? fallback;
const track = args.find(a => !a.startsWith('--')) ?? 'le-mans';
const size = Number(option('size', '40')) as 20 | 40, laps = Number(option('laps', '5'));
const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/' + track + '.json', 'utf8'));
const spinning = (race: { cars: { state: string; v: number; finished: boolean }[] }) =>
  race.cars.filter(c => !c.finished && c.state === 'spin' && c.v > 1.5).length;
const reports = [];
for (const seed of option('seeds', '27,51,83').split(',').map(Number)) {
  const settings = { format: 'mixed', track, seed, model: 'audi', gt: 'viper', size, laps } as MixedTrial;
  const ctx = { ...await prepareContext(prototypeRules, mixedLayout(def, size)), rules: raceControl('auto', track, size) };
  const race = createRace(ctx, mixedField(settings), { frames: 'none' });
  const calls: { wanted: number; spinningThen: number; shown: number; flag: string; spinningAtFlag: number; waited: number }[] = [];
  let open: { wanted: number; spinningThen: number } | undefined;
  let phase = 0, flagged = false, firstSpin = -1;
  const locals: { spin: number; shown: number; spinningAtFlag: number }[] = [];
  const counts: Record<string, number> = { spin: 0, contact: 0, barrier: 0, off: 0 };
  try {
    while (!race.finished) {
      const { events } = step(race, []);
      for (const e of events) if (e.type in counts) counts[e.type]++;
      const { state } = race, seconds = race.tick / TICK_RATE;
      if (state.wanted && !open) open = { wanted: state.asked / TICK_RATE, spinningThen: spinning(race) };
      if (state.phase !== phase && (state.phase === 3 || state.phase === 4) && state.phase > phase) {
        const from = open ?? { wanted: seconds, spinningThen: spinning(race) };
        calls.push({ ...from, shown: seconds, flag: state.phase === 4 ? 'safety car' : 'full-course yellow',
          spinningAtFlag: spinning(race), waited: seconds - from.wanted });
      }
      if (!state.wanted) open = undefined;
      // Any yellow at all, the marshals' local one included.
      const now = state.phase > 0 || state.signals.some((f: number) => f === 2 || f === 6);
      if (spinning(race) && firstSpin < 0) firstSpin = seconds;
      if (now && !flagged) locals.push({ spin: firstSpin, shown: seconds, spinningAtFlag: spinning(race) });
      if (flagged && !now) firstSpin = -1;
      flagged = now;
      phase = state.phase;
      assert.ok(seconds < 460 * laps);
    }
    const results = raceResults(race);
    assert.ok(results.every(r => r.status === 'finished'));
    // Never out while cars still spin, unless it had waited as long as it may.
    for (const call of calls) assert.ok(!call.spinningAtFlag || call.waited >= 15.9, 'Early flag at ' + call.shown);
    const early = locals.filter(l => l.spinningAtFlag).length;
    const report = { settings, checksum: raceChecksum(race), seconds: race.tick / TICK_RATE, counts, yellows: locals.length, early, calls, locals };
    console.log(JSON.stringify(report));
    reports.push(report);
  } finally { race.dispose(); }
}
await mkdir('captures', { recursive: true });
await writeFile('captures/yellow.json', JSON.stringify(reports, null, 2) + '\n');
