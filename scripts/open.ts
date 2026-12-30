// GP1, R500 and stock cars: solo laps against the owner's sheet, then full-grid races to the flag.
//   npm run open                     the three target tracks of every class, early 2000s
//   npm run open -- --eras           also the late 2000s and early 2010s
//   npm run open -- gp1 monza 53     one race: class, track, laps [era] [seed]
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { TICK_RATE } from 'race-manager-3d-engine';
import { runOpenRace, startOpenRace, type OpenKind } from '../src/race/open.ts';
import { trialSetup, type OpenTrial } from '../src/race/openTrial.ts';
import type { OpenEra } from '../src/rules/open.ts';

// Luke's sheet, /lap-times/target-lap-times-filled-2026-12-29.csv: solo, flat out, no slipstream. Seconds.
const sheet: Record<string, Record<string, Partial<Record<OpenEra, [number, number]>>>> = {
  gp1: { monza: { 'early-2000s': [80, 86] }, suzuka: { 'early-2000s': [90, 98] }, monaco: { 'early-2000s': [72, 75] },
    interlagos: { 'late-2000s': [70.5, 72], 'early-2010s': [70, 72] } },
  r500: { 'indianapolis-oval': { 'early-2000s': [38.6, 40] }, 'milwaukee-oval': { 'early-2000s': [22, 24] }, 'laguna-seca': { 'early-2000s': [68.5, 73] } },
  stock: { 'daytona-oval': { 'early-2000s': [47, 49.5] }, 'bristol-oval': { 'early-2000s': [14.9, 15.5] }, 'watkins-glen-short': { 'early-2000s': [70.5, 74] } },
};
const raceLaps: Record<string, number> = { monza: 18, suzuka: 16, monaco: 20, interlagos: 20, 'indianapolis-oval': 40, 'milwaukee-oval': 60,
  'laguna-seca': 20, 'daytona-oval': 25, 'bristol-oval': 60, 'watkins-glen-short': 20 };

async function soloRun(trial: OpenTrial) {
  const setup = trialSetup({ ...trial, laps: 5, cautions: false });
  const session = await startOpenRace({ ...setup, grid: undefined, entries: setup.entries.slice(0, 2) });
  try {
    // Two cars are the least a race takes. The second starts and stays far behind: it is parked in save mode.
    const [driver, other] = session.race.cars as any[];
    let top = 0;
    while (!session.race.finished) {
      driver.ext.mode = 'push'; driver.ext.modeSet = true;
      other.ext.mode = 'save'; other.ext.modeSet = true;
      if (session.race.t < 8) other.v = Math.min(other.v, 5);
      // A puncture or a failure is luck, not pace: that run does not count.
      if (session.advance().events.some(e => e.type === 'failure' && e.cars[0] === driver.idx)) return null;
      assert.equal(driver.ext.overtaking.tow, 0, 'The solo lap had a tow');
      top = Math.max(top, driver.v);
    }
    const row = session.result().rows.find(r => r.entryId === session.entries[driver.idx].entryId)!;
    return { best: row.bestLapMs! / 1000, top: Math.round(top * 3.6) };
  } finally { session.dispose(); }
}

/** A clean solo run: the first seed on which nothing broke. */
async function solo(trial: OpenTrial) {
  for (let i = 0; i < 5; i++) {
    const run = await soloRun({ ...trial, seed: trial.seed + i });
    if (run) return run;
  }
  throw Error('No clean solo run for ' + trial.cls + ' at ' + trial.track);
}

async function race(trial: OpenTrial) {
  const started = Date.now();
  const setup = trialSetup(trial);
  const result = await runOpenRace(setup);
  const again = trial.laps <= 25 ? await runOpenRace(setup) : result;
  assert.equal(again.checksum, result.checksum, 'The same setup gave another race');
  const finished = result.rows.filter(r => r.status === 'finished');
  assert.equal(result.rows.length, setup.entries.length);
  assert.ok(finished.length >= setup.entries.length * 0.6, 'Too few finishers');
  assert.equal(result.rows[0].laps, result.rows[0].status === 'finished' ? Math.max(trial.laps, result.rows[0].laps) : -1);
  return { ...trial, cars: setup.entries.length, finished: finished.length, minutes: +(result.ticks! / TICK_RATE / 60).toFixed(1),
    winner: result.rows[0].entryId, margin: finished[1] ? +((finished[1].timeMs! - finished[0].timeMs!) / 1000).toFixed(2) : null,
    bestLap: result.fastestLap!.ms / 1000, leaders: result.rows.filter(r => r.led).length,
    stops: result.rows.reduce((n, r) => n + (r.stops ?? 0), 0), cautions: result.incidents.filter(i => i.kind === 'safety-car').length,
    retired: result.rows.filter(r => r.status === 'retired').map(r => r.reason), checksum: result.checksum, seconds: +((Date.now() - started) / 1000).toFixed(1) };
}

const args = process.argv.slice(2);
if (args[0] && !args[0].startsWith('--')) {
  const [cls, track, laps, era = 'early-2000s', seed = '27'] = args;
  console.log(JSON.stringify(await race({ format: 'open', cls: cls as OpenKind['cls'], era: era as OpenEra, track, laps: +laps, seed: +seed })));
} else {
  const eras: OpenEra[] = args.includes('--eras') ? ['early-2000s', 'late-2000s', 'early-2010s'] : ['early-2000s'];
  const laps = [], races = [];
  for (const [cls, tracks] of Object.entries(sheet)) for (const era of cls === 'stock' ? ['early-2000s' as const] : eras) for (const [track, targets] of Object.entries(tracks)) {
    const trial: OpenTrial = { format: 'open', cls: cls as OpenKind['cls'], era, track, laps: raceLaps[track], seed: 27 };
    const lap = await solo(trial);
    const target = targets[era];
    const row = { cls, era, track, ...lap, target: target ?? null, inside: target ? lap.best >= target[0] && lap.best <= target[1] : null };
    console.log(JSON.stringify(row));
    laps.push(row);
    if (target) assert.ok(row.inside, cls + ' ' + era + ' at ' + track + ' is outside the sheet');
    if (!target && !args.includes('--eras')) continue;
    if (args.includes('--laps')) continue;
    const run = await race(trial);
    console.log(JSON.stringify(run));
    races.push(run);
  }
  if (!args.includes('--laps')) await writeFile('docs/evidence/open' + (args.includes('--eras') ? '-eras' : '') + '.json', JSON.stringify({ laps, races }, null, 1) + '\n');
}
