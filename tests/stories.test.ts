// Luke's answers on his team pages: homes, rivals, Papa Fox, and RallyX's regions and budgets.
import assert from 'node:assert/strict';
import test from 'node:test';
import { advanceNow, data, headline, newWorld, ownerOf, rivalsOf, teamView } from '../src/universe/api.ts';
import { rivals } from '../src/universe/data/stories.ts';
import { stance } from '../src/universe/owner/people.ts';
import { rallyxSeed } from '../src/series/rallyx/seed.ts';
import { toSave, upgrade } from '../src/storage/careers.ts';
import type { World } from '../src/universe/types.ts';

const make = (start?: number): World => {
  const w = newWorld({ seed: 5, name: 'Watcher', mode: 'spectator', ...(start ? { start } : {}) });
  for (const k of Object.keys(w.player.stops) as (keyof World['player']['stops'])[]) w.player.stops[k] = false;
  return w;
};
const PALANCA = 'palanca-negra-racing';
const principal = (w: World) => teamView(w, PALANCA).staff.filter(s => s.contract.role === 'principal').map(s => s.person.name);

test('teams are at home where Luke put them', () => {
  const w = make(), home = (id: string) => [w.orgs[id].region, w.orgs[id].country];
  assert.deepEqual(home('phantom-talon'), ['europe', 'SWE']);
  assert.deepEqual(home('insurgent-motorsport'), ['europe', 'SUI']);
  assert.deepEqual(home('monarch-works'), ['europe', 'GER']);
  assert.deepEqual(home('joest-racing'), ['europe', 'GER']);
  assert.deepEqual(home('ironmile-racing'), ['americas', 'USA']);
  assert.deepEqual(rivalsOf(w, 'chaparral').map(r => [r.org.id, r.where]), [['hornet-sports', undefined], ['dragon-racing', 'in R500']]);
});

test('Papa Fox owns and runs Palanca Negra, stays for good and cannot be hired away', () => {
  const w = make(), fox = ownerOf(w, PALANCA)!;
  assert.equal(fox.name, 'Papa Fox');
  assert.equal(fox.country, 'ANG');
  assert.deepEqual(principal(w), ['Papa Fox']);
  const s = stance(w, data, fox, { orgId: 'phantom-talon', role: 'principal', salary: 1e6, years: 3 });
  assert.equal(s.willing, 'no');
  assert.match(s.reasons[0], /Owns Palanca Negra/);
  const later = advanceNow(w, { until: 'date', date: { year: 2004, week: 2 } }).world;
  if (!later.orgs[PALANCA].folded) assert.deepEqual(principal(later), ['Papa Fox']);
  assert.equal(later.people[fox.id].retired, undefined);
  for (const n of later.news.filter(x => x.type === 'stories/rivals')) assert.doesNotMatch(headline(later, n).text, /undefined|Someone|NaN/);
  // The player's own Palanca Negra is the player's.
  w.orgs[PALANCA].owner = 'player';
  assert.equal(ownerOf(w, PALANCA), undefined);
});

test('a career from 2015 has RallyX\'s own teams, at home where Luke put them, on their budgets', () => {
  const w = make(2015);
  for (const [a, b] of rivals.filter(r => /mercedes|chromapunk|riftline|palanca/.test(r.join()))) assert.ok(w.orgs[a] && w.orgs[b], a + ' ' + b);
  assert.deepEqual(principal(w), ['Papa Fox']);
  const region = (id: string) => [...new Set(Object.values(w.entries).filter(e => e.orgId === id && e.seriesId.startsWith('rallyx-')).map(e => e.seriesId))].join();
  for (const id of ['phantom-talon', 'joest-racing', 'insurgent-motorsport', 'monarch-works']) assert.equal(region(id), 'rallyx-europe', id);
  assert.equal(region('ironmile-racing'), 'rallyx-americas');
  const { teams } = rallyxSeed();
  for (const id of ['phantom-circuit-racing', 'palanca-negra', 'strakka-racing']) assert.equal(teams.find(t => t.rallyx === id)!.budget, 'middle', id);
  assert.equal(teams.filter(t => t.budget === 'rich').length, 24);
  assert.equal(teams.filter(t => t.budget === 'poor').length, 21);
});

test('a career saved before these answers loads, and gets them', () => {
  const old = JSON.parse(JSON.stringify(make())) as World;
  const fox = ownerOf(old, PALANCA)!;
  delete old.modules.stories;
  fox.name = 'Someone Else';
  Object.assign(old.orgs['insurgent-motorsport'], { region: 'americas', country: 'USA' });
  const w = upgrade(toSave('Old', old));
  assert.deepEqual(principal(w), ['Papa Fox']);
  assert.deepEqual([w.orgs['insurgent-motorsport'].region, w.orgs['insurgent-motorsport'].country], ['europe', 'SUI']);
  // Loading it again changes nothing more.
  assert.deepEqual(upgrade(toSave('Old', w)), w);
});
