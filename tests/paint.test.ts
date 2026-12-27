import assert from 'node:assert/strict';
import { test } from 'node:test';
import sources from '../content/sources.json' with { type: 'json' };
import { bodies, factorySpec } from '../src/view/factorySpec.ts';
import { customerPaint, drawCustomerPaint } from '../src/view/paint.ts';
import { worksPaint } from '../src/race/worksPaint.ts';
import { roster } from '../src/world/roster.ts';

test('all 37 models have a pinned body and badge, three plate spots and the same C1 layout', () => {
  const root = 'livery-garage/assets/class-1/';
  const ids = Object.keys(sources.sha256).filter(k => k.startsWith(root) && k.endsWith('.glb'))
    .map(k => k.slice(root.length, -4));
  assert.equal(ids.length, 37);
  assert.deepEqual(new Set(ids), new Set(Object.keys(bodies)));
  for (const id of ids) {
    const spec = factorySpec(id);
    assert.ok(Object.hasOwn(sources.sha256, root + 'badges/' + id + '.png'));
    assert.ok(bodies[id].badges.length > 0);
    assert.deepEqual(spec.plates?.map(p => p.name), ['left', 'right', 'roof']);
    assert.deepEqual(spec.layout, factorySpec('mazda').layout);
  }
});

test('each works seat has its own pinned primary livery on its original model', () => {
  assert.deepEqual(new Set(Object.keys(worksPaint)), new Set(Object.keys(bodies)));
  const keys = Object.values(worksPaint).flat();
  assert.equal(new Set(keys).size, 37 * 3);
  for (const key of keys)
    assert.ok(Object.hasOwn(sources.sha256, 'livery-garage/liveries/class-1/' + key + '.webp'));
  for (const seat of roster(54).filter(e => !e.independent))
    assert.ok(worksPaint[seat.model].includes(seat.livery));
});

// Record the projected artwork independently of browser antialiasing and fonts.
function artwork(model: string, team: string) {
  const commands: unknown[][] = [];
  const pen = new Proxy({}, {
    get: (_, key) => (...args: unknown[]) => commands.push([key, ...args]),
    set: (_, key, value) => { commands.push([key, value]); return true; },
  }) as CanvasRenderingContext2D;
  drawCustomerPaint(pen, factorySpec(model).layout!, team);
  return commands;
}

test('twelve independent teams keep distinct five-panel paint across both seats and supplier changes', () => {
  const customers = roster(54).filter(e => e.independent);
  assert.equal(customers.length, 24);
  assert.deepEqual(new Set(customers.map(e => e.driver.team)), new Set(Object.keys(customerPaint)));
  const designs = new Set<string>();
  for (const e of customers) {
    const commands = artwork(e.model, e.driver.team);
    assert.equal(commands.filter(c => c[0] === 'clip').length, 5);
    assert.equal(commands.filter(c => c[0] === 'fillText').length, 2);
    assert.deepEqual(artwork('hyundai', e.driver.team), commands);
    designs.add(JSON.stringify(commands.filter(c => c[0] !== 'fillText')));
  }
  assert.equal(designs.size, 12);
  assert.throws(() => artwork('bmw', 'unknown'), /Unknown customer/);
});
