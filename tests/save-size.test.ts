// A career lasts decades: saves have to stay small, come back whole, and old ones have to keep opening.
import assert from 'node:assert/strict';
import test from 'node:test';
import { memorySaves, toSave, upgrade } from '../src/storage/careers.ts';
import { advanceNow, newWorld, raceRows } from '../src/universe/api.ts';
import { packRows, unpackRows } from '../src/universe/rows.ts';
import type { ResultRow } from '../src/universe/types.ts';

const rows: ResultRow[] = [
  { entryId: 'a/gp1/1', classId: 'gp1', driverIds: ['p-1', 'p-2'], position: 1, classPosition: 1, status: 'finished', laps: 60, timeMs: 5400123 },
  { entryId: 'entry-4', classId: 'gp1', driverIds: ['p-3'], position: 2, classPosition: 2, status: 'retired', laps: 0, timeMs: null, reason: 'gearbox | oil' },
  { entryId: 'b/gp1/1', classId: 'gp1', driverIds: [], position: 3, classPosition: 3, status: 'dnq', laps: 0, timeMs: 0 },
];
test('old race rows are packed and come back the same', () => {
  assert.deepEqual(unpackRows(packRows(rows)), rows);
  assert.deepEqual(unpackRows(rows), rows, 'rows of an older save are read as they are');
  assert.deepEqual(unpackRows(packRows([])), []);
});

test('races of past seasons keep their rows, worn off effects go, and an older save opens', async () => {
  let w = newWorld({ seed: 9, name: 'Test', mode: 'spectator' });
  w = advanceNow(w, { until: 'date', date: { year: 2000, week: 52 } }).world;
  const before = Object.fromEntries(Object.entries(w.races).map(([id, r]) => [id, r.result.rows]));
  const next = advanceNow(w, { until: 'date', date: { year: 2001, week: 3 } }).world;
  assert.ok(Object.keys(before).length > 100);
  for (const [id, was] of Object.entries(before)) {
    const now = raceRows(next, id)!;
    assert.deepEqual(now.map(r => [r.entryId, r.position, r.status, r.timeMs, r.driverIds]), was.map(r => [r.entryId, r.position, r.status, r.timeMs, r.driverIds]));
  }
  assert.ok(next.effects.every(e => !e.until || e.until.year >= 2001));
  // The same career as an earlier version of the game saved it.
  const older = structuredClone(next);
  for (const id of Object.keys(older.history.results)) older.history.results[id] = raceRows(next, id)!;
  assert.deepEqual(upgrade(toSave('Old', older)).history.results, next.history.results);
  // Out to a file and back in, and it carries on the same.
  const store = memorySaves(), a = await store.create('One', next);
  const b = await store.importFile(JSON.parse(JSON.stringify(await store.exportFile(a.id))));
  assert.equal((await store.list()).length, 2);
  assert.ok(!('seed' in (await store.list())[0]));
  const to = { until: 'date', date: { year: 2001, week: 12 } } as const;
  const plain = (x: unknown) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(plain(advanceNow(await store.load(b.id), to).world), plain(advanceNow(next, to).world));
  await assert.rejects(store.write(a.id, w), /newer state/);
});
