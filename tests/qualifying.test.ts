// Qualifying formats: every one gives a whole grid, the same each time, and follows its own rules.
import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceNow, data, newWorld, openRace } from '../src/universe/api.ts';
import { formatOf, qualify, qualifyingFormats, qualifyingOf, type QualifyingFormat } from '../src/universe/qualifying.ts';
import type { RaceSetup } from '../src/universe/types.ts';

function setups(): RaceSetup[] {
  let w = newWorld({ seed: 9, name: 'Test', mode: 'spectator' });
  const found = new Map<string, RaceSetup>();
  for (let i = 0; i < 40 && found.size < 5; i++) {
    for (const e of w.calendar.filter(e => e.status === 'open')) {
      const def = data.series.find(s => s.id === e.seriesId)!;
      if (!found.has(def.runner) && ['gp1', 'r500', 'stock', 'gt3', 'endurance'].includes(def.runner)) found.set(def.runner, openRace(w, e.id, 'watch').setup);
    }
    w = advanceNow(w, { until: 'next-event' }).world;
  }
  return [...found.values()];
}
const all = setups();

test('every series with a race in the engine gets its grid from qualifying', () => {
  // GT3 opens years after this career starts.
  assert.ok(all.length >= 4);
  for (const setup of all) {
    const q = qualifyingOf(setup, data);
    assert.ok(q, setup.id);
    assert.deepEqual(q.grid, setup.grid);
    assert.equal(setup.rules.qualifying, q.format);
  }
});

test('every format gives each car one place, the same every time', () => {
  for (const setup of all) for (const format of Object.keys(qualifyingFormats) as QualifyingFormat[]) {
    const q = qualify(setup, data, format);
    assert.deepEqual([...q.grid].sort(), setup.entries.map(e => e.entryId).sort(), setup.id + ' ' + format);
    assert.deepEqual(qualify(structuredClone(setup), data, format), q);
    for (const c of q.classes) for (const stage of c.stages) {
      if (stage.duels) continue;
      const times = stage.rows.map(r => r.ms ?? Infinity);
      assert.deepEqual(times, [...times].sort((a, b) => a - b), stage.name + ' is in order');
    }
    // Laps look like laps of this track: between half a minute and five.
    for (const c of q.classes) for (const row of c.stages[0].rows) if (row.ms !== null) assert.ok(row.ms > 12_000 && row.ms < 300_000, setup.id + ' ' + row.ms);
  }
});

test('classes line up with the quickest class ahead', () => {
  const mixed = all.find(s => new Set(s.entries.map(e => e.classId)).size > 1)!;
  const q = qualify(mixed, data, 'session');
  const classOf = new Map(mixed.entries.map(e => [e.entryId, e.classId]));
  const order = q.grid.map(id => classOf.get(id));
  assert.equal(new Set(order).size, order.filter((c, i) => c !== order[i - 1]).length);
});

test('the knockout sends ten to Q3 and keeps those who dropped out behind them', () => {
  const setup = all.find(s => s.entries.length >= 20 && new Set(s.entries.map(e => e.classId)).size === 1)!;
  const { stages, grid } = qualify(setup, data, 'knockout').classes[0];
  assert.deepEqual(stages.map(s => s.name), ['Q1', 'Q2', 'Q3']);
  assert.equal(stages[2].rows.length, 10);
  assert.deepEqual(grid.slice(0, 10), stages[2].rows.map(r => r.entryId));
  const out2 = stages[1].rows.filter(r => !r.through).map(r => r.entryId);
  assert.deepEqual(grid.slice(10, 10 + out2.length), out2);
});

test('the duels are a bracket of eight, and its winner is on pole', () => {
  const setup = all.find(s => s.entries.length >= 20 && new Set(s.entries.map(e => e.classId)).size === 1)!;
  const { stages, grid } = qualify(setup, data, 'groups-duels').classes[0];
  assert.deepEqual(stages.map(s => s.rows.length).slice(2), [8, 4, 2]);
  const final = stages.at(-1)!;
  assert.deepEqual(grid.slice(0, 2), final.rows.map(r => r.entryId));
  const quarter = new Set(stages[2].rows.map(r => r.entryId));
  assert.deepEqual(new Set(grid.slice(0, 8)), quarter);
  const shoot = qualify(setup, data, 'groups-shootout').classes[0];
  assert.equal(shoot.stages[2].rows.length, 10);
  assert.deepEqual(shoot.grid.slice(0, 10), shoot.stages[2].rows.map(r => r.entryId));
});

test('formats by series and year', () => {
  const gp1 = data.series.find(s => s.runner === 'gp1')!, voltx = data.series.find(s => s.runner === 'voltx')!;
  assert.deepEqual([2001, 2004, 2008].map(y => formatOf(gp1, y)), ['session', 'one-shot', 'knockout']);
  assert.equal(formatOf(voltx, 2016), null);
  assert.equal(formatOf({ ...gp1, qualifying: 'groups-duels' }, 2001), 'groups-duels');
});
