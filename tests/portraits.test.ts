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

test('women have the mix of faces Luke chose, and nobody under 18 wears makeup', () => {
  const women = people.filter(p => p.gender === 'f').map(p => portraitOf(world, p));
  assert.ok(women.length > 50);
  const same = (o: (typeof women)[number], look: object) => drawPortrait(o, 'head') === drawPortrait({ ...o, look: { ...o.look, ...look } }, 'head');
  const share = (look: object, age: number) => women.filter(o => same({ ...o, age }, look)).length / women.length;
  assert.ok(share({ soft: 0 }, 25) < 0.15, 'only a few faces stay as they were');
  assert.ok(share({ makeup: 2 }, 25) > 0.03 && share({ makeup: 2 }, 25) < 0.22, 'a few have full makeup');
  assert.ok(share({ makeup: 0 }, 25) > 0.45 && share({ makeup: 0 }, 25) < 0.75);
  assert.equal(share({ makeup: 0, liner: 0 }, 17), 1);
  const line = 1 - share({ liner: 0 }, 25), wing = share({ liner: 2 }, 25);
  assert.ok(line > 0.3 && line < 0.65 && wing > 0.1 && wing < line, `eyeliner on ${line}, winged on ${wing}`);
});
