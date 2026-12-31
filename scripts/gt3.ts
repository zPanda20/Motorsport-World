// GT3: solo laps against the owner's sheet, then a full race on every circuit of its series, with the hip checks counted.
//   npm run gt3                         every circuit; writes docs/evidence/gt3.json
//   npm run gt3 -- spa monza            only these circuits, and updates their rows
//   npm run gt3 -- --laps               only the solo laps
//   ERA=late-2010s npm run gt3          the same with the late 2010s cars; writes docs/evidence/gt3-late.json
//   HIP='{"perSecond":0.4}' npm run gt3 -- spa   trial numbers for the hip checks
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { TICK_RATE } from 'race-manager-3d-engine';
import { openTracks, startOpenRace } from '../src/race/open.ts';
import { trialSetup, type OpenTrial } from '../src/race/openTrial.ts';
import { NEW_GT3 } from '../src/universe/data/gt3Cars.ts';
import { HIP } from '../src/rules/hipCheck.ts';

const ERA = process.env.ERA === 'late-2010s' ? 'late-2010s' : 'early-2010s';
// Luke's sheet, /lap-times/target-lap-times-filled-2026-12-29.csv, the 2012 or 2018 rows: solo, clean, flat out, no slipstream. Seconds.
const sheet: Record<string, [number, number]> = ERA === 'late-2010s' ? { spa: [137.5, 138.8], 'mount-panorama': [122, 123] }
  : { spa: [140.4, 142], 'mount-panorama': [126, 128] };
const MINUTES = 20;
if (process.env.HIP) Object.assign(HIP, JSON.parse(process.env.HIP));

const trial = (track: string, laps: number, seed = 27): OpenTrial => ({ format: 'open', cls: 'gt3', era: ERA, track, laps, seed });

/** The best lap of a car on its own. The second car, the least a race takes, stays far behind. */
async function solo(track: string) {
  for (let seed = 27; seed < 32; seed++) {
    const setup = trialSetup(trial(track, 4, seed));
    // Two new cars, so that the class is at their full pace.
    if (ERA === 'late-2010s') setup.entries = setup.entries.filter(e => NEW_GT3.has(e.modelId));
    const session = await startOpenRace({ ...setup, grid: undefined, entries: setup.entries.slice(0, 2) });
    try {
      const [car, other] = session.race.cars as any[];
      let top = 0, clean = true;
      while (!session.race.finished) {
        car.ext.mode = 'push'; car.ext.modeSet = true;
        other.ext.mode = 'save'; other.ext.modeSet = true;
        if (session.race.t < 8) other.v = Math.min(other.v, 5);
        if (session.advance().events.some(e => e.type === 'failure' && e.cars[0] === car.idx)) clean = false;
        // It lost so much time that the other car came by: not a solo run, try the next one.
        if (car.ext.overtaking.tow > 0) clean = false;
        top = Math.max(top, car.v);
      }
      if (clean) return { best: session.result().rows.find(r => r.entryId === session.entries[car.idx].entryId)!.bestLapMs! / 1000, top: Math.round(top * 3.6) };
    } finally { session.dispose(); }
  }
  throw Error('No clean solo run at ' + track);
}

// WEATHER=wet (or damp, changing) runs the races in the rain and writes no evidence.
const weather = process.env.WEATHER as 'damp' | 'wet' | 'changing' | undefined;
async function race(track: string, lap: number, seed: number) {
  const laps = Math.max(5, Math.round(MINUTES * 60 / lap / 1.04));
  const setup = trialSetup({ ...trial(track, laps, seed), weather: weather ?? 'dry' });
  const session = await startOpenRace(setup);
  try {
    let biggest = 0, moment = 0;
    const recent: number[] = [];
    while (!session.race.finished) for (const e of session.advance().events) if (e.type === 'spin' || (e.type === 'failure' && e.note === 'retired')) {
      recent.push(e.t);
      while (e.t - recent[0] > 6) recent.shift();
      if (recent.length > biggest) [biggest, moment] = [recent.length, e.t];
    }
    const result = session.result();
    const count = (type: string, note?: string) => session.events.filter(e => e.type === type && (!note || e.note === note)).length;
    const finished = result.rows.filter(r => r.status === 'finished');
    return { track, seed, laps, cars: setup.entries.length, minutes: +(result.ticks! / TICK_RATE / 60).toFixed(1), finished: finished.length,
      retired: result.rows.filter(r => r.status === 'retired').map(r => r.reason),
      overtakes: count('overtake'), leaders: result.rows.filter(r => r.led).length, contacts: count('contact'), barrier: count('barrier'),
      spins: count('spin'), leanSpins: count('spin', 'lean'), leans: count('lean'), hipChecks: count('hip-check'), blows: count('slide'),
      gained: count('lean-over', 'gained'), kept: count('lean-over', 'kept'), cost: count('lean-over', 'cost'), held: count('lean-over', 'held'),
      stops: result.rows.reduce((n, r) => n + (r.stops ?? 0), 0), pileUp: biggest, pileUpAt: Math.round(moment),
      margin: finished[1] ? +((finished[1].timeMs! - finished[0].timeMs!) / 1000).toFixed(2) : null, bestLap: result.fastestLap!.ms / 1000, checksum: result.checksum };
  } finally { session.dispose(); }
}

const args = process.argv.slice(2);
if (args[0] === '--one') {
  const [, track, seed, laps] = args;
  const lap = await solo(track);
  console.log(JSON.stringify({ lap: { track, ...lap, target: sheet[track] ?? null }, race: laps === 'race' ? await race(track, lap.best, +seed) : null }));
} else {
  const named = args.filter(a => !a.startsWith('--'));
  const onlyLaps = args.includes('--laps');
  const tracks = named.length ? named : onlyLaps ? Object.keys(sheet) : openTracks.gt3;
  const seeds = (process.env.SEEDS ?? '27').split(',');
  const jobs = tracks.flatMap(track => seeds.map(seed => [track, seed]));
  const out: { lap: any; race: any }[] = [];
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
    for (let job; (job = jobs.shift());) {
      const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/gt3.ts', '--one', ...job, onlyLaps ? 'laps' : 'race']);
      const row = JSON.parse(stdout);
      const { checksum, cars, seed, ...shown } = row.race ?? {};
      console.log(row.lap.track, row.lap.best, 'top', row.lap.top, JSON.stringify(shown).replaceAll('"', ''));
      out.push(row);
    }
  }));
  const mean = (key: string) => +(out.reduce((n, r) => n + r.race[key], 0) / out.length).toFixed(1);
  if (!onlyLaps) console.log('MEAN', Object.fromEntries(['finished', 'overtakes', 'contacts', 'barrier', 'spins', 'leanSpins', 'leans', 'hipChecks', 'blows', 'gained', 'kept', 'cost', 'held', 'pileUp', 'margin'].map(k => [k, mean(k)])));
  if (!onlyLaps && !process.env.HIP && !process.env.SEEDS && !weather) {
    // Circuits that were not run keep what they had.
    const file = 'docs/evidence/gt3' + (ERA === 'late-2010s' ? '-late' : '') + '.json';
    const kept = JSON.parse(await readFile(file, 'utf8').catch(() => '[]')).filter((r: any) => !out.some(o => o.lap.track === r.lap.track));
    await writeFile(file, '[\n' + [...kept, ...out].sort((a, b) => a.lap.track.localeCompare(b.lap.track)).map(r => JSON.stringify(r)).join(',\n') + '\n]\n');
  }
  for (const { lap, race } of out) {
    if (lap.target) assert.ok(lap.best >= lap.target[0] && lap.best <= lap.target[1], 'GT3 at ' + lap.track + ' is outside the sheet: ' + lap.best);
    if (race) assert.ok(race.finished >= race.cars * 0.75, 'Too few finishers at ' + lap.track);
  }
}
