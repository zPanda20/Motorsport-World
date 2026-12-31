// Portraits are drawn from the world, never saved: the same person keeps the same face, ages, and wears their team.
import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceNow, newWorld, ownerOf } from '../src/universe/api.ts';
import { drawPortrait } from '../src/view/career/portraits/draw.ts';
import { faceOf, portraitOf } from '../src/view/career/portraits/faces.ts';

const world = newWorld({ seed: 5, name: 'Test', mode: 'spectator' });
const people = Object.values(world.people);

test('everybody has a portrait, at every age', () => {
  assert.ok(people.length > 100);
  people.forEach((p, i) => {
    const o = portraitOf(world, p);
    const svg = drawPortrait({ ...o, age: 16 + i % 70 }, i % 9 ? 'head' : 'figure');
    assert.doesNotMatch(svg, /undefined|NaN|\[object/, p.name + ', ' + p.country);
    if (i % 9) assert.doesNotMatch(svg, /<image|href=/, 'a small face is a picture of its own and can load nothing');
  });
});
test('a face stays the same through a career, and saving changes nothing', () => {
  const later = advanceNow(structuredClone(world), { until: 'season-end' }).world;
  const again = JSON.parse(JSON.stringify(later)) as typeof later;
  let checked = 0;
  for (const p of people) {
    const now = later.people[p.id];
    if (!now) continue;
    const [a, b, c] = [portraitOf(world, p), portraitOf(later, now), portraitOf(again, again.people[p.id])];
    assert.deepEqual([b.id, b.look, b.gender], [a.id, a.look, a.gender]);
    assert.deepEqual(c, b);
    checked++;
  }
  assert.ok(checked > 100);
  const [p] = people, o = portraitOf(world, p);
  assert.equal(drawPortrait(o, 'head'), drawPortrait(structuredClone(o), 'head'));
  assert.notEqual(drawPortrait({ ...o, age: 25 }, 'head'), drawPortrait({ ...o, age: 60 }, 'head'));
});
test('the suit is the team’s', () => {
  const contract = Object.values(world.contracts).find(c => c.kind === 'driver' && !c.ended && !c.guest)!;
  const p = world.people[contract.personId], before = portraitOf(world, p, contract.orgId);
  assert.equal(before.suit.id, contract.orgId);
  const moved = structuredClone(world), other = Object.values(moved.orgs).find(o => o.id !== contract.orgId)!;
  for (const c of Object.values(moved.contracts)) if (c.personId === p.id) c.orgId = other.id;
  const after = portraitOf(moved, moved.people[p.id]);
  assert.equal(after.suit.id, other.id);
  assert.deepEqual(after.look, before.look);
  for (const c of Object.values(moved.contracts)) if (c.personId === p.id) c.ended = moved.date;
  const free = structuredClone(moved);
  assert.equal(portraitOf(free, free.people[p.id]).suit.id, 'free');
});
test('Papa Fox looks as Luke approved him', () => {
  const fox = ownerOf(world, 'palanca-negra-racing')!, o = portraitOf(world, fox);
  assert.equal(o.id, 'papa-fox');
  assert.deepEqual([o.look.beard, o.look.style, o.look.skin, o.suit.id], ['long', 'buzz', 1, 'palanca-negra-racing']);
  assert.match(String(faceOf(world, fox.id)), /data-face/);
});
