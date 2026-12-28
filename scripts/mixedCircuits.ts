import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { initPhysics, Track, TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';
import { linesFromJson, unpack } from '../content/generated/parc-ferme/server/src/sim/packedLines.ts';
import { mixedField, mixedLayout, mixedTracks, isMixedTrack, type MixedTrack } from '../src/race/multiclass.ts';
import { startSession } from '../src/race/session.ts';
import { cleanPasses } from '../src/race/cleanPasses.ts';
import { raceControl } from '../src/rules/control.ts';
import { passStats } from './passStats.ts';

await initPhysics();
await mkdir('captures/circuits', { recursive: true });

async function run(id: MixedTrack, size: 20 | 40, seed: 27 | 51 = 27) {
  const file = id === 'hockenheim' ? 'content/hockenheim.json' : 'content/generated/parc-ferme/tracks/' + id + '.json';
  const track = new Track(mixedLayout(JSON.parse(await readFile(file, 'utf8')), size));
  assert.equal(track.def.id, id);
  const lines = linesFromJson(await readFile('content/generated/lmp900-' + id + '.lines', 'utf8'));
  const rules = raceControl('auto', id, size);
  const ctx = { track, rules, slower: new Map(), ...unpack(lines, track) };
  const laps = size === 40 ? 12 : 5;
  const field = mixedField({ track: id, format: 'mixed', model: 'audi', gt: 'viper', size, laps, seed });
  const session = startSession(ctx, false, undefined, field);
  const events: RaceEvent[] = [];
  try {
    assert.ok(session.initial().every(Number.isFinite));
    for (let tick = 1800; ; tick += 1800) {
      const packet = session.advance(tick);
      events.push(...packet.events);
      if (!packet.result) continue;
      const { classification, checksum, traffic } = packet.result;
      assert.equal(classification.length, size);
      assert.ok(traffic);
      const first: number[] = [];
      for (const row of classification) first[row.car] = rules.knobs.startHold + row.lapTimes[0];
      const passes = cleanPasses(events, field.entries, (i, t) =>
        Math.round(t * TICK_RATE) >= Math.round(first[i] * TICK_RATE));
      function stats(id: string) {
        const rows = classification.filter(r => field.entries[r.car].classId === id);
        assert.equal(rows.length, size / 2);
        return { best: Math.min(...rows.flatMap(r => r.lapTimes)),
          passes: passes.filter(e => field.entries[e.cars[0]].classId === id).length };
      }
      const lmp = stats('lmp900'), gt = stats('gt1');
      const count = (type: string) => events.filter(e => e.type === type).length;
      const report = { id, size, laps, seed, checksum, lmp, gt, quick: passStats(events, passes).quick,
        finished: classification.filter(r => r.status === 'finished' && r.lapTimes.length + r.lapsDown === laps).length,
        contacts: count('contact'), spins: count('spin'), barriers: count('barrier'),
        lapping: traffic.passes, crossContacts: traffic.contacts, crossSpins: traffic.spins };
      console.log(JSON.stringify(report));
      await writeFile('captures/circuits/' + id + '-' + size + (seed === 27 ? '' : '-' + seed) + '.json', JSON.stringify(report) + '\n');
      assert.equal(report.finished, size, id);
      assert.ok(lmp.best < gt.best && Number.isFinite(gt.best), id);
      if (size === 40) assert.ok(traffic.passes > 0 && lmp.passes + gt.passes > 0, id);
      return report;
    }
  } finally { session.dispose(); }
}

const subset = process.argv.slice(2);
for (const id of subset.length ? subset : mixedTracks) {
  if (!isMixedTrack(id)) throw Error('Unknown circuit ' + id);
  const full = await run(id, 40);
  // A class may hold station in one start. Require evidence that each class
  // can pass here, retaining both outcomes if a second seed is needed.
  if (!full.lmp.passes || !full.gt.passes) {
    const other = await run(id, 40, 51);
    for (const group of ['lmp', 'gt'] as const) assert.ok(full[group].passes + other[group].passes > 0, id + ' ' + group);
  }
  await run(id, 20);
}
