import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { TICK_RATE } from 'race-manager-3d-engine';
import { mixedField, mixedLayout, mixedSeeds, type MixedTrack, type MixedTrial } from '../src/race/multiclass.ts';
import { prepareContext } from '../src/race/context.ts';
import { startSession } from '../src/race/session.ts';
import { mixedRules } from '../src/rules/mixed.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';

async function check(track: MixedTrack) {
  const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/' + track + '.json', 'utf8'));
  const ctx = { ...await prepareContext(prototypeRules, mixedLayout(def, 40)), rules: mixedRules };
  const slots = ctx.track.gridSlots(), road = ctx.track.paths.main;
  assert.equal(slots.length, 40);
  for (const [i, slot] of slots.entries()) {
    for (const other of slots.slice(0, i))
      assert.ok(Math.hypot(slot.x - other.x, slot.z - other.z) > 6);
    for (const dx of [-2.45, 2.45]) for (const dz of [-1, 1]) {
      const point = road.project(slot.x + dx * slot.tx - dz * slot.tz, slot.z + dx * slot.tz + dz * slot.tx);
      assert.ok(Math.abs(point.lateral) < road.halfAt(point.s), 'Grid corner outside asphalt at ' + i);
    }
  }
  function run(settings: MixedTrial, watched: boolean) {
    const field = mixedField(settings);
    const session = startSession(ctx, watched, undefined, field);
    let firstFlag: number | undefined;
    const step = watched ? 461 : 1800;
    try {
      for (let tick = step; ; tick += step) {
        const packet = session.advance(tick);
        for (const update of packet.traffic ?? []) {
          if (update.first === undefined) continue;
          assert.equal(firstFlag, undefined);
          assert.equal(field.entries[update.first].classId, 'lmp900');
          firstFlag = update.tick / TICK_RATE;
        }
        if (!packet.result) continue;
        const { result } = packet;
        const rows = result.classification;
        assert.equal(rows.length, settings.size);
        assert.ok(rows.every(r => r.status === 'finished' && r.lapTimes.length + r.lapsDown === settings.laps));
        assert.ok(result.traffic && result.traffic.passes > 0 && result.traffic.flagged > 0 && firstFlag);
        const classes = ['lmp900', 'gt1'].map(id => {
          const group = rows.filter(c => field.entries[c.car].classId === id);
          return { id, winner: group[0].entryId, laps: group[0].lapTimes.length,
            lapped: group.filter(c => c.lapsDown > 0).length, fastest: Math.min(...group.flatMap(c => c.lapTimes)) };
        });
        assert.ok(classes[0].fastest < classes[1].fastest);
        return { result, report: { settings, checksum: result.checksum, firstFlag, ...result.traffic, classes } };
      }
    } finally { session.dispose(); }
  }
  const reports = [];
  for (const seed of mixedSeeds) {
    const settings: MixedTrial = { format: 'mixed', track, model: 'audi', gt: 'viper', seed, size: 20, laps: 12 };
    const run1 = run(settings, false);
    const r = run1.report;
    console.log(track, seed, r.checksum, r.firstFlag, r.passes, r.flagged, r.contacts, r.spins, r.classes.map(c => [c.fastest, c.lapped]));
    if (seed === 27 && track === 'spa') assert.deepEqual(run(settings, true), run1);
    if (seed === 27 && track === 'daytona') assert.equal(r.checksum, 'c2e17ba4a1da8044');
    reports.push(r);
  }
  return reports;
}
await mkdir('captures', { recursive: true });
const reports = [...await check('spa'), ...await check('daytona')];
await writeFile('captures/traffic.json', JSON.stringify(reports, null, 2) + '\n');
