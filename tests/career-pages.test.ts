// Every career page draws, with links that lead somewhere, on a new world and after a season.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DATA } from '../src/universe/data/index.ts';
import { advanceNow, calendarView, check, newWorld } from '../src/universe/api.ts';
import type { World } from '../src/universe/types.ts';
import { html, none } from '../src/view/career/html.ts';
import type { Page } from '../src/view/career/page.ts';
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
    const text = view.title + String(view.body);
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
  const seen = tour(world);
  assert.match(seen.get('season')!, /Champions/);
  assert.ok([...seen.keys()].some(k => k.startsWith('result/')));
});
