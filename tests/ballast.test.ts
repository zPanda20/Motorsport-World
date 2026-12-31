// GT3's success ballast: who carries weight, where nobody does, and that it slows the car whoever runs the race.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA } from '../src/universe/data/index.ts';
import { advanceNow, finishRace, newWorld, openRace } from '../src/universe/api.ts';
import { quickRace } from '../src/universe/race.ts';
import { BALLAST, ballastFree, ballastOf, nextBallast } from '../src/series/gt3/ballast.ts';
import { race as racePage } from '../src/view/career/pages/race.ts';
import { none } from '../src/view/career/html.ts';
import type { Page } from '../src/view/career/page.ts';
import type { Id, World } from '../src/universe/types.ts';

const start = (): World => {
  const w = newWorld({ seed: 3, start: 2015, name: 'Watcher', mode: 'spectator' });
  for (const k of Object.keys(w.player.stops) as (keyof World['player']['stops'])[]) w.player.stops[k] = false;
  return w;
};
const to = (w: World, week: number) => advanceNow(w, { until: 'date', date: { year: 2015, week } }).world;
const roundsOf = (w: World, id: Id) => w.calendar.filter(e => e.seriesId === id).sort((a, b) => a.round - b.round);
const kilos = (setup: { rules: Record<string, unknown> }) => setup.rules.ballast as Record<Id, number>;

test('the podium gains weight, fourth and lower lose it, within limits', () => {
  assert.deepEqual([1, 2, 3, 4, 0].map(p => nextBallast(20, p)), [35, 30, 25, 10, 10]);
  assert.equal(nextBallast(BALLAST.max, 1), BALLAST.max);
  assert.equal(nextBallast(5, 9), 0);
  assert.ok(BALLAST.max * BALLAST.perKg < 0.01, 'even the heaviest car stays within one percent');
});

test('the crown jewels are ballast free, and every other GT3 circuit is not', () => {
  assert.ok(ballastFree({ trackId: 'spa' }) && ballastFree({ trackId: 'mount-panorama' }) && ballastFree({ trackId: 'monza', crown: 'le-mans' }));
  assert.ok(!ballastFree({ trackId: 'monza' }));
  for (const id of BALLAST.free) assert.ok(DATA.series.filter(s => s.family === 'gt3').some(s => s.pool.includes(id)), id);
});

test('over a season every GT3 race carries the weight its earlier rounds earned, and other series carry none', () => {
  const w = to(start(), 50);
  let jewels = 0, loaded = 0;
  for (const s of DATA.series.filter(x => x.family === 'gt3')) {
    const kg: Record<Id, number> = {};
    for (const event of roundsOf(w, s.id)) {
      const { setup, result } = w.races[event.resultId!];
      if (ballastFree(event)) { jewels++; assert.deepEqual(kilos(setup), {}); assert.equal(setup.rules.ballastFree, true); continue; }
      const expected = Object.fromEntries(setup.entries.filter(e => kg[e.entryId]).map(e => [e.entryId, kg[e.entryId]]));
      assert.deepEqual(kilos(setup), expected, event.id);
      loaded += Object.keys(expected).length;
      for (const r of result.rows) if (r.status !== 'dns' && r.status !== 'dnq') kg[r.entryId] = nextBallast(kg[r.entryId] ?? 0, r.status === 'finished' ? r.classPosition : 0);
    }
    for (const [id, n] of Object.entries(kg)) assert.equal(ballastOf(w, id), n);
  }
  assert.ok(jewels > 0 && loaded > 50, jewels + ' jewels, ' + loaded + ' loaded cars');
  for (const r of Object.values(w.races)) if (!r.setup.seriesId.startsWith('gt3-')) assert.equal(r.setup.rules.ballast, undefined);
  assert.equal(w.effects.filter(e => e.source.id.startsWith('ballast/')).length, 0, 'no weight is left behind between rounds');
  // A new season starts light.
  const next = advanceNow(w, { until: 'date', date: { year: 2016, week: 2 } }).world;
  assert.ok(Object.keys(next.entries).every(id => ballastOf(next, id) === 0));
});

test('weight slows the car, a watched race counts like any other, and the race page shows the kilos', async () => {
  let w = start();
  const rounds = roundsOf(w, 'gt3-world'), i = rounds.findIndex((e, n) => n > 0 && !ballastFree(e) && !ballastFree(rounds[n - 1]));
  w = to(w, rounds[i].week);
  const ticket = openRace(w, rounds[i].id, 'watch'), kg = kilos(ticket.setup);
  const heavy = Object.entries(kg).sort((a, b) => b[1] - a[1])[0];
  assert.ok(heavy[1] >= 10);
  // The same race without the rule: only the loaded cars are quicker.
  const light = structuredClone(w); light.effects = light.effects.filter(e => !e.source.id.startsWith('ballast/'));
  const without = openRace(light, rounds[i].id, 'watch').setup;
  for (const e of ticket.setup.entries) {
    const free = without.entries.find(x => x.entryId === e.entryId)!.pace;
    assert.ok(Math.abs(e.pace - free * (1 - (kg[e.entryId] ?? 0) * BALLAST.perKg)) < 2e-5, e.entryId);
  }
  const page: Page = { world: w, data: DATA, args: [rounds[i].id], ui: {}, check: () => ({ ok: true }) as never, decide: () => none, advance: () => none, race: () => none, select: () => none, toggle: () => none };
  assert.match(String(racePage(page).body), new RegExp('>' + heavy[1] + ' kg<'));
  // Put a result in by hand, as a race screen does.
  const result = { ...quickRace(ticket.setup, DATA), source: 'watched' as const };
  const after = finishRace(w, ticket, result), winner = result.rows[0].entryId;
  assert.equal(ballastOf(after, winner), nextBallast(kg[winner] ?? 0, 1));
  assert.equal(ballastOf(w, winner), kg[winner] ?? 0, 'the world handed in is not changed');
});
