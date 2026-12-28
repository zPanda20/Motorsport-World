import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { Track } from 'race-manager-3d-engine';
import { circuits } from '../src/race/catalogue.ts';
import { mixedLayout } from '../src/race/multiclass.ts';
import { mixedRules } from '../src/rules/mixed.ts';

test('every road course fits the full mixed grid behind the line, clear of other cars and the road edge', async () => {
  const { length, width } = mixedRules.vehicle;
  for (const id of circuits) {
    const file = id === 'hockenheim' ? 'content/hockenheim.json' : 'content/generated/parc-ferme/tracks/' + id + '.json';
    const def = JSON.parse(await readFile(file, 'utf8'));
    const track = new Track(mixedLayout(def, 40));
    const slots = track.gridSlots(), road = track.paths.main;
    assert.equal(track.def.grid.path, 'main', id);
    assert.equal(slots.length, 40, id);
    assert.deepEqual(new Track(mixedLayout(def, 20)).gridSlots(), slots.slice(0, 20), id);
    let previous = road.length - length / 2;
    for (const [i, slot] of slots.entries()) {
      const label = id + ' position ' + (i + 1);
      const { x, z, tx, tz } = slot;
      const { s } = road.project(x, z);
      assert.ok(s < previous, label + ' out of starting order');
      previous = s;
      // Bounding circles cover cars at any heading, including rows around a bend.
      for (const other of slots.slice(0, i)) {
        assert.ok(Math.hypot(x - other.x, z - other.z) > Math.hypot(length, width), label + ' overlaps another car');
      }
      for (const dx of [-length / 2, 0, length / 2]) for (const dz of [-width / 2, width / 2]) {
        const p = road.project(x + dx * tx - dz * tz, z + dx * tz + dz * tx);
        assert.ok(road.halfAt(p.s) > Math.abs(p.lateral), label + ' extends off the road');
        assert.equal(track.surfaceAt('main', p.s), 'asphalt', label);
      }
    }
  }
});
