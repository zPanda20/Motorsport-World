import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { initPhysics, Track, TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';
import { linesFromJson, unpack } from '../content/generated/parc-ferme/server/src/sim/packedLines.ts';
import { circuits, type Layout } from '../src/race/catalogue.ts';
import { cleanPasses } from '../src/race/cleanPasses.ts';
import { trialContext, trialField } from '../src/race/trial.ts';
import { c1Rules } from '../src/rules/c1/rules.ts';
import { startSession } from '../src/race/session.ts';
import { passStats } from './passStats.ts';

await initPhysics();
await mkdir('captures', { recursive: true });

async function check(id: Layout, format: 'works' | 'customer' = 'works') {
  // Match the browser worker's packed C1 line, including the original Hockenheim layout.
  const file = id === 'hockenheim' ? 'content/hockenheim.json' : 'content/generated/parc-ferme/tracks/' + id + '.json';
  const track = new Track(JSON.parse(await readFile(file, 'utf8')));
  assert.equal(track.def.id, id);
  const packed = linesFromJson(await readFile('content/generated/' + id + '.lines', 'utf8'));
  const trial = { track: id, model: 'lexus', format } as const;
  const ctx = trialContext({ track, rules: c1Rules, slower: new Map(), ...unpack(packed, track) }, trial);
  const field = trialField(trial);
  const session = startSession(ctx, false, undefined, field);
  const events: RaceEvent[] = [];
  try {
    assert.ok(session.initial().every(Number.isFinite));
    for (let tick = 1200; ; tick += 1200) {
      const packet = session.advance(tick);
      events.push(...packet.events);
      if (!packet.result) continue;
      const { classification, checksum } = packet.result;
      assert.equal(classification.length, field.entries.length);
      const finished = classification.filter(c => c.status === 'finished').length;
      assert.equal(finished, field.entries.length, id);
      const lapOne: number[] = [];
      for (const row of classification) lapOne[row.car] = ctx.rules.knobs.startHold + row.lapTimes[0];
      const clean = cleanPasses(events, field.entries, (i, t) => Math.round(t * TICK_RATE) >= Math.round(lapOne[i] * TICK_RATE));
      assert.ok(clean.length > 0, id + ' has no clean racing after lap one');
      const count = (type: string) => events.filter(e => e.type === type).length;
      const opening = events.filter(e => e.cars.length && e.t < lapOne[e.cars[0]]);
      const start = (type: string) => opening.filter(e => e.type === type).length;
      return { id, format, opening: { contacts: start('contact'), barriers: start('barrier'), spins: start('spin') },
        finished, checksum, clean: clean.length, ...passStats(events, clean),
        contacts: count('contact'), spins: count('spin'), off: count('off'), barriers: count('barrier') };
    }
  } finally { session.dispose(); }
}

const output = [];
const street = process.argv.includes('--surfers');
const subset = (street ? ['surfers-paradise'] : process.argv.slice(2)).map(id => {
  const layout = circuits.find(layout => layout === id);
  assert.ok(layout, 'Unknown layout ' + id);
  return layout;
});
for (const id of subset.length ? subset : circuits) {
  const result = await check(id);
  console.log(JSON.stringify(result));
  output.push(result);
}
if (street) {
  output.push(await check('surfers-paradise', 'customer'));
  console.log(JSON.stringify(output[1]));
  const before: typeof output = JSON.parse(await readFile('docs/evidence/surfers-baseline.json', 'utf8'));
  for (const [index, row] of output.entries()) {
    assert.equal(row.format, before[index].format);
    assert.ok(row.opening.contacts < before[index].opening.contacts);
    assert.ok(row.opening.barriers < before[index].opening.barriers);
    assert.ok(row.opening.spins <= before[index].opening.spins);
    assert.ok(row.clean > before[index].clean);
  }
  await writeFile('captures/surfers.json', JSON.stringify(output, null, 2) + '\n');
}
if (!subset.length) await writeFile('captures/c1-circuits.json', JSON.stringify(output, null, 2) + '\n');
