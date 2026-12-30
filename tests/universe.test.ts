// The alpha world's foundation: same seed same world, saves, rule years per save, races in and out.
import test from 'node:test';
import assert from 'node:assert/strict';
import { advance, advanceNow, calendarView, check, data, decide, finishRace, headline, newWorld, openRace, personView, sampleWorld, seasonSummary, seriesViews, simulate, standingsOf, teamView } from '../src/universe/api.ts';
import { drawPlan } from '../src/universe/create.ts';
import { quickRace } from '../src/universe/race.ts';
import { memorySaves, toSave, upgrade } from '../src/storage/careers.ts';
import type { World } from '../src/universe/types.ts';

const watcher = (seed: number): World => {
  const w = newWorld({ seed, name: 'Watcher', mode: 'spectator' });
  for (const k of Object.keys(w.player.stops) as (keyof World['player']['stops'])[]) w.player.stops[k] = false;
  return w;
};
// A save is JSON, so worlds are compared as JSON: keys without a value don't count.
const plain = (w: World): World => JSON.parse(JSON.stringify(w));
const to = (w: World, year: number, week: number) => advanceNow(w, { until: 'date', date: { year, week } }).world;

test('a new world has every early 2000s series with a full grid, drivers in every seat and a calendar', () => {
  const w = watcher(11);
  const open = seriesViews(w, data).filter(s => s.open).map(s => s.def.id);
  assert.deepEqual(open, ['gp1', 'r500', 'stock', 'endurance-world', 'endurance-europe', 'endurance-americas', 'endurance-asia-pacific', 'stock-2', 'trucks']);
  const rounds = (id: string) => w.calendar.filter(e => e.seriesId === id).length;
  assert.deepEqual([rounds('gp1'), rounds('r500'), rounds('stock'), rounds('endurance-world'), rounds('endurance-europe')], [18, 16, 22, 8, 8]);
  for (const s of seriesViews(w, data).filter(x => x.open)) {
    for (const c of s.cycle!.classes) assert.equal(s.entries.filter(e => e.classId === c.classId).length, c.cars, s.def.id + ' ' + c.classId);
    for (const e of s.entries) assert.equal(teamView(w, e.orgId).entries.find(x => x.id === e.id)!.drivers.length, data.classes.find(c => c.id === e.classId)!.driversPerCar, e.id);
  }
  // Monaco and the Indy 500 are two weeks apart, and weekends of different series may clash.
  const week = (crown: string) => w.calendar.find(e => e.crown === crown)!.week;
  assert.equal(week('indy-500') - week('monaco'), 2);
  const weeks = w.calendar.map(e => e.week);
  assert.ok(new Set(weeks).size < weeks.length);
  assert.ok(weeks.every(x => x >= 1 && x <= 47));
  // Stock cars have no factory teams, only support levels.
  assert.ok(seriesViews(w, data).find(s => s.def.id === 'stock')!.entries.every(e => e.status === 'independent'));
  assert.ok(seriesViews(w, data).find(s => s.def.id === 'stock')!.entries.some(e => e.support === 3));
});

test('series change rules and open in different years in different saves, inside their windows', () => {
  const plans = Array.from({ length: 24 }, (_, i) => drawPlan(i + 1, data));
  for (const key of ['gp1/gp1-05', 'gp1/gp1-10', 'r500/r500-05', 'r500/r500-10', 'endurance/endurance-10']) {
    const years = new Set(plans.map(p => p.cycles[key]));
    assert.ok(years.size > 1, key + ' always falls in ' + [...years]);
    const cycle = data.series.flatMap(s => s.cycles).find(c => c.id === key.split('/')[1])!;
    for (const y of years) assert.ok(y >= cycle.window.from && y <= cycle.window.to + 2, key + ' ' + y);
  }
  for (const family of ['voltx', 'rallyx']) {
    const years = new Set(plans.map(p => p.opens[family]));
    assert.ok(years.size > 1);
    for (const y of years) assert.ok(y >= 2012 && y <= 2014);
  }
  // Not every series changes in the same year in one save.
  assert.ok(plans.some(p => p.cycles['gp1/gp1-05'] !== p.cycles['r500/r500-05']));
  assert.ok(plans.every(p => p.opens.endurance === 2000 && p.cycles['endurance/endurance-00'] === 2000));
});

test('the quick model gives the same result for the same setup, and every car a row', () => {
  const w = sampleWorld('new');
  const now = to(w, 2000, w.calendar[0].week);
  const event = now.calendar.find(e => e.status === 'open')!;
  const ticket = openRace(now, event.id, 'watch');
  const a = quickRace(ticket.setup, data), b = quickRace(structuredClone(ticket.setup), data);
  assert.deepEqual(a, b);
  assert.equal(a.rows.length, ticket.setup.entries.length);
  assert.deepEqual(a.rows.map(r => r.position), a.rows.map((_, i) => i + 1));
});

test('the same seed gives the same world, and a save reloads and carries on identically', async () => {
  const a = to(watcher(3), 2001, 30), b = to(watcher(3), 2001, 30);
  assert.deepEqual(a, b);
  assert.notDeepEqual(to(watcher(4), 2000, 20).standings, to(watcher(3), 2000, 20).standings);
  const store = memorySaves();
  const mid = to(watcher(3), 2000, 26);
  const info = await store.create('Halfway', mid);
  const loaded = await store.load(info.id);
  assert.deepEqual(plain(loaded), plain(mid));
  // Only the count of steps differs: two advances against one.
  assert.deepEqual({ ...plain(to(loaded, 2001, 30)), revision: 0 }, { ...plain(a), revision: 0 });
  // A stale tab can't overwrite a newer save, and a save from a newer game is refused.
  const later = to(a, 2001, 31);
  await store.write(info.id, later);
  await assert.rejects(store.write(info.id, mid), /newer state/);
  assert.throws(() => upgrade({ ...toSave('x', mid), version: 99 }), /newer version/);
  assert.equal((await store.list())[0].year, 2001);
  const file = await store.exportFile(info.id);
  assert.equal((await store.importFile(JSON.parse(JSON.stringify(file)))).revision, later.revision);
});

test('a season ends with champions, records, money, retirements and rookies, and the next one starts', () => {
  const w = to(watcher(5), 2001, 2);
  const s = seasonSummary(w, 2000);
  assert.equal(s.champions.length, 13);
  assert.ok(s.champions.every(c => c.driverId && c.orgId && c.makeId));
  assert.equal(s.crowns.length, 3);
  assert.ok(s.rookies.length > 10);
  assert.equal(w.history.seasons.filter(r => r.year === 2000).length, 13);
  assert.equal(w.date.year, 2001);
  assert.equal(w.standings.length, 0);
  assert.ok(w.calendar.every(e => e.year === 2001 && e.status !== 'done'));
  assert.ok(Object.keys(w.history.results).length > 100);
  assert.ok(Object.keys(w.history.races).some(id => /r\d+\/race$/.test(id)), 'crown jewels are kept in full');
  const champion = s.champions.find(c => c.seriesId === 'gp1')!;
  const view = personView(w, champion.driverId!);
  assert.equal(view.seasons[0].position, 1);
  assert.ok(headline(w, w.news.find(n => n.type === 'season/champion')!).text.includes('champion'));
  // Every seat is filled again for the new season.
  for (const sv of seriesViews(w, data).filter(x => x.open)) for (const e of sv.entries)
    assert.equal(teamView(w, e.orgId).entries.find(x => x.id === e.id)!.drivers.length, data.classes.find(c => c.id === e.classId)!.driversPerCar, e.id);
});

test('an owner is stopped at their race, can make calls or let staff run it, and the calls are saved', async () => {
  let w = sampleWorld('new');
  assert.deepEqual(w.player.orgIds, ['kingswood-motorsport']);
  assert.ok(calendarView(w, data).some(e => e.mine));
  assert.deepEqual([...w.player.follows].sort(), ['endurance-world', 'gp1']);
  const first = await advance(w, { until: 'next-event' });
  assert.equal(first.stopped.kind, 'my-race');
  const ticket = first.ticket!;
  assert.equal(ticket.mode, 'calls');
  assert.deepEqual(ticket.orgIds, ['kingswood-motorsport']);
  assert.ok(ticket.setup.entries.some(e => e.player));
  // The race comes back from a screen with the player's calls in it.
  const result = quickRace(ticket.setup, data, [{ tick: 120, entryId: ticket.setup.entries.find(e => e.player)!.entryId, kind: 'push' }]);
  w = finishRace(first.world, ticket, { ...result, source: 'played' });
  assert.equal(w.races[ticket.setup.id].result.orders.length, 1);
  assert.equal(w.races[ticket.setup.id].result.source, 'played');
  assert.ok(standingsOf(w, ticket.setup.seriesId)!.drivers.length > 0);
  // The same ticket can't count twice.
  assert.throws(() => finishRace(w, ticket, result), /older state/);
  await assert.rejects(simulate(w, ticket), /older state/);
  // Watching instead: a spectator ticket for the next race of theirs, resolved by staff.
  const second = await advance(w, { until: 'next-event' });
  const watch = openRace(second.world, second.ticket!.setup.eventId, 'watch');
  assert.equal(watch.mode, 'watch');
  const after = await simulate(second.world, watch);
  assert.equal(after.calendar.find(e => e.id === watch.setup.eventId)!.status, 'done');
  // Leaving a race alone and moving on lets staff run it.
  const third = await advance(after, { until: 'next-event' });
  const on = await advance(third.world, { until: 'date', date: { year: third.world.date.year, week: third.world.date.week + 1 } });
  assert.equal(on.world.calendar.find(e => e.id === third.ticket!.setup.eventId)!.status, 'done');
});

test('decisions go through one door', () => {
  const w = sampleWorld('new');
  assert.deepEqual(check(w, { type: 'player/stop', stop: 'my-race', on: false }), { ok: true });
  const off = decide(w, { type: 'player/stop', stop: 'my-race', on: false });
  assert.equal(off.player.stops['my-race'], false);
  assert.equal(w.player.stops['my-race'], true);
  assert.equal(off.revision, w.revision + 1);
  assert.equal(check(w, { type: 'no/such-thing' }).ok, false);
  // A check never writes: it works on a frozen world.
  const frozen = structuredClone(w); (function freeze(o: unknown): void { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } })(frozen);
  assert.deepEqual(check(frozen, { type: 'player/follow', seriesId: 'trucks', on: true }), { ok: true });
  assert.throws(() => decide(w, { type: 'no/such-thing' }));
  assert.ok(decide(w, { type: 'player/follow', seriesId: 'trucks', on: true }).player.follows.includes('trucks'));
});

test('the sample worlds are ready and the same every time', () => {
  const mid = sampleWorld('mid-season'), winter = sampleWorld('winter');
  assert.deepEqual([mid.date.year, mid.date.week, mid.phase], [2001, 24, 'season']);
  assert.deepEqual([winter.date.year, winter.date.week, winter.phase], [2001, 51, 'winter']);
  assert.ok(mid.standings.length > 0 && mid.history.seasons.length === 13);
  assert.ok(seasonSummary(winter, 2001).champions.length === 13);
  assert.deepEqual(sampleWorld('mid-season'), mid);
});
