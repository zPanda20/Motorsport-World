import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { TICK_RATE } from 'race-manager-3d-engine';
import { prepareContext } from '../src/race/context.ts';
import { prototypeField, type PrototypeTrial } from '../src/race/prototypes.ts';
import { startSession } from '../src/race/session.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { circuits } from '../src/race/catalogue.ts';
import { trialField } from '../src/race/trial.ts';

const checks = [
  { track: 'le-mans', model: 'audi' }, { track: 'hockenheim', model: 'bentley' },
] as const;
const trials: PrototypeTrial[] = process.argv.includes('--all')
  ? circuits.map(track => ({ track, model: 'audi', format: 'lmp900' }))
  : checks.map(c => ({ ...c, format: 'lmp900' }));

const results = [];
for (const trial of trials) {
  const field = prototypeField(trial);
  const file = trial.track === 'hockenheim' ? 'content/hockenheim.json'
    : 'content/generated/parc-ferme/tracks/' + trial.track + '.json';
  const data = JSON.parse(await readFile(file, 'utf8'));
  const ctx = await prepareContext(prototypeRules, data);
  assert.equal(ctx.track.def.id, trial.track);
  const c1 = trialField({ track: trial.track, model: 'audi', format: 'works' });
  assert.throws(() => startSession(ctx, false, undefined, c1), /vehicle class/);
  function run(watched: boolean) {
    const session = startSession(ctx, watched, undefined, field);
    let passes = 0, lastPass = 0;
    try {
      const step = watched ? 331 : 1200;
      for (let tick = step; ; tick += step) {
        const { result, events, frames } = session.advance(tick);
        for (const e of events) if (e.type === 'overtake') {
          passes++;
          lastPass = e.t;
        }
        if (!watched) assert.equal(frames.length, 0);
        if (result) return { result, passes, lastPass };
      }
    } finally { session.dispose(); }
  }
  const headless = run(false);
  if (!process.argv.includes('--all')) assert.deepEqual(run(true), headless);
  const { result: { classification, ticks, checksum }, passes, lastPass } = headless;
  assert.equal(classification.length, 20);
  assert.equal(classification[0].lapTimes.length, field.laps);
  const report = { ...trial, checksum, ticks, seconds: ticks / TICK_RATE, passes, lastPass,
    finishers: classification.filter(c => c.status === 'finished').length,
    winner: classification[0].entryId, fastest: Math.min(...classification.flatMap(c => c.lapTimes)) };
  console.log(report);
  results.push(report);
}
await mkdir('captures', { recursive: true });
const name = process.argv.includes('--all') ? 'lmp900-all' : 'lmp900';
await writeFile('captures/' + name + '.json', JSON.stringify(results, null, 2) + '\n');
