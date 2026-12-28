import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { passStats } from './passStats.ts';
import { cleanPasses } from '../src/race/cleanPasses.ts';
import { TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';
import { mixedField, mixedLayout, mixedSeeds, type MixedTrack, type MixedTrial } from '../src/race/multiclass.ts';
import { prepareContext } from '../src/race/context.ts';
import { startSession } from '../src/race/session.ts';
import { mixedRules } from '../src/rules/mixed.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';

async function check(track: MixedTrack) {
  const def = JSON.parse(await readFile('content/generated/parc-ferme/tracks/' + track + '.json', 'utf8'));
  const ctx = { ...await prepareContext(prototypeRules, mixedLayout(def, 40)), rules: mixedRules };
  const slots = ctx.track.gridSlots(), road = ctx.track.paths.main;
  assert.equal(slots.length, 40);
  for (const [i, slot] of slots.entries()) {
    for (const other of slots.slice(0, i))
      assert.ok(Math.hypot(slot.x - other.x, slot.z - other.z) > 6);
    for (const dx of [-2.45, 2.45]) for (const dz of [-1, 1]) {
      const point = road.project(slot.x + dx * slot.tx - dz * slot.tz, slot.z + dx * slot.tz + dz * slot.tx);
      assert.ok(Math.abs(point.lateral) < road.halfAt(point.s), 'Grid corner outside asphalt at ' + i);
    }
  }
  function run(settings: MixedTrial, watched: boolean) {
    const field = mixedField(settings);
    const session = startSession(ctx, watched, undefined, field);
    const events: RaceEvent[] = [];
    let firstFlag: number | undefined;
    let sameContacts = 0, sameSpins = 0, off = 0, barriers = 0, overtakes = 0, peakMixedClosing = 0;
    const step = watched ? 461 : 1800;
    try {
      for (let tick = step; ; tick += step) {
        const packet = session.advance(tick);
        events.push(...packet.events);
        for (const e of packet.events) {
          if (e.type === 'overtake') overtakes++;
          if (e.type === 'off') off++;
          if (e.type === 'barrier') barriers++;
          if ((e.type !== 'contact' && e.type !== 'spin') || e.cars.length < 2) continue;
          const [a, b] = e.cars;
          if (field.entries[a].classId === field.entries[b].classId) {
            if (e.type === 'contact') sameContacts++;
            else sameSpins++;
          } else if (e.type === 'contact') {
            assert.equal(typeof e.value, 'number');
            peakMixedClosing = Math.max(peakMixedClosing, e.value!);
          }
        }
        for (const update of packet.traffic ?? []) {
          if (update.first === undefined) continue;
          assert.equal(firstFlag, undefined);
          assert.equal(field.entries[update.first].classId, 'lmp900');
          firstFlag = update.tick / TICK_RATE;
        }
        if (!packet.result) continue;
        const { result } = packet;
        const rows = result.classification;
        assert.equal(rows.length, settings.size);
        assert.ok(rows.every(r => r.status === 'finished' && r.lapTimes.length + r.lapsDown === settings.laps));
        assert.ok(result.traffic && result.traffic.passes > 0 && result.traffic.flagged > 0 && firstFlag);
        const lapOne: number[] = [];
        for (const row of rows) lapOne[row.car] = mixedRules.knobs.startHold + row.lapTimes[0];
        const clean = cleanPasses(events, field.entries, (i, t) => Math.round(t * TICK_RATE) >= Math.round(lapOne[i] * TICK_RATE));
        const classes = ['lmp900', 'gt1'].map(id => {
          const group = rows.filter(c => field.entries[c.car].classId === id);
          const passes = clean.filter(e => field.entries[e.cars[0]].classId === id);
          return { id, cleanPasses: passes.length, winner: group[0].entryId, laps: group[0].lapTimes.length,
            lapped: group.filter(c => c.lapsDown > 0).length, fastest: Math.min(...group.flatMap(c => c.lapTimes)) };
        });
        assert.ok(classes[0].fastest < classes[1].fastest);
        return { result, report: { settings, checksum: result.checksum, firstFlag, ...result.traffic, ...passStats(events, clean),
          sameContacts, sameSpins, off, barriers, overtakes, peakMixedClosing, duration: result.ticks / TICK_RATE, classes } };
      }
    } finally { session.dispose(); }
  }
  const reports = [];
  const scenarios: Pick<MixedTrial, 'size' | 'seed'>[] = mixedSeeds.map(seed => ({ size: 20, seed }));
  if (process.argv.includes('--dense')) {
    for (const seed of mixedSeeds) scenarios.push({ size: 40, seed });
  }
  for (const { seed, size } of scenarios) {
    const settings: MixedTrial = { format: 'mixed', track, model: 'audi', gt: 'viper', seed, size, laps: 12 };
    const run1 = run(settings, false);
    const r = run1.report;
    console.log(track, size, seed, r.checksum, r.firstFlag, r.passes, r.flagged, r.contacts, r.spins, r.classes.map(c => [c.id, c.cleanPasses, c.lapped]));
    if (size === 20 && seed === 27) {
      assert.equal(r.checksum, track === 'spa' ? 'ca757c7096a69f28' : 'b4449beb3e58dcef');
      if (track === 'spa') assert.deepEqual(run(settings, true), run1);
    }
    assert.equal(r.flagged, size / 2);
    assert.ok(r.classes[1].lapped > 0);
    reports.push(r);
  }
  return reports;
}
await mkdir('captures', { recursive: true });
const reports = [...await check('spa'), ...await check('daytona')];
// Preserve the eight PR #11 and #12 comparison starts.
const original = reports.filter(r => r.settings.size === 20 || r.settings.seed === 27);
const before: { track: string; seed: number; size: number; mixedContacts: number; mixedSpins: number;
  sameContacts: number; off: number; passes: number; peakMixedClosing: number }[] =
  JSON.parse(await readFile('docs/evidence/contact-baseline.json', 'utf8'));
for (const size of [20, 40]) {
  const group = original.filter(r => r.settings.size === size);
  if (!group.length) continue;
  const baseline = before.filter(r => r.size === size);
  assert.equal(group.length, baseline.length);
  for (const r of group) {
    const old = baseline.find(b => b.seed === r.settings.seed && b.track === r.settings.track)!;
    assert.ok(r.passes >= old.passes * 0.9, 'Lapping traffic stalled');
  }
  const sum = <T>(rows: T[], field: keyof T) => rows.reduce((n, row) => n + Number(row[field]), 0);
  assert.ok(Math.max(...group.map(r => r.peakMixedClosing)) <= Math.max(...baseline.map(r => r.peakMixedClosing)),
    'Higher peak mixed closing speed');
  assert.ok(sum(group, 'contacts') < sum(baseline, 'mixedContacts'), 'No reduction in mixed contact');
  assert.ok(sum(group, 'spins') < sum(baseline, 'mixedSpins'), 'No reduction in mixed spins');
  assert.ok(sum(group, 'sameContacts') <= sum(baseline, 'sameContacts'), 'Extra same-class contact');
  assert.ok(sum(group, 'off') <= sum(baseline, 'off'), 'Extra excursions');
}

// PR #12 provides the same starts and the same incident filter, before the lane change.
const prior: { size: number; lmp900: number; gt1: number; sameContacts: number; sameSpins: number;
  contacts: number; spins: number }[] = JSON.parse(await readFile('docs/evidence/passing-baseline.json', 'utf8'));
const sample = prior.filter(r => original.some(now => now.settings.size === r.size));
assert.equal(sample.length, original.length);
for (const id of ['lmp900', 'gt1'] as const) {
  const total = original.reduce((n, r) => n + r.classes.find(c => c.id === id)!.cleanPasses, 0);
  assert.ok(total > sample.reduce((n, r) => n + r[id], 0), 'No improvement in clean passes for ' + id);
}
for (const key of ['sameContacts', 'sameSpins', 'contacts', 'spins'] as const) {
  assert.ok(original.reduce((n, r) => n + r[key], 0) <= sample.reduce((n, r) => n + r[key], 0),
    'More incidents than PR #12 for ' + key);
}

// PR #13 adds both extra 40-car starts per circuit. Compare like-for-like
// and keep the incident reduction from being bought by suppressing racing.
type Previous = { checksum: string; track: string; size: number; seed: number; lmp900: number; gt1: number;
  sameContacts: number; sameSpins: number; passes: number };
const previous: Previous[] = JSON.parse(await readFile('docs/evidence/traffic-baseline.json', 'utf8'));
const matched = reports.map(({ settings: s, passes, checksum }) => {
  const old = previous.find(b => b.track === s.track && b.seed === s.seed && b.size === s.size);
  assert.ok(old && passes >= old.passes * 0.9, 'Missing baseline or stalled lapping');
  if (s.track === 'spa' && s.size === 20) assert.equal(checksum, old.checksum);
  return old;
});
for (const key of ['sameContacts', 'sameSpins'] as const)
  assert.ok(reports.reduce((n, r) => n + r[key], 0) < matched.reduce((n, r) => n + r[key], 0),
    'No overall reduction in ' + key);
const focus = reports.find(r => r.settings.track === 'daytona' && r.settings.size === 20 && r.settings.seed === 51)!;
assert.equal(focus.sameSpins, 0, 'Daytona seed 51 spin regression');
assert.equal(focus.checksum, '4659e163a0ca5183');
const totalClean = reports.reduce((n, r) => n + r.classes.reduce((s, c) => s + c.cleanPasses, 0), 0);
for (const size of [20, 40]) {
  const current = reports.filter(r => r.settings.track === 'daytona' && r.settings.size === size);
  if (!current.length) continue;
  const baseline = matched.filter(r => r.track === 'daytona' && r.size === size);
  const moves = current.flatMap(r => r.classes).reduce((n, c) => n + c.cleanPasses, 0);
  assert.ok(moves >= baseline.reduce((n, r) => n + r.lmp900 + r.gt1, 0) * 0.8, 'Fewer class battles at Daytona');
}
// PR #14 is the last build before the 40-car spacing change.
type Pack = Previous & { quick: number; pairs: number; contacts: number; spins: number };
const pack: Pack[] = JSON.parse(await readFile('docs/evidence/pack-baseline.json', 'utf8'));
// PR #15 full grids, replayed with the same filter at both horizons.
type Repasses = { checksum: string; track: string; seed: number; passes: number; quick: number; within20: number };
const repasses: Repasses[] = JSON.parse(await readFile('docs/evidence/repass-baseline.json', 'utf8'));
for (const { settings, checksum } of reports) {
  const old = pack.find(r => r.track === settings.track && r.size === settings.size && r.seed === settings.seed);
  assert.ok(old, 'Missing PR #14 start');
  if (settings.size === 20) assert.equal(checksum, old.checksum, '20-car result changed');
}
for (const track of ['daytona', 'spa']) {
  const current = reports.filter(r => r.settings.track === track && r.settings.size === 40);
  if (!current.length) continue;
  const baseline = pack.filter(r => r.track === track && r.size === 40);
  assert.equal(current.length, baseline.length);
  const quick = current.reduce((n, r) => n + r.quick, 0);
  const moves = current.flatMap(r => r.classes).reduce((n, c) => n + c.cleanPasses, 0);
  assert.ok(moves - quick > baseline.reduce((n, r) => n + r.lmp900 + r.gt1 - r.quick, 0),
    track + ' lost passes without a quick reversal');
  assert.ok(quick <= moves * 0.15, track + ' rapid repasses exceed 15%');
  for (const id of ['lmp900', 'gt1'] as const) {
    const count = current.flatMap(r => r.classes).reduce((n, c) => n + (c.id === id ? c.cleanPasses : 0), 0);
    assert.ok(count > baseline.reduce((n, r) => n + r[id], 0), track + ' lost ' + id + ' passes');
  }
  assert.ok(current.reduce((n, r) => n + r.pairs, 0) > baseline.reduce((n, r) => n + r.pairs, 0),
    track + ' needs more different pairs battling');
  for (const key of ['sameContacts', 'sameSpins', 'contacts', 'spins'] as const)
    assert.ok(current.reduce((n, r) => n + r[key], 0) <= baseline.reduce((n, r) => n + r[key], 0),
      track + ' more incidents than PR #14 for ' + key);
  const priorStarts = current.map(({ settings }) => {
    const start = repasses.find(r => r.track === track && r.seed === settings.seed);
    assert.ok(start, 'Missing PR #15 start');
    return start;
  });
  if (track === 'spa') {
    assert.deepEqual(current.map(r => r.checksum), priorStarts.map(r => r.checksum));
    continue;
  }
  const priorMoves = priorStarts.reduce((n, r) => n + r.passes, 0);
  for (const key of ['quick', 'within20'] as const) {
    const count = current.reduce((n, r) => n + r[key], 0);
    const before = priorStarts.reduce((n, r) => n + r[key], 0);
    assert.ok(count < before && count * priorMoves < before * moves, track + ' no reduction in ' + key);
    assert.ok(moves - count >= (priorMoves - before) * 0.9, track + ' lost sustained passes at ' + key);
    console.log(track, '40 cars', moves, 'filtered passes,', count, key, 'reversals');
  }
}
console.log('Class passes', totalClean, 'quick reversals', reports.reduce((n, r) => n + r.quick, 0));
await writeFile('captures/traffic.json', JSON.stringify(reports, null, 2) + '\n');
