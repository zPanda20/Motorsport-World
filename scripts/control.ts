import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRace, step, raceChecksum, raceResults, TICK_RATE } from 'race-manager-3d-engine';
import { prepareContext } from '../src/race/context.ts';
import { mixedField, mixedLayout, type MixedTrial } from '../src/race/multiclass.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { raceControl } from '../src/rules/control.ts';

const settings: MixedTrial = { format: 'mixed', track: 'le-mans', seed: 27, model: 'audi', gt: 'viper', size: 40, laps: 5 };
const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/le-mans.json', 'utf8'));
const ctx = { ...await prepareContext(prototypeRules, mixedLayout(def, settings.size)), rules: raceControl('demo', settings.track, settings.size) };
const race = createRace(ctx, mixedField(settings), { frames: 'none' });
const observations: { seconds: number; phase: number; local: number; leader: number;
  speed: number; max: number; gap: number; spread: number }[] = [];
const incidents: Record<string, number> = {};
try {
  while (!race.finished) {
    const { events } = step(race, []);
    const seconds = race.tick / TICK_RATE;
    for (const e of events) {
      if (seconds >= 165 || !['spin','contact','off','barrier','overtake'].includes(e.type)) continue;
      // Use order-change time. Confirmation can lag the move by eight seconds.
      const tick = Math.round(e.t * TICK_RATE);
      const protectedRun = (tick >= 60 * TICK_RATE && tick < 80 * TICK_RATE) ||
        (tick >= 90 * TICK_RATE && tick < 152 * TICK_RATE);
      const key = e.type + (protectedRun ? '-neutralised' : '-other');
      incidents[key] = (incidents[key] ?? 0) + 1;
    }
    if ([32, 36, 50, 70, 84, 95, 110, 125, 140, 148, 156].includes(seconds)) {
      const cars = race.cars;
      const lead = cars[race.state.leader];
      const sample = { seconds, phase: race.state.phase, local: race.state.signals.filter((f: number) => f === 2).length,
        leader: lead.entry.driver.number, speed: lead.v, max: Math.max(...cars.map(c => c.v)),
        gap: race.state.phase >= 4 ? race.state.distance - lead.progress : 0,
        spread: lead.progress - Math.min(...cars.map(c => c.progress)) };
      observations.push(sample);
      console.log(seconds, sample.phase, sample.local, sample.leader, sample.speed.toFixed(2),
        sample.max.toFixed(2), sample.gap.toFixed(2), sample.spread.toFixed(1));
    }
    assert.ok(seconds < 460 * settings.laps);
  }
  const results = raceResults(race);
  const sampleAt = (seconds: number) => observations.find(o => o.seconds === seconds)!;
  assert.ok(sampleAt(36).local > 0 && sampleAt(36).local < settings.size);
  assert.ok(sampleAt(70).phase === 3 && sampleAt(70).max <= 80 / 3.6 + 0.1);
  assert.ok(sampleAt(84).phase === 0 && sampleAt(84).speed > 30);
  assert.ok(sampleAt(140).phase === 4 && sampleAt(140).spread < sampleAt(95).spread);
  assert.ok(sampleAt(140).gap > 10 && sampleAt(140).gap < 30);
  assert.equal(sampleAt(148).phase, 5);
  assert.ok(sampleAt(156).phase === 0 && sampleAt(156).speed > 30);
  const report = { settings, checksum: raceChecksum(race), seconds: race.tick / TICK_RATE, observations, incidents };
  console.log(report.checksum, report.seconds, incidents);
  assert.equal(incidents['overtake-neutralised'] ?? 0, 0);
  assert.equal(results.length, settings.size);
  assert.ok(results.every(r => r.status === 'finished' && r.lapTimes.length + r.lapsDown === settings.laps));
  await mkdir('captures', { recursive: true });
  await writeFile('captures/control.json', JSON.stringify(report, null, 2) + '\n');
} finally { race.dispose(); }
