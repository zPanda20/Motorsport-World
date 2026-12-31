import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runners } from '../src/universe/runners.ts';
import { DATA } from '../src/universe/data/index.ts';
import { openTracks, planOf, runOpenRace, startOpenRace } from '../src/race/open.ts';
import { gt3Teams, parseOpen, trialSetup } from '../src/race/openTrial.ts';
import { gt3At, gt3Pace } from '../src/rules/gt3.ts';
import { NEW_GT3 } from '../src/universe/data/gt3Cars.ts';
import { HIP } from '../src/rules/hipCheck.ts';

const setup = (laps = 3, track = 'red-bull-ring') => trialSetup({ format: 'open', cls: 'gt3', era: 'early-2010s', track, laps, seed: 27 });

test('GT3 has eleven makes, two cars a team, and can be watched on every circuit of its series', () => {
  assert.equal(new Set(gt3Teams.map(t => t[2])).size, 11);
  assert.equal(new Set(gt3Teams.flatMap(t => t[4])).size, 30);
  assert.equal(parseOpen(new URLSearchParams('open=race&format=open&class=gt3&track=spa&laps=5')).era, 'early-2010s');
  const runner = runners.find(r => r.id === 'gt3')!;
  assert.ok(runner.canRun(setup(), undefined as never));
  const series = DATA.series.filter(s => s.family === 'gt3');
  assert.equal(series.length, 4);
  for (const s of series) {
    assert.equal(s.resultsOnly, false);
    assert.equal(s.runner, 'gt3');
    for (const trackId of s.pool) assert.ok(typeof planOf({ ...setup(), trackId }) !== 'string', s.id + ' at ' + trackId);
  }
  assert.ok(openTracks.gt3.includes('mount-panorama'));
});

test('drivers hip check each other, never a teammate, and everyone still gets to the flag', async () => {
  const session = await startOpenRace(setup(8));
  try {
    while (!session.race.finished) session.advance();
    const hits = session.events.filter(e => e.type === 'hip-check');
    assert.ok(hits.length >= 5, 'Only ' + hits.length + ' hip checks');
    const team = (car: number) => session.entries[car].driver.team;
    for (const { cars: [a, b], t } of session.events.filter(e => e.type === 'lean')) {
      assert.notEqual(team(a), team(b));
      assert.ok(t >= HIP.after);
    }
    assert.ok(hits.some(e => e.note === 'works') && hits.some(e => e.note !== 'works'));
    const { rows } = session.result();
    assert.equal(rows.length, 30);
    assert.ok(rows.filter(r => r.status === 'finished').length >= 27);
  } finally { session.dispose(); }
});

test('a GT3 race is the same race every time', async () => {
  const one = await runOpenRace(setup()), two = await runOpenRace(setup());
  assert.equal(one.checksum, two.checksum);
  assert.deepEqual(one.rows, two.rows);
  assert.equal(one.engine.runner, 'gt3');
});

test('a car’s pace counts in the corners and on the way out of them, not only flat out', async () => {
  const lap = async (pace: number) => {
    const setup = trialSetup(parseOpen(new URLSearchParams('open=race&format=open&class=gt3&track=monza&laps=3&seed=27'))!);
    const session = await startOpenRace({ ...setup, grid: undefined, entries: setup.entries.slice(0, 2).map(e => ({ ...e, pace })) });
    try {
      const [car, other] = session.race.cars as any[];
      while (!session.race.finished) {
        car.ext.mode = 'push'; car.ext.modeSet = true; other.ext.mode = 'save'; other.ext.modeSet = true;
        if (session.race.t < 8) other.v = Math.min(other.v, 5);
        session.advance();
      }
      return session.result().rows.find(r => r.entryId === session.entries[car.idx].entryId)!.bestLapMs!;
    } finally { session.dispose(); }
  };
  // One percent off the pace is worth most of a percent of lap time, as in the quick model.
  const lost = await lap(0.99) / await lap(1) - 1;
  assert.ok(lost > 0.006 && lost < 0.013, String(lost));
});

test('GT3 races in the rain: slower, on rain tyres, with hip checks, the same twice, and it takes calls', async () => {
  const setupIn = (weather: string) => trialSetup(parseOpen(new URLSearchParams('open=race&format=open&class=gt3&track=mount-panorama&laps=5&seed=3&weather=' + weather))!);
  const wet = setupIn('wet'), plan = planOf(wet);
  assert.ok(typeof plan !== 'string' && plan.weather === 'wet');
  const run = async () => {
    const session = await startOpenRace(wet);
    try {
      while (!session.race.finished) session.advance();
      return { result: session.result(), hips: session.events.filter(e => e.type === 'hip-check').length, tyres: session.race.cars.map(c => (c.ext as { tyre: { compound: string } }).tyre.compound) };
    } finally { session.dispose(); }
  };
  const { result, hips, tyres } = await run(), dry = await runOpenRace(setupIn('dry'));
  assert.ok(result.rows.filter(r => r.status === 'finished').length >= 27);
  assert.ok(hips > 5, hips + ' hip checks');
  assert.ok(tyres.every(t => t === 'wet' || t === 'intermediate'), tyres.join());
  assert.ok(result.fastestLap!.ms > dry.fastestLap!.ms * 1.08, 'a wet lap is clearly slower');
  assert.equal((await run()).result.checksum, result.checksum);
  const entryId = result.rows[14].entryId, stops = (r: typeof result) => r.rows.find(x => x.entryId === entryId)!.stops!;
  const called = await runOpenRace(wet, [{ tick: 1200, entryId, kind: 'pit', value: 'intermediate' }]);
  assert.ok(stops(called) > stops(result), 'the stop the player asked for');
});

test('the late 2010s cars race on every circuit, and the class reaches their pace once half the field has them', async () => {
  const late = trialSetup(parseOpen(new URLSearchParams('open=race&format=open&class=gt3&era=late-2010s&track=red-bull-ring&laps=3&seed=27'))!);
  const models = new Set(late.entries.map(e => e.modelId));
  for (const id of NEW_GT3) if (id !== 'gt3/honda-nsx') assert.ok(models.has(id), id + ' is not in the race');
  assert.ok([...models].some(id => !NEW_GT3.has(id)), 'makes without a new car keep the one they have');
  const plan = (n: number) => { const p = planOf({ ...late, entries: late.entries.map((e, i) => ({ ...e, modelId: i < n ? 'gt3/honda-nsx' : 'gt3/bmw-z4' })) }); assert.ok(typeof p !== 'string'); return p.newer; };
  assert.deepEqual([0, 6, 15, 30].map(plan), [0, 0.4, 1, 1]);
  assert.deepEqual(gt3At(0), gt3Pace);
  assert.throws(() => parseOpen(new URLSearchParams('open=race&format=open&class=gp1&era=late-2010s&track=spa&laps=3')));
  const old = await runOpenRace(setup()), fresh = await runOpenRace(late);
  const best = (r: typeof old) => Math.min(...r.rows.flatMap(x => x.bestLapMs ?? []));
  assert.ok(best(fresh) < best(old) * 0.985, best(old) + ' to ' + best(fresh));
});
