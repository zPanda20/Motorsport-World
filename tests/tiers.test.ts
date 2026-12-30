import assert from 'node:assert/strict';
import test from 'node:test';
import { tiers, TUNING, stateOf } from '../src/universe/tiers/index.ts';
import { ctxFor, runSeason, SAMPLE, sampleWorld, takeOver } from '../src/universe/tiers/harness.ts';
import { asText, measure } from '../src/universe/tiers/report.ts';
import { activeIn, entriesIn, teamOrder, teamsIn } from '../src/universe/tiers/util.ts';
import { driversPerCar } from '../src/universe/tiers/build.ts';
import type { World } from '../src/universe/types.ts';

const play = (seed: number, seasons: number) => { const w = sampleWorld(seed); const out = []; for (let i = 0; i < seasons; i++) out.push(runSeason(w, SAMPLE, [tiers])); return { world: w, summaries: out }; };

test('the same seed gives the same world', () => {
  assert.deepEqual(play(7, 4).world, play(7, 4).world);
  assert.notDeepEqual(play(7, 2).world.entries, play(8, 2).world.entries);
});

test('the bottom of the worlds goes down to its home region and each region sends one team up', () => {
  const world = sampleWorld(3);
  const before = { order: teamOrder(world, 'wec', 'gt1', 2000), cars: entriesIn(world, 'wec', 'gt1').length };
  let last: string[] = [];
  const summary = runSeason(world, SAMPLE, [tiers], { beforeWinter: w => { last = teamOrder(w, 'wec', 'gt1', 2000).slice(-3); } });
  const gt1 = summary.movements.filter(m => m.classId === 'gt1');
  const down = gt1.filter(m => m.kind === 'relegated'), up = gt1.filter(m => m.kind === 'promoted');
  assert.equal(up.length, 3);
  assert.deepEqual(new Set(up.map(m => m.from)), new Set(['elms', 'alms', 'aplms']));
  assert.ok(down.length >= 1 && down.length <= 3);
  for (const m of down) {
    assert.ok(last.includes(m.orgId), 'only the last three go down');
    const home = SAMPLE.series.find(s => s.id === m.to)!;
    assert.equal(home.region, world.orgs[m.orgId]!.region);
  }
  assert.ok(entriesIn(world, 'wec', 'gt1').length <= 20);
  assert.ok(before.order.length > 0 && before.cars > 0);
  // Entry lists and entries agree after the moves.
  for (const st of Object.values(world.series)) {
    assert.deepEqual([...st.entryIds].sort(), entriesIn(world, st.id).map(e => e.id).sort());
    assert.equal(new Set(entriesIn(world, st.id).map(e => e.number)).size, entriesIn(world, st.id).length, `race numbers are unique in ${st.id}`);
  }
});

test('a player first in line is asked, and a refusal passes the place on at no cost', () => {
  const run = (accept: boolean | undefined) => {
    const world = sampleWorld(5);
    let champion = '';
    const summary = runSeason(world, SAMPLE, [tiers], {
      beforeWinter: w => {
        // Whoever won the European GT1 title is the player's team for this test; ask again as the module would.
        champion = teamOrder(w, 'elms', 'gt1', 2000)[0]!;
        takeOver(w, champion);
        tiers.seasonEnd!(w, { year: 2000, champions: [], movements: [], retirements: [], rookies: [], transfers: [], rules: [], crowns: [] }, ctxFor(w, SAMPLE));
        const offer = w.inbox.find(i => i.type === 'tiers/promotion-offer' && i.refs.orgId === champion)!;
        assert.ok(offer, 'the offer is in the inbox');
        assert.equal(tiers.stops!(w, ctxFor(w, SAMPLE))?.kind, 'promotion');
        const d = { type: 'tiers/answer-promotion', orgId: champion, seriesId: 'wec', classId: 'gt1', accept: accept ?? true };
        assert.equal(tiers.check!['tiers/answer-promotion']!(w, d, ctxFor(w, SAMPLE)).ok, true);
        if (accept !== undefined) tiers.apply!['tiers/answer-promotion']!(w, d, ctxFor(w, SAMPLE));
      },
    });
    return { world, summary, champion };
  };
  const yes = run(true), no = run(false), silent = run(undefined);
  assert.ok(teamsIn(yes.world, 'wec', 'gt1').includes(yes.champion));
  assert.ok(teamsIn(silent.world, 'wec', 'gt1').includes(silent.champion), 'no answer means the team goes up');
  assert.ok(teamsIn(no.world, 'elms', 'gt1').includes(no.champion));
  assert.ok(no.summary.movements.some(m => m.kind === 'refused' && m.orgId === no.champion));
  assert.ok(no.summary.movements.some(m => m.kind === 'promoted' && m.from === 'elms' && m.classId === 'gt1'), 'the next team took the place');
  assert.equal(no.world.orgs[no.champion]!.reputation, yes.world.orgs[yes.champion]!.reputation);
  assert.ok(no.world.inbox.every(i => i.answered));
});

test('the player keeps their cars when a grid is trimmed and never folds here', () => {
  const world = sampleWorld(2);
  const mine = teamsIn(world, 'stock', 'stock')[5]!;
  takeOver(world, mine);
  world.orgs[mine]!.money = -1e9;
  const cars = entriesIn(world, 'stock', 'stock').filter(e => e.orgId === mine).length;
  for (let i = 0; i < 3; i++) runSeason(world, SAMPLE, [tiers]);
  assert.equal(world.orgs[mine]!.folded, undefined);
  assert.equal(entriesIn(world, 'stock', 'stock').filter(e => e.orgId === mine).length, cars);
});

test('a team out of money folds and its place is filled', () => {
  const world = sampleWorld(4);
  const victim = teamsIn(world, 'gp1', 'gp1').find(id => world.orgs[id]!.kind === 'team')!;
  world.orgs[victim]!.money = -1e9;
  const summary = runSeason(world, SAMPLE, [tiers]);
  assert.equal(world.orgs[victim]!.folded, 2000);
  assert.ok(summary.movements.some(m => m.kind === 'folded' && m.orgId === victim));
  assert.equal(Object.values(world.entries).filter(e => e.orgId === victim).length, 0);
  assert.ok(Object.values(world.contracts).filter(c => c.orgId === victim).every(c => c.ended));
  assert.ok(entriesIn(world, 'gp1', 'gp1').length >= Math.ceil(22 * TUNING.fill.single));
});

test('every seat of the other teams has a driver for the new season, and nobody drives two cars', () => {
  const { world } = play(9, 5);
  const next = world.date.year + 1;
  const live = Object.values(world.contracts).filter(c => c.kind === 'driver' && activeIn(c, next) && c.entryId);
  const seats = Object.values(world.entries).reduce((n, e) => n + driversPerCar(SAMPLE, e.classId), 0);
  assert.equal(live.length, seats);
  assert.equal(new Set(live.map(c => c.personId)).size, live.length);
  assert.equal(new Set(live.map(c => `${c.entryId}:${c.seat}`)).size, live.length);
  for (const c of live) {
    assert.ok(world.entries[c.entryId!], 'the car exists');
    assert.equal(c.seriesId, world.entries[c.entryId!]!.seriesId);
    assert.equal(world.people[c.personId]!.retired, undefined);
  }
  assert.ok(world.history.transfers.some(t => t.kind === 'renewed') && world.history.transfers.some(t => t.kind === 'signed'));
});

test('ten seasons over three seeds: no grid overfills or empties and different teams win', () => {
  const report = measure(SAMPLE, [11, 12, 13], 10, (seed, n, grid) => {
    const world: World = sampleWorld(seed);
    for (let i = 0; i < n; i++) { runSeason(world, SAMPLE, [tiers]); grid(world); }
    assert.ok(stateOf(world).log.some(m => m.kind === 'relegated' && world.orgs[m.orgId]!.kind === 'factory'), 'a factory team went down');
    assert.ok(Object.values(world.series).every(s => s.health >= 5 && s.health <= 100 && s.cycleId));
    return world;
  });
  assert.deepEqual(report.failures, [], asText(report));
  for (const kind of ['promoted', 'relegated', 'entered', 'left', 'folded'] as const) assert.ok(report.moves[kind] > 0, `some teams ${kind}`);
  for (const l of report.lines) assert.ok(l.champions >= 2, `${l.seriesId} ${l.classId} has more than one champion`);
});
