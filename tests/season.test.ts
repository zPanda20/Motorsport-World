import { scheduledStop } from '../src/rules/c1/pits.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { grid, heatGrids, newSeason, resolve, restore, snapshot, type Row, type Save, type Season } from '../src/world/season.ts';

test('feature AI retries a missed service before the final lap without changing stay-out plans', () => {
  assert.equal(scheduledStop('race', 8, 7, 16, true), true);
  assert.equal(scheduledStop('race', 8, 0, 16, true), false);
  assert.equal(scheduledStop('race', 16, 7, 16, true), false);
  assert.equal(scheduledStop('race', 8, 7, 16), false);
});

const fixture: Save = JSON.parse(readFileSync('docs/evidence/m3-season.json', 'utf8'));
function submit(s: Season, change?: (rows: Row[]) => void) {
  const w = s.weekends.at(-1)!;
  const stage = s.next!;
  const rows: Row[] = grid(s.size, w, stage).map((entryId, i) =>
    ({ entryId, status: 'finished', timeMs: 1000 + i }));
  change?.(rows);
  return resolve(s, { id: w.id, stage, rows });
}
function retire(row: Row, status: 'dns' | 'dsq' | 'retired' = 'retired') {
  Object.assign(row, { status, timeMs: null });
}

test('three real weekends survive every reload and repeated finish without a second payment', () => {
  let uninterrupted = newSeason();
  let resumed = newSeason();
  for (const event of fixture.log) {
    uninterrupted = resolve(uninterrupted, event);
    resumed = restore(JSON.parse(JSON.stringify(snapshot(resolve(resumed, event)))));
    assert.deepEqual(resumed, uninterrupted);
    assert.equal(resolve(resumed, structuredClone(event)), resumed);
  }
  assert.equal(resumed.next, null);
  assert.equal(resumed.log.length, 15);
  assert.equal(new Set(resumed.standings.payments.map(p => p.roundId + '/' + p.entryId)).size, 162);
  for (const w of resumed.weekends) {
    assert.equal(heatGrids(w).eliminated.length, 6);
    assert.equal(w.a!.filter(r => r.status === 'retired').length, 1);
    assert.equal(w.feature!.length, 20);
  }
  const [first, second] = resumed.standings.drivers.slice(19);
  assert.equal(first.points, 17);
  assert.equal(first.points, second.points);
  assert.deepEqual(first.countback.slice(0, 6), second.countback.slice(0, 6));
  assert.ok(first.countback[6] > second.countback[6]);
});

test('penalties, missing laps and grid order settle timed qualification before the split', () => {
  const s = submit(submit(newSeason()), rows => {
    rows[1].timeMs = rows[0].timeMs;
    rows[47].penaltyMs = 10;
    retire(rows[49], 'dns');
    rows.reverse();
  });
  const ids = s.weekends[0].practice!.map(r => r.entryId);
  const { a, b, eliminated } = heatGrids(s.weekends[0]);
  assert.deepEqual([a[0], b[0], b[23]], [ids[0], ids[1], ids[48]]);
  assert.ok([ids[47], ids[49]].every(x => eliminated.includes(x)));
});

test('reserves transfer after both results, respecting race distance, DSQ and penalties', () => {
  let s = submit(submit(newSeason(24)));
  const { a, b } = heatGrids(s.weekends[0]);
  s = submit(s, rows => {
    retire(rows[0], 'dsq');
    for (const row of rows.slice(9)) retire(row);
  });
  assert.equal(s.weekends[0].transfers, undefined);
  s = submit(restore(snapshot(s)), rows => {
    rows[0].lapsDown = 1;
    rows[1].penaltyMs = 30;
  });
  const w = s.weekends[0];
  assert.equal(w.automatic!.length, 18);
  assert.deepEqual(w.transfers, [b[1], b[0]]);
  assert.deepEqual(grid(24, w, 'feature').slice(0, 2), [a[1], b[2]]);
  assert.equal(submit(s).standings.payments.length, 24);
});

test('no finishers cancel the feature and do not block settlement', () => {
  let s = submit(submit(newSeason(24)));
  for (let i = 0; i < 2; i++) s = submit(s, rows => rows.forEach(r => retire(r)));
  assert.equal(s.next, null);
  assert.deepEqual(s.weekends[0].feature, []);
  assert.equal(s.standings.payments.length, 24);
  assert.deepEqual(restore(snapshot(s)), s);
});

test('reject invalid, conflicting and out-of-order reports', () => {
  const start = newSeason();
  const [p, q] = fixture.log;
  assert.throws(() => resolve(start, q), /order/);
  assert.throws(() => submit(start, rows => { rows[1] = rows[0]; }), /duplicate/);
  assert.throws(() => submit(start, rows => { rows[0].timeMs = null; }), /Invalid/);
  assert.throws(() => submit(start, rows => { rows.pop(); }), /Incomplete/);
  assert.throws(() => resolve(resolve(start, p), { ...p, rows: [] }), /Conflicting/);
  assert.throws(() => restore({ ...fixture, version: 2 } as unknown as Save), /Unsupported/);
});
