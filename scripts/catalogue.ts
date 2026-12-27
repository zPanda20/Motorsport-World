import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { initPhysics, Track } from 'race-manager-3d-engine';
import { linesFromJson, unpack } from '../content/generated/parc-ferme/server/src/sim/packedLines.ts';
import { circuits, models, type Layout } from '../src/race/catalogue.ts';
import { trialContext, trialField, type Trial } from '../src/race/trial.ts';
import { c1Rules } from '../src/rules/c1/rules.ts';
import { startSession } from '../src/race/session.ts';

await initPhysics();
await mkdir('captures', { recursive: true });
async function check(id: Layout, format: Trial['format']) {
  const file = id === 'hockenheim' ? 'content/hockenheim.json' : 'content/generated/parc-ferme/tracks/' + id + '.json';
  const track = new Track(JSON.parse(await readFile(file, 'utf8')));
  assert.equal(track.def.id, id);
  assert.equal(track.def.grid?.slots, 24);
  const packed = linesFromJson(await readFile('content/generated/' + id + '.lines', 'utf8'));
  const trial = { track: id, model: 'lexus', format } as const;
  const ctx = trialContext({ track, rules: c1Rules, slower: new Map(), ...unpack(packed, track) }, trial);
  const field = trialField(trial);
  const session = startSession(ctx, false, undefined, field);
  const events = [];
  try {
    assert.ok(session.initial().every(Number.isFinite));
    for (let tick = 1200; ; tick += 1200) {
      const packet = session.advance(tick);
      events.push(...packet.events);
      if (!packet.result) continue;
      const { classification, checksum } = packet.result;
      assert.equal(classification.length, field.entries.length);
      const stops = events.filter(e => e.type === 'pit-release');
      const exits = events.filter(e => e.type === 'pit-out');
      const passes = events.filter(e => e.type === 'overtake');
      assert.equal(stops.length, exits.length);
      if (format === 'pit') {
        for (const phase of [stops, exits]) {
          assert.equal(phase.length, field.entries.length);
          assert.equal(new Set(phase.map(e => e.cars[0])).size, field.entries.length);
        }
      }
      const finished = classification.filter(c => c.status === 'finished').length;
      assert.equal(finished, field.entries.length, id + ' ' + format);
      const last = passes.at(-1);
      return { id, format, cars: classification.length, finished, checksum, stops: stops.length,
        queue: Math.max(0, ...stops.map(e => e.value ?? 0)), passes: passes.length,
        lastPass: last && [last.t, ...last.cars], winnerSeconds: classification[0].finishTime };
    }
  } finally { session.dispose(); }
}

const output = [];
const subset = process.argv.slice(2) as Layout[];
for (const id of subset.length ? subset : circuits) {
  const modes: Trial['format'][] = id === 'hockenheim' ? ['works', 'pit', 'customer', 'feature'] : ['pit'];
  for (const format of modes) {
    const result = await check(id, format);
    console.log(JSON.stringify(result));
    output.push(result);
  }
}
if (!subset.length) await writeFile('captures/m6-races.json', JSON.stringify({ models, output }, null, 2));
