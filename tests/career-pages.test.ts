// Every career page draws, with links that lead somewhere, on a new world and after a season.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA } from '../src/universe/data/index.ts';
import { advanceNow, calendarView, check, headline, newWorld, openRace } from '../src/universe/api.ts';
import type { World } from '../src/universe/types.ts';
import type { Inbox, Decision } from '../src/universe/types.ts';
import { canShow } from '../src/view/raceScreens.ts';
import { answers } from '../src/view/career/owner.ts';
import { personLink } from '../src/view/career/format.ts';
import { html, none } from '../src/view/career/html.ts';
import type { Page } from '../src/view/career/page.ts';
import { drawStage } from '../src/view/career/stage.ts';
import { pages } from '../src/view/career/pages/index.ts';

const pageOf = (world: World, args: string[]): Page => ({
  world, data: DATA, args, ui: {}, check: d => check(world, d),
  decide: (label, d) => { check(world, d); return html`<button>${label}</button>`; },
  advance: label => html`<button>${label}</button>`, race: label => html`<button>${label}</button>`,
  select: (_n, options) => html`${options.length ? '' : none}`,
});
function tour(world: World) {
  const seen = new Map<string, string>(), queue = [...Object.keys(pages)];
  const perKind = new Map<string, number>();
  while (queue.length) {
    const address = queue.shift()!;
    if (seen.has(address)) continue;
    const [name, ...args] = address.split('/').map(decodeURIComponent);
    assert.ok(name === 'saves' || Object.hasOwn(pages, name), 'a link leads to an unknown page: ' + address);
    // A few of each kind are enough.
    const n = (perKind.get(name) ?? 0) + 1;
    if (name === 'saves' || n > 6) continue;
    perKind.set(name, n);
    const view = pages[name](pageOf(world, args));
    const text = view.title + String(view.body) + String(drawStage(world, view.title, view.stage));
    assert.ok(view.title, address + ' has no title');
    assert.doesNotMatch(text, /undefined|\[object|NaN/, address);
    seen.set(address, text);
    for (const [, to] of text.matchAll(/href="#([^"]+)"/g)) queue.push(to);
  }
  return seen;
}

test('career pages draw for an owner and a spectator', () => {
  for (const world of [newWorld({ seed: 5, name: 'Test', mode: 'owner', buy: 'kingswood-motorsport' }), newWorld({ seed: 5, name: 'Test', mode: 'spectator' })]) {
    const seen = tour(world);
    assert.ok(seen.size > 30);
    assert.ok(calendarView(world, DATA).length > 60);
  }
});
test('career pages draw in the winter after a season', () => {
  let world = newWorld({ seed: 6, name: 'Test', mode: 'spectator' });
  world = advanceNow(world, { until: 'season-end' }).world;
  world = advanceNow(world, { until: 'date', date: { year: 2000, week: 51 } }).world;
  const raw = [...world.news, ...world.inbox].filter(n => headline(world, n as typeof world.news[number]).text === n.type.replace(/[/-]/g, ' '));
  assert.deepEqual([...new Set(raw.map(n => n.type))], [], 'news without words');
  assert.ok(world.news.some(n => n.type === 'tiers/promoted'));
  const seen = tour(world);
  assert.match(seen.get('season')!, /Champions/);
  assert.ok([...seen.keys()].some(k => k.startsWith('result/')));
});
test('a promotion offer can be answered from the inbox', () => {
  // Win a regional class in some world: take the team that comes first and own it.
  const first = advanceNow(newWorld({ seed: 7, name: 'Test', mode: 'spectator' }), { until: 'season-end' }).world;
  const champion = first.standings.find(s => s.seriesId === 'endurance-europe' && s.classId === 'gt1')!.teams[0].id;
  let world = newWorld({ seed: 7, name: 'Test', mode: 'owner', buy: champion });
  for (const stop of Object.keys(world.player.stops) as (keyof typeof world.player.stops)[]) world.player.stops[stop] = false;
  world = advanceNow(world, { until: 'date', date: { year: 2000, week: 49 } }).world;
  const item = world.inbox.find((i: Inbox) => i.type === 'tiers/promotion-offer');
  assert.ok(item, 'the champion got no offer');
  assert.match(headline(world, { ...item, weight: 2 }).text, /earned a place in/);
  const sent: Decision[] = [];
  answers({ ...pageOf(world, []), decide: (_label, d) => { sent.push(d); return html``; } }, item);
  assert.equal(sent.length, 2);
  for (const d of sent) assert.deepEqual(check(world, d).ok, true);
});

test('the race page offers only races that a screen can open', () => {
  const world = newWorld({ seed: 3, name: 'Test', mode: 'spectator', start: 2015 });
  const seen = new Set<string>();
  for (const e of world.calendar) {
    const series = DATA.series.find(s => s.id === e.seriesId)!, track = DATA.tracks.find(t => t.id === e.trackId)!;
    e.status = 'open';
    const { setup } = openRace(world, e.id, 'watch');
    if (canShow(series, track, setup, DATA) === true) {
      seen.add(series.runner);
      // GP1, R500 and the endurance classes race in the rain; an oval round of theirs is run once it is dry.
      if (series.screen === 'viewer' && !['gp1', 'r500', 'endurance'].includes(series.runner)) assert.equal(setup.weather, 'dry');
    }
    if (series.runner === 'quick') assert.notEqual(canShow(series, track, setup, DATA), true);
  }
  for (const id of ['gp1', 'r500', 'stock', 'gt3', 'rallyx', 'voltx']) assert.ok(seen.has(id), id + ' can be watched');
});

test('the Triple Crown emblem goes to those who have won all three races, and to nobody else', () => {
  const world = newWorld({ seed: 5, name: 'Test', mode: 'owner', buy: 'kingswood-motorsport' });
  const show = () => { const v = pages.crown(pageOf(world, [])); return String(drawStage(world, v.title, v.stage)) + String(v.body); };
  const other = Object.values(world.orgs).find(o => o.owner !== 'player')!, driver = Object.values(world.people).find(p => p.roles.includes('driver'))!;
  const win = (crown: 'monaco' | 'indy-500' | 'le-mans', orgId: string, year: number) => world.history.crowns.push({ year, crown, eventId: `${orgId}-${crown}`, entryId: 'x', orgId, makeId: 'ferrari', driverIds: [driver.id], classId: 'gp1' });
  win('monaco', other.id, 1996); win('indy-500', other.id, 1997);
  assert.doesNotMatch(show(), /triple-crown/);
  win('le-mans', other.id, 1998);
  assert.match(show(), /triple-crown-mini/);
  assert.doesNotMatch(show(), /triple-crown\.svg/, 'another team won it, not the player');
  assert.match(String(personLink(world, driver.id)), /triple-crown-mini/);
  for (const c of ['monaco', 'indy-500', 'le-mans'] as const) win(c, 'kingswood-motorsport', 1999);
  assert.match(show(), /triple-crown\.svg/);
});
