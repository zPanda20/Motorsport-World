import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eventsFor, inspect, series, settle, type Assignment, type OverlapSave, type Pair } from '../src/world/overlap.ts';
import { roster } from '../src/world/roster.ts';
import type { Report } from '../src/world/season.ts';

const empty: OverlapSave = { version: 1, log: [] };
function results(round: number, assignment: Assignment): Pair {
  const events = eventsFor(round, assignment);
  function report({ id, stage, field }: typeof events.cup): Report {
    return { id, stage, checksum: '0123456789abcdef',
      rows: field.entries.map(({ entryId }, i) => ({ entryId, status: 'finished', timeMs: 500000 + i })) };
  }
  return { cup: report(events.cup), trophy: report(events.trophy) };
}

test('simultaneous C1 grids share Mazda but have separate drivers, cars, programmes and appointments', () => {
  const first = eventsFor(0, 'cup');
  const last = eventsFor(1, 'trophy');
  const races = [...Object.values(first), ...Object.values(last)];
  assert.deepEqual(races.map(e => e.track), ['hockenheim', 'fuji', 'fuji', 'hockenheim']);
  assert.equal(new Set(races.map(e => e.id)).size, 4);
  assert.ok(races.every(e => e.stage === 'b' && !e.career && e.field.laps === 5 && e.field.entries.length === 12));
  const all = Object.values(first).flatMap(e => e.field.entries);
  assert.equal(new Set(all.map(e => e.programmeId)).size, 8);
  for (const ids of [all.map(e => e.entryId), all.map(e => e.seatId), all.map(e => e.driver.number)]) {
    assert.equal(new Set<string | number>(ids).size, 24);
  }
  assert.deepEqual(all.map(e => e.driver.id).sort(), roster(54).slice(0, 24).map(e => e.driver.id).sort());
  for (const key of series) {
    const grid = first[key].field.entries;
    assert.deepEqual(grid.map(e => e.entryId), last[key].field.entries.map(e => e.entryId));
    const works = grid.filter(e => e.organisationId === 'mazda-motorsports');
    assert.deepEqual(works.map(e => e.livery), [1, 2, 3].map(i => 'mazda-motorsports-' + i));
    assert.ok(works.every(e => e.model === 'mazda' && e.driver.team === e.organisationId));
  }
  for (const assignment of [...series, 'none'] as const) {
    const events = eventsFor(0, assignment);
    for (const key of series) for (const e of events[key].field.entries) {
      assert.equal(e.calls.preparation ?? 0, assignment === key && e.model === 'mazda' ? 0.005 : 0);
    }
  }
});

test('two tables and a single Mazda ledger rebuild from complete pairs only', () => {
  const pair = results(0, 'cup');
  const first = settle(empty, 'cup', pair);
  pair.cup.rows.pop();
  assert.equal(inspect(empty).balance, 100);
  const saved = settle(first, 'none', results(1, 'none'));
  const state = inspect(saved);
  assert.deepEqual(state, inspect(JSON.parse(JSON.stringify(saved))));
  assert.deepEqual(state.ledger, [
    { cost: 50, income: { cup: 30, trophy: 24 }, balance: 104 },
    { cost: 20, income: { cup: 30, trophy: 24 }, balance: 138 },
  ]);
  assert.equal(state.balance, 138);
  for (const key of series) {
    assert.deepEqual(state.tables[key].map(row => row.points), Array.from({ length: 12 }, (_, i) => 30 - 2 * i));
  }
  assert.throws(() => settle(first, 'cup', results(0, 'cup')));
  assert.throws(() => settle(saved, 'none', results(1, 'none')));
});

test('distance, penalties, retirements and wins count towards the correct programme', () => {
  const pair = results(0, 'none');
  const [leader, second, third] = pair.cup.rows;
  leader.penaltyMs = 4;
  second.lapsDown = 1;
  Object.assign(third, { status: 'retired', timeMs: null });
  const state = inspect(settle(empty, 'none', pair));
  assert.equal(state.tables.cup[1].seat.entryId, leader.entryId);
  assert.equal(state.tables.cup.at(-1)!.points, 0);
  assert.equal(state.tables.cup.at(-2)!.seat.entryId, second.entryId);
  const next = results(1, 'none');
  next.cup.rows[3].timeMs = 499999;
  next.cup.rows[0].penaltyMs = 2;
  const tied = inspect(settle(settle(empty, 'none', results(0, 'none')), 'none', next));
  assert.equal(tied.tables.cup[0].seat.entryId, leader.entryId);
  assert.equal(tied.tables.cup[0].points, tied.tables.cup[1].points);
});

test('reject double booking, bad versions, missing, duplicate, crossed and stale results on load or delivery', () => {
  assert.throws(() => eventsFor(0, 'both' as Assignment));
  assert.throws(() => eventsFor(2, 'none'));
  assert.throws(() => inspect({ version: 2, log: [] } as unknown as OverlapSave));
  for (const damage of [
    (p: Pair) => { Reflect.deleteProperty(p, 'trophy'); },
    (p: Pair) => { p.cup = p.trophy; },
    (p: Pair) => { p.cup.rows.pop(); },
    (p: Pair) => { p.trophy.rows[0] = p.trophy.rows[1]; },
    (p: Pair) => { p.trophy.rows[0] = p.cup.rows[0]; },
    (p: Pair) => { p.cup.rows[2].timeMs = -1; },
    (p: Pair) => { p.cup.stage = 'feature'; },
    (p: Pair) => { p.trophy.checksum = ''; },
    (p: Pair) => { p.trophy = results(1, 'cup').trophy; },
    (p: Pair) => { p.cup = results(0, 'trophy').cup; },
  ]) {
    const reports = results(0, 'cup');
    damage(reports);
    assert.throws(() => settle(empty, 'cup', reports));
    assert.throws(() => inspect({ version: 1, log: [{ assignment: 'cup', reports }] }));
  }
});
