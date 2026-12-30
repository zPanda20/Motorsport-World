// Solo laps for an open-wheel class with trial numbers: npx tsx scripts/openTune.ts gp1 early-2000s '{"maxSpeed":98}' monza suzuka
import { readFile } from 'node:fs/promises';
import { createRace, createRaceContext, initPhysics, raceResults, step, Track } from 'race-manager-3d-engine';
import { openRules, trimFor, type OpenClass, type OpenEra } from '../src/rules/open.ts';
import { stockField } from '../src/race/stockField.ts';
const [cls, era, json, ...ids] = process.argv.slice(2);
await initPhysics();
const out: string[] = [];
for (const id of ids) {
  const def = JSON.parse(await readFile('content/generated/' + (id.endsWith('-oval') || id === 'monaco' ? 'parc-ferme-gen4' : 'parc-ferme') + '/tracks/' + id + '.json', 'utf8'));
  const ctx = createRaceContext(new Track(def), openRules(cls as OpenClass, era as OpenEra, trimFor(def, new Track(def).paths.main.length), JSON.parse(json)));
  const field = stockField({ seed: 27, laps: 4 });
  const solo = createRace<any>(ctx, { ...field, laps: 4, entries: [{ ...field.entries[0], calls: { start: 'medium', stops: [] } }] }, { frames: 'none' });
  const d = solo.cars[0]; d.ext.mode = 'push'; d.ext.modeSet = true;
  let vmax = 0, vmin = 999;
  while (!solo.finished) { step(solo); if (d.lap >= 2) { vmax = Math.max(vmax, d.v); vmin = Math.min(vmin, d.v); } }
  out.push(id + ' ' + Math.min(...raceResults(solo)[0].lapTimes.slice(1)).toFixed(2) + ' (' + (vmin * 3.6).toFixed(0) + '-' + (vmax * 3.6).toFixed(0) + ')');
  solo.dispose();
}
console.log(json, out.join(' | '));
