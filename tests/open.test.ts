import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runners } from '../src/universe/runners.ts';
import { gridOf, kindOf, openRunners, planOf, runOpenRace } from '../src/race/open.ts';
import { parseOpen, trialSetup, type OpenTrial } from '../src/race/openTrial.ts';
import { openRules, openSpecs, trimFor, wearScale } from '../src/rules/open.ts';

const trial = (over: Partial<OpenTrial>): OpenTrial => ({ format: 'open', cls: 'gp1', era: 'early-2000s', track: 'monza', laps: 3, seed: 27, ...over });

test('a setup is recognised by class, era and layout, and anything else is left to the quick model', () => {
  for (const r of openRunners) assert.ok(runners.includes(r));
  const [openRunner, r500Runner] = openRunners;
  const setup = trialSetup(trial({}));
  assert.deepEqual(kindOf(setup), { cls: 'gp1', era: 'early-2000s' });
  assert.deepEqual(kindOf(trialSetup(trial({ cls: 'r500', era: 'early-2010s', track: 'milwaukee-oval' }))), { cls: 'r500', era: 'early-2010s' });
  assert.equal(kindOf({ ...setup, entries: setup.entries.map(e => ({ ...e, classId: 'lmp900' })) }), null);
  assert.equal(kindOf({ ...setup, entries: setup.entries.map((e, i) => ({ ...e, classId: i ? 'gp1-00' : 'r500-00' })) }), null);
  for (const other of ['stock-2', 'truck', 'gp2', 'gp1'])
    assert.equal(kindOf({ ...setup, entries: setup.entries.map(e => ({ ...e, classId: other })) }), null);
  assert.equal(r500Runner.canRun(setup, undefined as never), false);
  assert.ok(openRunner.canRun(setup, undefined as never));
  assert.ok(openRunner.canRun({ ...setup, trackId: 'suzuka' }, undefined as never));
  for (const bad of [{ trackId: 'bristol-oval' }, { laps: undefined }, { entries: setup.entries.slice(0, 1) }])
    assert.equal(typeof planOf({ ...setup, ...bad }), 'string');
  const timed = planOf({ ...setup, laps: undefined, minutes: 28 });
  assert.ok(typeof timed !== 'string' && timed.laps >= 15 && timed.laps <= 25);
  assert.ok(typeof planOf(trialSetup(trial({ cls: 'stock', track: 'bristol-oval' }))) !== 'string');
  assert.throws(() => parseOpen(new URLSearchParams('open=race&format=open&class=gp1&track=bristol-oval&laps=5')));
  assert.equal(parseOpen(new URLSearchParams('open=race&format=open&class=r500&era=late-2000s&track=bristol-oval&laps=5')).era, 'late-2000s');
});

test('each track gets its wing trim, long races wear tyres more slowly, and eras differ', () => {
  assert.equal(trimFor({ id: 'monza' }, 5793), 'low');
  assert.equal(trimFor({ id: 'monaco' }, 3337), 'high');
  assert.equal(trimFor({ id: 'indianapolis-oval' }, 4023), 'speedway');
  assert.equal(trimFor({ id: 'milwaukee-oval' }, 1660), 'short');
  assert.ok(openRules('gp1', 'early-2000s', 'low').vehicle.maxSpeed > openRules('gp1', 'early-2000s', 'high').vehicle.maxSpeed);
  assert.ok(openRules('r500', 'early-2000s', 'speedway').tuning.ovalGrip.most > openRules('r500', 'early-2000s', 'short').tuning.ovalGrip.most);
  assert.notEqual(openRules('gp1', 'early-2000s', 'normal').version, openRules('gp1', 'late-2000s', 'normal').version);
  assert.ok(openSpecs.gp1['early-2010s'].length > openSpecs.gp1['early-2000s'].length);
  assert.equal(wearScale(12), 1);
  assert.equal(wearScale(60), 1 / 3);
});

test('qualifying favours pace, keeps a given grid, and never changes with the order of entries', () => {
  const setup = trialSetup(trial({}));
  const grid = gridOf(setup).map(e => e.entryId);
  assert.deepEqual(gridOf({ ...setup, seed: 28 }).map(e => e.entryId).sort(), [...grid].sort());
  assert.notDeepEqual(gridOf({ ...setup, seed: 28 }).map(e => e.entryId), grid);
  const fast = setup.entries.map((e, i) => i === 9 ? { ...e, pace: 1.02 } : e);
  assert.equal(gridOf({ ...setup, entries: fast })[0].entryId, setup.entries[9].entryId);
  const given = [...grid].reverse();
  assert.deepEqual(gridOf({ ...setup, grid: given }).map(e => e.entryId), given);
  assert.throws(() => gridOf({ ...setup, grid: given.slice(1) }));
});

test('a GP1 race gives one complete, repeatable result in the world\'s format', async () => {
  const setup = trialSetup(trial({}));
  const result = await runOpenRace(setup);
  assert.equal(result.rows.length, 22);
  assert.equal(result.source, 'engine');
  assert.equal(result.engine.runner, 'gp1');
  assert.deepEqual(result.rows.map(r => r.position), result.rows.map((_, i) => i + 1));
  assert.equal(new Set(result.rows.map(r => r.entryId)).size, 22);
  assert.equal(result.rows[0].status, 'finished');
  assert.equal(result.rows[0].laps, 3);
  assert.equal(result.pole, gridOf(setup)[0].entryId);
  assert.equal(result.rows.reduce((n, r) => n + r.led!, 0), 3);
  assert.ok(result.fastestLap!.ms > 80000 && result.fastestLap!.ms < 90000);
  assert.equal((await runOpenRace(setup)).checksum, result.checksum);
  assert.notEqual((await runOpenRace({ ...setup, seed: 51 })).checksum, result.checksum);
  // A quicker car changes the race, and the player's call is taken at its tick.
  const quick = await runOpenRace({ ...setup, entries: setup.entries.map((e, i) => i === 21 ? { ...e, pace: 1.03 } : e) });
  assert.ok(quick.rows.findIndex(r => r.entryId === setup.entries[21].entryId) < result.rows.findIndex(r => r.entryId === setup.entries[21].entryId));
  const called = await runOpenRace(setup, [{ tick: 600, entryId: setup.entries[3].entryId, kind: 'mode', value: 'save' }]);
  assert.notEqual(called.checksum, result.checksum);
  assert.equal(called.orders.length, 1);
});

test('R500 on an oval and stock cars with cautions finish through the same door', async () => {
  const oval = await runOpenRace(trialSetup(trial({ cls: 'r500', track: 'milwaukee-oval', laps: 6 })));
  assert.equal(oval.rows.length, 24);
  assert.ok(oval.fastestLap!.ms > 21000 && oval.fastestLap!.ms < 25000);
  const stock = await runOpenRace(trialSetup(trial({ cls: 'stock', track: 'bristol-oval', laps: 12, seed: 27 })));
  assert.equal(stock.rows.length, 24);
  assert.ok(stock.incidents.some(i => i.kind === 'safety-car'));
  const green = await runOpenRace({ ...trialSetup(trial({ cls: 'stock', track: 'bristol-oval', laps: 12, seed: 27 })), rules: { cautions: false } });
  assert.equal(green.incidents.filter(i => i.kind === 'safety-car').length, 0);
});

test('rain falls on GP1 and R500 road races only, and a wet race finishes on rain tyres the same way twice', async () => {
  const setup = trialSetup(trial({ weather: 'wet' }));
  const plan = planOf(setup);
  assert.ok(typeof plan !== 'string' && plan.weather === 'wet');
  const oval = planOf(trialSetup(trial({ cls: 'r500', track: 'milwaukee-oval', laps: 6, weather: 'wet' })));
  assert.ok(typeof oval !== 'string' && oval.weather === 'dry');
  const stock = planOf(trialSetup(trial({ cls: 'stock', track: 'watkins-glen-short', weather: 'changing' })));
  assert.ok(typeof stock !== 'string' && stock.weather === 'dry');
  const dry = await runOpenRace(trialSetup(trial({})));
  const wet = await runOpenRace(setup);
  assert.equal(wet.rows.length, 22);
  assert.ok(wet.rows.filter(r => r.status === 'finished').length >= 18);
  const best = (r: typeof wet) => Math.min(...r.rows.map(row => row.bestLapMs ?? Infinity));
  assert.ok(best(wet) > best(dry) * 1.08, 'a wet lap is clearly slower');
  assert.equal((await runOpenRace(setup)).checksum, wet.checksum);
  for (const weather of ['damp', 'changing'] as const)
    assert.ok((await runOpenRace(trialSetup(trial({ weather })))).rows.some(r => r.status === 'finished'));
});
