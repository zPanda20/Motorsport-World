// Every career page draws, with links that lead somewhere, on a new world and after a season.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA } from '../src/universe/data/index.ts';
import { advanceNow, calendarView, check, decide, finishRace, headline, newWorld, openRace, singleRace } from '../src/universe/api.ts';
import type { World } from '../src/universe/types.ts';
import type { Inbox, Decision } from '../src/universe/types.ts';
import { canShow } from '../src/view/raceScreens.ts';
import { answers } from '../src/view/career/owner.ts';
import { personLink } from '../src/view/career/format.ts';
import { html, none } from '../src/view/career/html.ts';
import type { Page } from '../src/view/career/page.ts';
import { drawStage } from '../src/view/career/stage.ts';
import { pages } from '../src/view/career/pages/index.ts';
import { setUp, single } from '../src/view/career/pages/single.ts';
import { trackMap } from '../src/view/career/art.ts';
import { quickRace } from '../src/universe/race.ts';

const pageOf = (world: World, args: string[]): Page => ({
  world, data: DATA, args, ui: {}, check: d => check(world, d),
  decide: (label, d) => { check(world, d); return html`<button>${label}</button>`; },
  advance: label => html`<button>${label}</button>`, race: label => html`<button>${label}</button>`,
  toggle: (label, _on, d) => { assert.ok(check(world, d).ok); return html`<button>${label}</button>`; },
  select: (_n, options) => html`${options.length ? '' : none}`,
});
function tour(world: World) {
  const seen = new Map<string, string>(), queue = [...Object.keys(pages)];
  const perKind = new Map<string, number>();
  while (queue.length) {
    const address = queue.shift()!;
    if (seen.has(address)) continue;
    const [name, ...args] = address.split('/').map(decodeURIComponent);
    assert.ok(name === 'saves' || name === 'single' || Object.hasOwn(pages, name), 'a link leads to an unknown page: ' + address);
    // A few of each kind are enough.
    const n = (perKind.get(name) ?? 0) + 1;
    if (name === 'saves' || name === 'single' || n > 6) continue;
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
      // GP1, R500, GT3 and the endurance classes race in the rain; an oval round of theirs is run once it is dry.
      if (series.screen === 'viewer' && !['gp1', 'r500', 'gt3', 'endurance'].includes(series.runner)) assert.equal(setup.weather, 'dry');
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

test('every track has its outline on the calendar', () => {
  assert.deepEqual(DATA.tracks.filter(t => !String(trackMap(t.id))).map(t => t.id), []);
});
test('time stops only for the races a spectator picked', () => {
  let world = newWorld({ seed: 9, name: 'Test', mode: 'spectator' });
  world = decide(world, { type: 'player/watch', all: 'none' });
  const gp1 = calendarView(world, DATA).filter(e => e.seriesId === 'gp1');
  world = decide(world, { type: 'player/watch', eventId: gp1[2].id, on: true });
  world = decide(world, { type: 'player/watch', eventId: gp1[4].id, on: true });
  // A picked race is never skipped over, whichever button lets time pass.
  const first = advanceNow(world, { until: 'season-end' });
  assert.equal(first.ticket?.setup.eventId, gp1[2].id);
  const second = advanceNow(first.world, { until: 'next-event' });
  assert.equal(second.ticket?.setup.eventId, gp1[4].id);
  assert.equal(calendarView(second.world, DATA).find(e => e.id === gp1[3].id)!.status, 'done', 'the race between them was run');
  const over = advanceNow(second.world, { until: 'next-event' });
  assert.equal(over.stopped.kind, 'season-end');
  // A whole series, with one race left out.
  world = decide(decide(world, { type: 'player/watch', seriesId: 'gp1', on: true }), { type: 'player/watch', eventId: gp1[0].id, on: false });
  assert.equal(advanceNow(world, { until: 'next-event' }).ticket?.setup.eventId, gp1[1].id);
  // Only the Triple Crown.
  const crown = advanceNow(decide(world, { type: 'player/watch', all: 'crown' }), { until: 'stop' });
  assert.equal(crown.stopped.kind, 'crown-jewel');
});
test('one race outside a career can be set up in every series, and shows its result', () => {
  const buttons = (label: string) => html`<button>${label}</button>`;
  for (const def of DATA.series.filter(s => !s.resultsOnly && !s.qualifies)) for (const cycle of def.cycles) {
    const ui: Record<string, string> = { world: '3', series: def.id, cars: cycle.id };
    const { made, track, sky } = setUp(ui);
    assert.equal(canShow(def, track, made.ticket.setup, DATA), true, def.id);
    assert.ok(sky.length && made.ticket.setup.entries.length > 10 && made.ticket.setup.cycleId === cycle.id, def.id + '/' + cycle.id);
    const view = single(pageOf(made.world, []), ui, buttons);
    assert.doesNotMatch(String(view.body) + String(drawStage(made.world, view.title, view.stage)), /undefined|\[object|NaN/);
    const world = finishRace(made.world, made.ticket, { ...quickRace(made.ticket.setup, DATA), source: 'watched' });
    const after = single(pageOf(world, []), ui, buttons, { world, ticket: made.ticket });
    const text = String(after.body) + String(drawStage(world, after.title, after.stage));
    assert.doesNotMatch(text, /undefined|\[object|NaN|<a /);
  }
  const { ticket } = singleRace({ seed: 1, seriesId: 'r500', cycleId: 'r500-05', trackId: 'indianapolis-oval', jewel: true });
  assert.ok(ticket.setup.entries.length > 26, 'the Indy 500 brings its own grid');
});
