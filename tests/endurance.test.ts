import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openRace } from '../src/universe/api.ts';
import { DATA } from '../src/universe/data/index.ts';
import { sampleWorld } from '../src/universe/sample.ts';
import { runners } from '../src/universe/runners.ts';
import type { RaceSetup } from '../src/universe/types.ts';
import { enduranceFieldOf, enduranceRunner, planOf, runEnduranceRace, startEnduranceSession } from '../src/race/endurance.ts';

// A dry regional round of a new career, cut to a short race.
function regional(): RaceSetup {
  const world = sampleWorld('new');
  for (const event of world.calendar) {
    if (event.seriesId !== 'endurance-asia-pacific') continue;
    event.status = 'open';
    const { setup } = openRace(world, event.id, 'watch');
    if (setup.weather === 'dry') return { ...setup, trackId: 'fuji', minutes: undefined, laps: 3 };
  }
  throw Error('No dry endurance round');
}
// The same teams in the cars of the next rules.
const later = (setup: RaceSetup, evo: boolean): RaceSetup => ({ ...setup, entries: setup.entries.map(e => e.classId === 'lmp900'
  ? { ...e, classId: 'lmp1', modelId: evo ? 'lmp1/audi-r18-evo' : 'lmp1/audi-r18' }
  : { ...e, classId: 'gte', modelId: evo ? 'gte/ferrari-488' : 'gte/ferrari-458' }) });

test('the world finds the endurance runner, which leaves what it cannot run to the quick model', () => {
  assert.ok(runners.includes(enduranceRunner));
  assert.ok(DATA.series.some(s => s.runner === enduranceRunner.id && s.screen === 'viewer'));
  const setup = regional();
  assert.deepEqual(planOf(setup), { era: 'lmp900', layout: 'fuji', laps: 3, cars: 24 });
  assert.deepEqual(planOf(later(setup, false)), { era: 'early', layout: 'fuji', laps: 3, cars: 24 });
  assert.deepEqual(planOf(later(setup, true)), { era: 'late', layout: 'fuji', laps: 3, cars: 24 });
  const gte = later(setup, false);
  assert.ok(enduranceRunner.canRun({ ...gte, entries: gte.entries.filter(e => e.classId === 'gte') }, DATA));
  for (const bad of [{ weather: 'wet' as const }, { trackId: 'bristol-oval' }, { laps: undefined }, { entries: setup.entries.slice(0, 1) },
    { entries: setup.entries.map((e, i) => i ? e : { ...e, classId: 'gp1-00' }) }, { entries: later(setup, false).entries.map((e, i) => i ? e : { ...e, modelId: 'lmp1/none' }) },
    { entries: [...setup.entries.slice(1), later(setup, false).entries[0]] }])
    assert.equal(enduranceRunner.canRun({ ...setup, ...bad }, DATA), false);
  const timed = planOf({ ...setup, laps: undefined, minutes: 20 });
  assert.ok(typeof timed !== 'string' && timed.laps >= 11 && timed.laps <= 15);
  const grid = enduranceFieldOf(setup).entries;
  assert.equal(grid.map(e => e.classId).lastIndexOf('lmp900') + 1, grid.findIndex(e => e.classId === 'gt1'));
});

test('a background race and a watched one give the same result, in both eras', async () => {
  for (const setup of [regional(), later(regional(), false)]) {
    const result = await runEnduranceRace(setup);
    assert.equal(result.rows.length, 24);
    assert.equal(result.engine.runner, 'endurance');
    assert.equal(result.rows[0].laps, 3);
    assert.ok(['lmp900', 'lmp1'].includes(result.rows[0].classId));
    for (const classId of new Set(result.rows.map(r => r.classId)))
      assert.deepEqual(result.rows.filter(r => r.classId === classId).map(r => r.classPosition), result.rows.filter(r => r.classId === classId).map((_, i) => i + 1));
    assert.equal(result.rows.reduce((n, r) => n + r.led!, 0), 3);
    const session = await startEnduranceSession(setup);
    let packet = session.advance(600, []);
    assert.ok(packet.frames.length > 0);
    while (!packet.result) packet = session.advance(packet.frames.at(-1)!.tick + 6000, []);
    session.dispose();
    assert.equal(packet.result.checksum, result.checksum);
    assert.deepEqual(packet.result.world!.rows, result.rows);
    assert.equal(packet.result.world!.source, 'watched');
  }
});

test('the newer cars are quicker over a lap', async () => {
  const best = async (evo: boolean) => (await runEnduranceRace(later(regional(), evo))).fastestLap!.ms;
  const [early, late] = [await best(false), await best(true)];
  assert.ok(late < early - 2000 && late > early - 6000, early + ' against ' + late);
});
