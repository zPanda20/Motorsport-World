import assert from 'node:assert/strict';
import { test } from 'node:test';
import sources from '../content/sources.json' with { type: 'json' };
import cars from '../content/generated/parc-ferme/liveries/stock-car/cars.json' with { type: 'json' };
import { stockField } from '../src/race/stockField.ts';

test('Gen 4 registrations keep matching race numbers, artwork and both model details across seeds', () => {
  const { entries } = stockField({ seed: 27, laps: 12 });
  assert.deepEqual(stockField({ seed: 83, laps: 25 }).entries, entries);
  assert.equal(entries.length, 24);
  assert.equal(new Set(entries.map(e => e.model)).size, 10);
  assert.equal(new Set(entries.map(e => e.organisationId)).size, 12);
  for (const values of [entries.map(e => e.driver.number), entries.map(e => e.driver.id),
    entries.map(e => e.entryId), entries.map(e => e.seatId), entries.map(e => e.livery)])
    assert.equal(new Set<string | number>(values).size, entries.length);
  for (const e of entries) {
    assert.equal(e.classId, 'stock');
    const paint = cars.find(c => c.id === e.model)?.liveries.find(p => p.id === e.livery);
    assert.equal(paint?.name, e.teamName);
    assert.equal(paint?.race, String(e.driver.number));
    for (const suffix of ['.glb', '-far.glb', '-badge.png'])
      assert.ok(Object.hasOwn(sources.sha256, 'parc-ferme/assets/cars/stock-car/' + e.model + suffix));
    assert.ok(Object.hasOwn(sources.sha256, 'parc-ferme/liveries/stock-car/paintings/' + e.livery + '.webp'));
  }
});
