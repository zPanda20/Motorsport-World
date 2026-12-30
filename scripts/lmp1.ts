// LMP1 with GTE: solo lap times against Luke's targets, then full-grid races.
//   npm run lmp1                 both stages: every car's solo laps and a 40-car race at Le Mans, Spa and Fuji
//   npm run lmp1 -- --early      one stage (--late for the other); --solo or --races for one half
//   npm run lmp1 -- --fit        search the grip and pace of each class that fit the targets best
import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRace, TICK_RATE, type RaceContext } from 'race-manager-3d-engine';
import { prepareContext } from '../src/race/context.ts';
import { enduranceField, enduranceLayout, firstModel, type EnduranceTrial } from '../src/race/lmp1.ts';
import { startSession } from '../src/race/session.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { enduranceRules, pace, targets, type EnduranceClass, type Stage } from '../src/rules/lmp1.ts';
import type { Layout } from '../src/race/catalogue.ts';

const args = process.argv.slice(2);
const stageList = (['early', 'late'] as const).filter(s => args.includes('--' + s));
const chosen: Stage[] = stageList.length ? stageList : ['early', 'late'];
const tracks = ['le-mans', 'spa', 'fuji'] as const;
const raceLaps = { 'le-mans': 10, spa: 10, fuji: 12 };
const classes = ['lmp1', 'gte'] as const;
const clock = (s: number) => Math.floor(s / 60) + ':' + (s % 60).toFixed(1).padStart(4, '0');

const lines = new Map<string, RaceContext>();
async function context(track: string) {
  if (!lines.has(track)) {
    const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/' + track + '.json', 'utf8'));
    lines.set(track, await prepareContext(prototypeRules, enduranceLayout(def, 40)));
  }
  return lines.get(track)!;
}
const trial = (stage: Stage, track: string, laps: number, seed = 27): EnduranceTrial =>
  ({ format: 'lmp1', stage, track: track as Layout, seed, ...firstModel[stage], size: 40, laps });

// Alone on the track from a standing start: the first lap is thrown away, the rest are flying laps.
function solo(ctx: RaceContext, field: ReturnType<typeof enduranceField>, index: number, laps = 3) {
  const race = createRace(ctx, { ...field, entries: [field.entries[index]], laps }, { frames: 'none' });
  try {
    while (!race.finished) race.advance([]);
    return race.cars[0].lapTimes.slice(1);
  } finally { race.dispose(); }
}

if (args.includes('--fit')) {
  // For the grip in the rules, the pace at each circuit that puts a driver of average pace in the
  // middle of Luke's window. Paste the output into `pace` in src/rules/lmp1.ts.
  for (const stage of chosen) for (const classId of classes) {
    const { grip } = pace[stage][classId];
    const found: Record<string, number> = {};
    for (const track of tracks) {
      const [low, high] = targets[stage][classId][track];
      const time = async (base: number) => {
        const tuning = { ...pace[stage], [classId]: { grip, base, tracks: {} } };
        const ctx = { ...await context(track), rules: enduranceRules(stage, 'auto', track, 40, tuning) };
        const field = enduranceField(trial(stage, track, 3));
        const index = field.entries.findIndex(e => e.classId === classId);
        field.entries[index] = { ...field.entries[index], driver: { ...field.entries[index].driver,
          ratings: { ...field.entries[index].driver.ratings, pace: 83 } } };
        const laps = solo(ctx, field, index);
        return laps.reduce((a, b) => a + b) / laps.length;
      };
      // Lap time falls nearly in step with pace, so a few corrections land on the target.
      let base = 1, lap = await time(base);
      for (let step = 0; step < 4; step++) { base *= lap / ((low + high) / 2); lap = await time(base); }
      found[track] = +base.toFixed(4);
      console.error(stage, classId, track, base.toFixed(4), clock(lap), 'target', clock(low), 'to', clock(high));
    }
    const mean = +(tracks.reduce((sum, t) => sum + found[t], 0) / tracks.length).toFixed(4);
    console.log(`${stage} ${classId}: { grip: ${grip}, base: ${mean}, tracks: ${JSON.stringify(found)} },`);
  }
  process.exit(0);
}

const report: Record<string, unknown> = {};
for (const stage of chosen) {
  const soloRows = [], raceRows = [];
  for (const track of tracks) {
    const base = await context(track);
    const ctx = { ...base, rules: enduranceRules(stage, 'auto', track, 40) };
    if (!args.includes('--races')) {
      const field = enduranceField(trial(stage, track, 3));
      const laps = field.entries.map((entry, i) => ({ classId: entry.classId as EnduranceClass, entryId: entry.entryId, laps: solo(ctx, field, i) }));
      for (const classId of classes) {
        const times = laps.filter(c => c.classId === classId).flatMap(c => c.laps);
        const [low, high] = targets[stage][classId][track];
        const row = { track, classId, cars: times.length / 2, fastest: Math.min(...times), slowest: Math.max(...times), low, high };
        // Every flying lap of every car inside Luke's window, with a tenth for rounding.
        assert.ok(row.fastest >= low - 0.1 && row.slowest <= high + 0.1,
          `${stage} ${classId} at ${track}: ${clock(row.fastest)} to ${clock(row.slowest)}, target ${clock(low)} to ${clock(high)}`);
        soloRows.push(row);
        console.log(stage, track, classId, clock(row.fastest), 'to', clock(row.slowest), '· target', clock(low), 'to', clock(high));
      }
    }
    if (!args.includes('--solo')) {
      const laps = raceLaps[track], field = enduranceField(trial(stage, track, laps));
      const session = startSession(ctx, false, undefined, field);
      const started = Date.now();
      let contacts = 0, spins = 0, passes = 0;
      try {
        for (let tick = 30 * TICK_RATE; ; tick += 30 * TICK_RATE) {
          const packet = session.advance(tick);
          for (const event of packet.events) {
            if (event.type === 'contact') contacts++;
            if (event.type === 'spin') spins++;
            if (event.type === 'overtake') passes++;
          }
          if (!packet.result) continue;
          const { classification, checksum, ticks, traffic } = packet.result;
          assert.equal(classification.length, 40);
          const finished = classification.filter(c => c.status === 'finished');
          assert.ok(finished.every(c => c.lapTimes.length + c.lapsDown === laps));
          assert.ok(finished.length >= 36, 'Too many retirements at ' + track);
          const result = classes.map(classId => {
            const group = classification.filter(c => field.entries[c.car].classId === classId);
            return { classId, cars: group.length, winner: field.entries[group[0].car].teamName + ' #' + field.entries[group[0].car].driver.number,
              fastest: Math.min(...group.flatMap(c => c.lapTimes)), lapped: group.filter(c => c.lapsDown).length };
          });
          assert.ok(result[0].fastest < result[1].fastest);
          assert.equal(field.entries[classification[0].car].classId, 'lmp1');
          const row = { track, laps, checksum, minutes: ticks / TICK_RATE / 60, finishers: finished.length, contacts, spins, passes,
            lapping: traffic?.passes, classes: result, seconds: (Date.now() - started) / 1000 };
          raceRows.push(row);
          console.log(stage, 'race', JSON.stringify(row));
          break;
        }
      } finally { session.dispose(); }
    }
  }
  report[stage] = { pace: pace[stage], solo: soloRows, races: raceRows };
}
if (!args.includes('--solo') && !args.includes('--races') && chosen.length === 2) {
  await mkdir('docs/evidence', { recursive: true });
  await writeFile('docs/evidence/lmp1.json', JSON.stringify(report, null, 2) + '\n');
}
