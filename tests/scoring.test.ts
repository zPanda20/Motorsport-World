import assert from 'node:assert/strict';
import test from 'node:test';
import { points, score, type Competitor, type Finish, type Round } from '../src/world/scoring.ts';
import { seedHeats, selectFeature, type HeatResult } from '../src/world/eligibility.ts';

const entries: Competitor[] = Array.from({ length: 54 }, (_, i) => ({
  entryId: 'seat-' + i,
  driver: { id: 'driver-' + i },
  organisationId: 'team-' + Math.floor(i / 3),
  make: 'make-' + (i % 6),
  independent: i >= 30,
}));
const ids = entries.map(e => e.entryId);
const finish = (entryId: string): Finish => ({ entryId, status: 'finished' });
const timed = ids.map((entryId, i) => ({ entryId, timeMs: 90000 + i }));
const grids = seedHeats(timed);

function fixture(): Round {
  const classify = (id: string, i: number): HeatResult => ({ ...finish(id), status: 'finished', timeMs: 10000 + i });
  const a = grids.a.map(classify), b = grids.b.map(classify);
  const field = selectFeature(grids, a, b);
  return { id: 'Hockenheim', qualifying: ids, a, b, feature: field.automatic.map(finish) };
}

test('P15 scores, P16 misses and timed eliminations keep their prize', () => {
  for (const stage of ['a', 'b', 'feature'] as const) {
    assert.equal(points(stage, 15, 'finished'), stage === 'feature' ? 2 : 1);
    assert.equal(points(stage, 16, 'finished'), 0);
    for (const status of ['retired', 'dns', 'dsq'] as const) assert.equal(points(stage, 1, status), 0);
  }
  const { drivers, payments } = score(entries, [fixture()]);
  const total = (i: number) => drivers.find(row => row.id === entries[i].driver.id)!.points;
  assert.equal(total(0), 55);
  assert.equal(total(28), 1);
  assert.equal(total(29), 1);
  assert.equal(total(30), 0);
  assert.equal(total(31), 0);
  assert.equal(payments.length, 54);
  assert.deepEqual(payments.map(p => p.entryId), ids);
  assert.deepEqual(payments.at(-1), { roundId: 'Hockenheim', entryId: ids[53], rank: 54, amount: 100 });
});

test('24-entry fixture counts two per team and make in each race including customers', () => {
  const grid = entries.slice(0, 24).map((e, i) => ({
    ...e, make: i < 5 ? 'shared' : 'other', independent: i >= 3 && i < 15,
    organisationId: i < 3 ? 'works' : i < 15 ? 'private-' + Math.floor((i - 3) / 2) : e.organisationId,
  }));
  const round = fixture();
  round.qualifying = ids.slice(0, 24);
  round.a = round.a.slice(0, 12);
  round.b = round.b.slice(0, 12);
  // Customer beats all three works entries in the feature.
  round.feature.unshift(round.feature.splice(3, 1)[0]);
  const { teams, manufacturers, independents, payments } = score(grid, [round]);
  assert.equal(teams.find(t => t.id === 'works')!.points, 15 + 14 + 15 + 32 + 26);
  assert.equal(manufacturers.find(t => t.id === 'shared')!.points, 15 + 14 + 15 + 14 + 40 + 32);
  assert.equal(teams.length, 10);
  assert.equal(independents.length, 6);
  assert.deepEqual(independents, teams.filter(t => t.id.startsWith('private-')));
  assert.equal(payments.length, 24);
});

test('equal points use victories before ID, dead heats use ID regardless of roster order', () => {
  const round = fixture();
  // Driver 1 wins heat B and finishes P11. Driver 2 takes P2 in A and P10 in the feature.
  [round.feature[1], round.feature[10]] = [round.feature[10], round.feature[1]];
  [round.feature[2], round.feature[9]] = [round.feature[9], round.feature[2]];
  const roster = entries.map((e, i) => i === 1 ? { ...e, driver: { id: 'z' } } : e);
  const scores = score(roster, [round]);
  const first = scores.drivers.findIndex(d => d.id === 'z');
  const second = scores.drivers.findIndex(d => d.id === 'driver-2');
  assert.equal(scores.drivers[first].points, 22);
  assert.equal(scores.drivers[second].points, 22);
  assert.equal(scores.drivers[first].countback[0], 1);
  assert(first < second);
  assert.deepEqual(score([...roster].reverse(), [round]), scores);
});

test('a completed round can be replayed without extra points or payments', () => {
  const round = fixture();
  const once = score(entries, [round]);
  assert.deepEqual(score(entries, [round, structuredClone(round)]), once);
  assert.throws(() => score(entries, [round, { ...round, feature: [...round.feature].reverse() }]), /Conflicting/);
  const twice = score(entries, [round, { ...round, id: 'Fuji' }]);
  assert.equal(twice.drivers[0].points, 110);
  assert.equal(twice.drivers[0].countback[0], 4);
  assert.equal(new Set(twice.payments.map(p => p.roundId + p.entryId)).size, 108);
});

test('a short heat transfers places, a feature non-starter ranks among heat entrants', () => {
  const round = fixture();
  round.a = round.a.map((r, i) => i < 8 ? r : { ...r, status: i === 8 ? 'dsq' : 'retired' });
  assert.throws(() => score(entries, [round]), /Unexpected/);
  round.feature = [...round.feature.filter((_, i) => i !== 16 && i !== 18), round.b[10], round.b[11]];
  round.feature[0] = { ...round.feature[0], status: 'dns' };
  const { payments, drivers } = score(entries, [round]);
  assert.equal(payments[19].entryId, ids[0]);
  assert.equal(drivers.find(d => d.id === 'driver-0')!.points, 15);
  assert.equal(drivers.find(d => d.id === 'driver-16')!.points, 0);
  assert.equal(drivers.find(d => d.id === 'driver-18')!.points, 0);
});

test('missing times cannot create extra starters, malformed classifications fail closed', () => {
  const round = fixture();
  assert.throws(() => score(entries, [{ ...round, a: round.a.slice(1) }]), /Missing/);
  assert.throws(() => score(entries, [{ ...round, feature: round.feature.slice(1) }]), /Missing/);
  assert.throws(() => score(entries, [{ ...round, qualifying: [...ids, ids[0]] }]), /duplicate/);
  assert.throws(() => score(entries, [{ ...round, untimed: ids.slice(47) }]), /Unexpected/);
  const short = { ...round, untimed: ids.slice(47), b: round.b.slice(0, 23) };
  assert.equal(score(entries, [short]).payments.length, 54);
});
