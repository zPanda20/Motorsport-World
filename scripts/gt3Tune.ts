// Solo GT3 laps with trial numbers: npx tsx scripts/gt3Tune.ts '{"maxSpeed":74}' spa mount-panorama
import { readFile } from 'node:fs/promises';
import { createRace, createRaceContext, initPhysics, raceResults, step, Track } from 'race-manager-3d-engine';
import { gt3Rules } from '../src/rules/gt3.ts';
import { stockField } from '../src/race/stockField.ts';
const [json, ...ids] = process.argv.slice(2);
await initPhysics();
const out: string[] = [];
for (const id of ids) {
  const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/' + id + '.json', 'utf8'));
  const field = stockField({ seed: 27, laps: 4 });
  const solo = createRace<any>(createRaceContext(new Track(def), gt3Rules(def, JSON.parse(json))),
    { ...field, laps: 4, entries: [{ ...field.entries[0], calls: { start: 'medium', stops: [] } }] } as any, { frames: 'none' });
  const d = solo.cars[0]; d.ext.mode = 'push'; d.ext.modeSet = true;
  let vmax = 0, vmin = 999;
  while (!solo.finished) { step(solo); if (d.lap >= 2) { vmax = Math.max(vmax, d.v); vmin = Math.min(vmin, d.v); } }
  out.push(id + ' ' + Math.min(...raceResults(solo)[0].lapTimes.slice(1)).toFixed(2) + ' (' + (vmin * 3.6).toFixed(0) + '-' + (vmax * 3.6).toFixed(0) + ')');
  solo.dispose();
}
console.log(json, out.join(' | '));
