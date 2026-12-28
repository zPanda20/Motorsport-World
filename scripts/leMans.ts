import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { TICK_RATE } from 'race-manager-3d-engine';
import { prepareContext } from '../src/race/context.ts';
import { mixedField, mixedLayout, type MixedTrial } from '../src/race/multiclass.ts';
import { startSession } from '../src/race/session.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { raceControl } from '../src/rules/control.ts';

const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/le-mans.json', 'utf8'));
const reports = [];
for (const [size, laps] of [[20, 5], [40, 12]] as const) {
  const settings: MixedTrial = { format: 'mixed', track: 'le-mans', seed: 27, model: 'audi', gt: 'viper', size, laps };
  const field = mixedField(settings);
  const ctx = { ...await prepareContext(prototypeRules, mixedLayout(def, size)), rules: raceControl('auto', settings.track, size) };
  const road = ctx.track.paths.main, slots = ctx.track.gridSlots();
  assert.equal(slots.length, size);
  const { length, width } = ctx.rules.vehicle;
  let margin = Infinity;
  for (const [i, slot] of slots.entries()) {
    for (const other of slots.slice(0, i))
      assert.ok(Math.hypot(slot.x - other.x, slot.z - other.z) > Math.hypot(length, width));
    for (const dx of [-length / 2, length / 2]) for (const dz of [-width / 2, width / 2]) {
      const point = road.project(slot.x + dx * slot.tx - dz * slot.tz, slot.z + dx * slot.tz + dz * slot.tx);
      margin = Math.min(margin, road.halfAt(point.s) - Math.abs(point.lateral));
    }
  }
  assert.ok(margin > 0, 'Le Mans grid extends beyond the road');
  const session = startSession(ctx, false, undefined, field);
  let firstFlag: number | undefined;
  let contacts = 0, spins = 0, barriers = 0;
  try {
    for (let tick = 30 * TICK_RATE; ; tick += 30 * TICK_RATE) {
      const packet = session.advance(tick);
      for (const event of packet.events) {
        if (event.type === 'contact') contacts++;
        if (event.type === 'spin') spins++;
        if (event.type === 'barrier') barriers++;
      }
      for (const update of packet.traffic ?? []) {
        if (update.first === undefined) continue;
        assert.equal(field.entries[update.first].classId, 'lmp900');
        firstFlag = update.tick / TICK_RATE;
      }
      if (!packet.result) continue;
      const { classification, checksum, traffic, ticks } = packet.result;
      assert.equal(classification.length, size);
      assert.ok(classification.every(c => c.status === 'finished' && c.lapTimes.length + c.lapsDown === laps));
      const classes = ['lmp900', 'gt1'].map(id => {
        const group = classification.filter(c => field.entries[c.car].classId === id);
        assert.equal(group.length, size / 2);
        return { id, winner: group[0].entryId, laps: group[0].lapTimes.length,
          fastest: Math.min(...group.flatMap(c => c.lapTimes)), lapped: group.filter(c => c.lapsDown).length };
      });
      assert.equal(classes[0].laps, laps);
      assert.ok(classes[0].fastest < classes[1].fastest);
      if (laps === 12) assert.ok(firstFlag && traffic && traffic.flagged > 0 && traffic.passes > 0 && classes[1].lapped);
      const report = { settings, checksum, seconds: ticks / TICK_RATE, margin, firstFlag, traffic, contacts, spins, barriers, classes };
      console.log(report);
      reports.push(report);
      break;
    }
  } finally { session.dispose(); }
}
await mkdir('captures', { recursive: true });
await writeFile('captures/le-mans.json', JSON.stringify(reports, null, 2) + '\n');
