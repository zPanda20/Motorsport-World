import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openRace } from '../src/universe/api.ts';
import { DATA } from '../src/universe/data/index.ts';
import { sampleWorld } from '../src/universe/sample.ts';
import { runners } from '../src/universe/runners.ts';
import type { RaceSetup } from '../src/universe/types.ts';
import { enduranceFieldOf, enduranceRunner, planOf, runEnduranceRace, startEnduranceRace, startEnduranceSession, stopPlan } from '../src/race/endurance.ts';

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
  const timedLap = (era: string) => (planOf(era === 'lmp900' ? setup : later(setup, era === 'late')) as { lap: number }).lap;
  assert.deepEqual(planOf(setup), { era: 'lmp900', layout: 'fuji', laps: 3, cars: 24, minutes: 4.7, weather: 'dry', lap: timedLap('lmp900'), crashes: true });
  assert.deepEqual(planOf(later(setup, false)), { era: 'early', layout: 'fuji', laps: 3, cars: 24, minutes: 4.5, weather: 'dry', lap: timedLap('early'), crashes: true });
  assert.deepEqual(planOf(later(setup, true)), { era: 'late', layout: 'fuji', laps: 3, cars: 24, minutes: 4.3, weather: 'dry', lap: timedLap('late'), crashes: true });
  const gte = later(setup, false);
  assert.ok(enduranceRunner.canRun({ ...gte, entries: gte.entries.filter(e => e.classId === 'gte') }, DATA));
  for (const bad of [{ trackId: 'bristol-oval' }, { laps: undefined }, { entries: setup.entries.slice(0, 1) },
    { entries: setup.entries.map((e, i) => i ? e : { ...e, classId: 'gp1-00' }) }, { entries: later(setup, false).entries.map((e, i) => i ? e : { ...e, modelId: 'lmp1/none' }) },
    { entries: [...setup.entries.slice(1), later(setup, false).entries[0]] }])
    assert.equal(enduranceRunner.canRun({ ...setup, ...bad }, DATA), false);
  const timed = planOf({ ...setup, laps: undefined, minutes: 20 });
  assert.ok(typeof timed !== 'string' && timed.laps >= 11 && timed.laps <= 15);
  // In the rain the same minutes are fewer laps.
  const soaked = planOf({ ...setup, laps: undefined, minutes: 20, weather: 'wet' });
  assert.ok(typeof soaked !== 'string' && soaked.laps < timed.laps && soaked.laps >= 9);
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

test('every car stops for fuel and tyres, team mates on different laps', async () => {
  const setup = { ...regional(), laps: 9 };
  const plan = planOf(setup);
  assert.ok(typeof plan !== 'string');
  const teams = enduranceFieldOf(setup).entries.map(e => e.org);
  const crews = stopPlan(plan, plan.minutes, teams);
  const laps = teams.map((_, i) => crews.stops({ entryId: '' }, i));
  assert.ok(laps.every(l => l.length === 1 && l[0] >= 3 && l[0] <= 6));
  teams.forEach((team, i) => teams.forEach((other, j) => { if (i < j && team === other) assert.notEqual(laps[i][0], laps[j][0]); }));
  assert.equal(stopPlan({ ...plan, laps: 16 }, 60, teams).stops({ entryId: '' }, 0).length, 3);
  assert.equal(stopPlan({ ...plan, laps: 3 }, 5, teams).stops({ entryId: '' }, 0).length, 0);

  const session = await startEnduranceRace(setup);
  while (!session.race.finished) session.advance();
  const result = session.result();
  session.dispose();
  assert.ok(result.rows.every(r => r.status !== 'finished' || r.stops === 1));
  const count = (type: string) => session.events.filter(e => e.type === type).length;
  assert.equal(count('pit-in'), 24);
  assert.equal(count('pit-release'), count('pit-out'));
  // In at the planned lap, and out again in well under a minute.
  for (const e of session.events) {
    if (e.type === 'pit-in') assert.equal(e.value, laps[e.cars[0]][0]);
    if (e.type === 'pit-out') assert.ok(e.value! > 20 && e.value! < 60, 'lane ' + e.value);
  }
  assert.deepEqual((await runEnduranceRace(setup)).rows, result.rows);
});

test('the team calls the pace and the stops of its own cars, and the race can be run again from the calls', async () => {
  const base = { ...regional(), laps: 9 };
  const setup = { ...base, entries: base.entries.map((e, i) => i === 3 ? { ...e, player: true } : e) };
  const mine = setup.entries[3].entryId, rival = setup.entries[4].entryId;
  const session = await startEnduranceSession(setup);
  const events = [];
  let packet = session.advance(3000, [{ tick: 0, entryId: mine, kind: 'mode', value: 'push' }, { tick: 0, entryId: rival, kind: 'mode', value: 'push' },
    { tick: 0, entryId: mine, kind: 'mode', value: 'flat' }]);
  assert.deepEqual(packet.refused, [{ entryId: rival, kind: 'mode', reason: 'Not your car' }, { entryId: mine, kind: 'mode', reason: 'Unknown pace' }]);
  events.push(...packet.events);
  packet = session.advance(3600, [{ tick: 0, entryId: mine, kind: 'pit', value: 'fuel' }]);
  assert.equal(packet.refused, undefined);
  while (!packet.result) { events.push(...packet.events); packet = session.advance(packet.frames.at(-1)!.tick + 6000, []); }
  events.push(...packet.events);
  session.dispose();
  const played = packet.result.world!;
  assert.equal(played.source, 'played');
  assert.deepEqual(played.orders, [{ tick: 1, entryId: mine, kind: 'mode', value: 'push' }, { tick: 3001, entryId: mine, kind: 'pit', value: 'fuel' }]);
  const car = enduranceFieldOf(setup).entries.findIndex(e => e.entryId === mine);
  // In on the lap of the call, long before the crew's plan, and a shorter stop for fuel alone.
  const first = events.find(e => e.type === 'pit-in' && e.cars[0] === car)!;
  assert.ok(first.value! <= 2, 'in on lap ' + first.value);
  assert.equal(events.find(e => e.type === 'pit-stop' && e.cars[0] === car)!.value, 6);
  const again = await runEnduranceRace(setup, played.orders);
  assert.equal(again.checksum, played.checksum);
  assert.deepEqual(again.rows, played.rows);
  assert.notEqual((await runEnduranceRace(setup)).checksum, played.checksum);
});

test('in the rain the field starts on rain tyres, changes as the road dries, and the team can name the set', async () => {
  const base = { ...regional(), laps: 8 };
  const damp = { ...base, weather: 'damp' as const, entries: base.entries.map((e, i) => i === 3 ? { ...e, player: true } : e) };
  const mine = damp.entries[3].entryId;
  const tyres = (session: Awaited<ReturnType<typeof startEnduranceRace>>) => session.race.cars.map(c => (c.ext as { tyre: string }).tyre);
  const session = await startEnduranceRace(damp);
  assert.ok(tyres(session).every(t => t === 'intermediate'));
  // The team calls its car in for wets on the first lap, against the crew.
  const own = session.entries.findIndex(e => e.entryId === mine);
  while (session.race.cars[own].lap < 1) session.advance();
  assert.equal(session.advance([{ tick: 0, entryId: mine, kind: 'pit', value: 'wet' }]).rejected.length, 0);
  while (!session.race.finished) session.advance();
  const result = session.result();
  const car = session.entries.findIndex(e => e.entryId === mine);
  assert.ok(session.events.some(e => e.type === 'weather' && JSON.parse(e.note!).water > 0.1));
  assert.ok(tyres(session).filter(t => t === 'slick').length >= 20, tyres(session).join());
  assert.ok(session.events.some(e => e.type === 'pit-in' && e.cars[0] === car && e.value === 1));
  assert.ok(result.rows.filter(r => r.status === 'finished').length >= 22);
  session.dispose();
  // Run again from the calls, in the background.
  const again = await runEnduranceRace(damp, result.orders);
  assert.equal(again.checksum, result.checksum);
  // A dry race has slicks only.
  const dry = await startEnduranceSession({ ...damp, weather: 'dry', laps: 3 });
  assert.deepEqual(dry.advance(600, [{ tick: 0, entryId: mine, kind: 'pit', value: 'wet' }]).refused, [{ entryId: mine, kind: 'pit', reason: 'Slicks only in a dry race' }]);
  dry.dispose();
});
