import assert from 'node:assert/strict';
import test from 'node:test';
import { seedHeats, selectFeature, type HeatResult } from '../src/world/eligibility.ts';

// Assign IDs independently of rank and submit results out of order.
const ids = Array.from({ length: 54 }, (_, i) => 'entry-' + ((i * 17 + 31) % 54));
const timed = ids.map((entryId, i) => ({ entryId, timeMs: 90_000 + i * 100 })).reverse();
const heats = seedHeats(timed);

test('54 entries → P48 through, P49 out, disjoint 24-car odd and even heats', () => {
  assert.deepEqual(heats.a, Array.from({ length: 24 }, (_, i) => ids[2 * i]));
  assert.deepEqual(heats.b, Array.from({ length: 24 }, (_, i) => ids[2 * i + 1]));
  assert.equal(heats.b.at(-1), ids[47]);
  assert.equal(heats.eliminated[0], ids[48]);
  assert.deepEqual(heats.eliminated, ids.slice(48));
  assert.equal(new Set([...heats.a, ...heats.b]).size, 48);
});

test('timed penalty demotes P48 before the heat grids are assigned', () => {
  const adjusted = seedHeats(timed.map(row =>
    row.entryId === ids[47] ? { ...row, penaltyMs: 150 } : row,
  ));
  assert.equal(adjusted.b.at(-1), ids[48]);
  assert.equal(adjusted.eliminated[0], ids[47]);
});

function results(grid: string[], count: number): HeatResult[] {
  return grid.map((entryId, i): HeatResult => i < count
    ? { entryId, status: 'finished', timeMs: 540_000 + i * 1_000 }
    : { entryId, status: 'retired' }).reverse();
}

test('all 625 finisher pairs preserve eligibility, quotas and transfer order', () => {
  let checked = 0;
  for (let a = 0; a <= 24; a++) {
    for (let b = 0; b <= 24; b++) {
      const { automatic, transfers } = selectFeature(heats, results(heats.a, a), results(heats.b, b));
      const field = [...automatic, ...transfers];
      const label = 'A=' + a + ', B=' + b;
      assert.equal(field.length, Math.min(20, a + b), label);
      assert.equal(new Set(field).size, field.length, label);

      // Each heat gets its fastest finishers up to ten plus the other's shortfall.
      const expectedA = heats.a.slice(0, Math.min(a, 10 + Math.max(0, 10 - b)));
      const expectedB = heats.b.slice(0, Math.min(b, 10 + Math.max(0, 10 - a)));
      assert.deepEqual(field.filter(id => heats.a.includes(id)), expectedA, label);
      assert.deepEqual(field.filter(id => heats.b.includes(id)), expectedB, label);
      assert.deepEqual(transfers, [...expectedA.slice(10), ...expectedB.slice(10)], label);
      checked++;
    }
  }
  assert.equal(checked, 625);
});

test('classified retirement, disqualification and non-start are ineligible even with vacancies', () => {
  const a = results(heats.a, 4).reverse();
  a[0] = { entryId: heats.a[0]!, status: 'retired', classified: true };
  a[1] = { entryId: heats.a[1]!, status: 'dsq' };
  a[2] = { entryId: heats.a[2]!, status: 'dns' };
  assert.deepEqual(selectFeature(heats, a, results(heats.b, 0)), {
    automatic: [heats.a[3]], transfers: [],
  });
});

test('heat penalties change P10 and reserve order before transfers, independent of start order', () => {
  const a = results(heats.a, 8);
  const b = results(heats.b, 16).map(row =>
    row.entryId === heats.b[9] ? { ...row, penaltyMs: 3_500 } : row,
  );
  const { automatic, transfers } = selectFeature(heats, a, b);
  assert.deepEqual(automatic.slice(0, 4), [heats.a[0], heats.b[0], heats.a[1], heats.b[1]]);
  assert.equal(automatic.at(-1), heats.b[10]);
  assert.deepEqual(transfers, [heats.b[11], heats.b[12]]);
});

test('zero finishers leave the feature empty', () => {
  assert.deepEqual(selectFeature(heats, results(heats.a, 0), results(heats.b, 0)), {
    automatic: [], transfers: [],
  });
});

test('duplicate, missing and eliminated entries cannot silently change a cut', () => {
  assert.throws(() => seedHeats([...timed.slice(1), timed[1]!]), /54 distinct/);
  const a = results(heats.a, 24);
  const b = results(heats.b, 24);
  assert.throws(() => selectFeature(heats, a.slice(1), b), /Missing/);
  assert.throws(() => selectFeature(heats, [...a, a[0]!], b), /duplicate/);
  assert.throws(() => selectFeature(heats, [{ ...a[0]!, entryId: ids[48]! }, ...a.slice(1)], b), /Unexpected/);
});
