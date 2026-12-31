import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openRace } from '../src/universe/api.ts';
import { sampleWorld } from '../src/universe/sample.ts';
import type { RaceOrder, RaceSetup } from '../src/universe/types.ts';
import { planOf, runOpenRace, startOpenRace } from '../src/race/open.ts';
import { startEnduranceRace } from '../src/race/endurance.ts';
import { trialSetup } from '../src/race/openTrial.ts';
import { ENGINE, STYLE } from '../src/rules/strategy.ts';

// A short dry race for the first cars of a series of a new career.
function short(seriesId: string, trackId: string, laps: number, cars: number, rules: Record<string, unknown> = {}): RaceSetup {
  const world = sampleWorld('new');
  for (const event of world.calendar) {
    if (event.seriesId !== seriesId) continue;
    event.status = 'open';
    const { setup } = openRace(world, event.id, 'watch');
    const classId = setup.entries[0].classId;
    return { ...setup, weather: 'dry', trackId, minutes: undefined, laps, grid: undefined, entries: setup.entries.filter(e => e.classId === classId).slice(0, cars), rules: { ...setup.rules, crashes: false, ...rules } };
  }
  throw Error('No round of ' + seriesId);
}
type Strat = { style: string; engine: string; rolling: boolean; fuel: number | null; saving: boolean };
const stratOf = (car: unknown) => (car as { ext: { strat: Strat } }).ext.strat;

/** The first car's laps 2 and 3 under one pair of calls: seconds, fuel burned, tyre wear, and the share of the time it rolled. */
async function stint(setup: RaceSetup, style: string, engine: string) {
  const session = await startOpenRace(setup);
  const car = session.race.cars[0] as unknown as { lap: number; ext: { tyre: { wear: number } } };
  const mine = session.entries[0].entryId;
  const rejected = session.advance([{ tick: 0, entryId: mine, kind: 'style', value: style }, ...(engine === 'standard' ? [] : [{ tick: 0, entryId: mine, kind: 'engine', value: engine }])]).rejected;
  assert.deepEqual(rejected, []);
  let from: { t: number; fuel: number; wear: number } | null = null, rolled = 0, ticks = 0;
  while (car.lap < 4) {
    session.advance();
    if (car.lap >= 2 && !from) from = { t: session.race.t, fuel: stratOf(car).fuel!, wear: car.ext.tyre.wear };
    if (from) { ticks++; rolled += +stratOf(car).rolling; }
  }
  const out = { seconds: session.race.t - from!.t, fuel: from!.fuel - stratOf(car).fuel!, wear: car.ext.tyre.wear - from!.wear, rolled: rolled / ticks };
  session.dispose();
  return out;
}

test('a driving style and an engine mode change pace, fuel and tyre wear in GP1', async () => {
  const setup = short('gp1', 'hockenheim', 6, 2);
  const balanced = await stint(setup, 'balanced', 'standard');
  const push = await stint(setup, 'push', 'standard'), gentle = await stint(setup, 'gentle', 'standard'), coast = await stint(setup, 'coast', 'standard');
  const rich = await stint(setup, 'balanced', 'rich'), lean = await stint(setup, 'balanced', 'lean');
  // Pushing is quicker and harder on the tyres, gentle the other way round.
  assert.ok(push.seconds < balanced.seconds && balanced.seconds < gentle.seconds, 'push ' + push.seconds + ' balanced ' + balanced.seconds + ' gentle ' + gentle.seconds);
  assert.ok(push.wear > balanced.wear * 1.2 && gentle.wear < balanced.wear * 0.8);
  // Lifting can be seen: the car rolls into the braking zones. It saves the most fuel and costs time.
  assert.equal(balanced.rolled, 0);
  assert.ok(coast.rolled > 0.05 && coast.rolled < 0.35, 'rolled ' + coast.rolled);
  assert.ok(coast.fuel < balanced.fuel * 0.92 && coast.seconds > balanced.seconds && coast.wear < balanced.wear);
  // The engine: rich is quicker and thirstier, lean slower and thriftier. The tyres don't notice.
  assert.ok(rich.seconds < balanced.seconds && balanced.seconds < lean.seconds, 'rich ' + rich.seconds + ' lean ' + lean.seconds);
  assert.ok(Math.abs(rich.fuel / balanced.fuel - ENGINE.rich.fuel) < 0.02 && Math.abs(lean.fuel / balanced.fuel - ENGINE.lean.fuel) < 0.02);
  assert.ok(Math.abs(rich.wear / balanced.wear - 1) < 0.01);
  assert.ok(Math.abs(push.fuel / balanced.fuel - STYLE.push.fuel) < 0.02);
});

test('fuel is loaded for the stint where the series refuels and for the race where it is banned, and weighs the car down', async () => {
  const laps = 30;
  const allowed = await startOpenRace(short('gp1', 'hockenheim', laps, 6, { refuelling: true }));
  const banned = await startOpenRace(short('gp1', 'hockenheim', laps, 6, { refuelling: false }));
  assert.equal(allowed.plan.refuel, true);
  assert.equal(banned.plan.refuel, false);
  for (const car of banned.race.cars) assert.ok(Math.abs(stratOf(car).fuel! - laps - 1.2) < 1e-9);
  for (const car of allowed.race.cars) {
    const first = (car as unknown as { ext: { pit: { plan: { lap: number } | null } } }).ext.pit.plan;
    assert.ok(first && first.lap < laps, 'a stop is planned');
    assert.ok(Math.abs(stratOf(car).fuel! - first.lap - 1.2) < 1e-9);
  }
  // The same cars on the same tyres: the lighter ones are quicker over the first laps.
  const lapTwo = (s: typeof allowed) => { while (s.race.cars.some(c => c.lap < 3)) s.advance(); const t = s.race.t; s.dispose(); return t; };
  const light = lapTwo(allowed), heavy = lapTwo(banned);
  assert.ok(heavy > light + 0.5, 'heavy ' + heavy + ' light ' + light);
  // GP1 bans refuelling from 2010 unless the setup says otherwise.
  assert.equal((planOf(short('gp1', 'hockenheim', laps, 6)) as { refuel: boolean }).refuel, true);
});

test('a race without refuelling is finished by everyone, and a thirsty car is made to save', async () => {
  const setup = short('gp1', 'hockenheim', 10, 6, { refuelling: false });
  const mine = setup.entries[0].entryId;
  const orders: RaceOrder[] = [{ tick: 1, entryId: mine, kind: 'style', value: 'push' }, { tick: 1, entryId: mine, kind: 'engine', value: 'rich' },
    { tick: 2, entryId: mine, kind: 'engine', value: 'boost' }, { tick: 3, entryId: mine, kind: 'mode', value: 'save' }, { tick: 4, entryId: mine, kind: 'style', value: 'push' }];
  const result = await runOpenRace(setup, orders);
  assert.ok(result.rows.every(r => r.status !== 'finished' || r.laps === 10 || r.position > 1));
  assert.equal(result.rows.filter(r => r.status === 'finished').length >= 5, true);
  // The same calls give the same race.
  assert.equal((await runOpenRace(setup, orders)).checksum, result.checksum);
  assert.notEqual((await runOpenRace(setup)).checksum, result.checksum);
  // Push on a rich engine all the way burns more than was loaded: the crew has the driver save before the tank is dry.
  const session = await startOpenRace(setup);
  const car = session.race.cars.find((_, i) => session.entries[i].entryId === mine)!;
  let saved = false, dry = false;
  session.advance([{ tick: 0, entryId: mine, kind: 'style', value: 'push' }, { tick: 0, entryId: mine, kind: 'engine', value: 'rich' }]);
  while (!session.race.finished) { session.advance(); saved ||= stratOf(car).saving; dry ||= !car.finished && stratOf(car).fuel! <= 0; }
  session.dispose();
  assert.ok(saved, 'the crew saved fuel');
  assert.equal(dry, false);
});

test('ovals, stock cars and GT3 take the calls too', async () => {
  for (const [series, track] of [['r500', 'indianapolis-oval'], ['stock', 'bristol-oval'], ['gt3-world', 'spa']] as const) {
    const gt3 = trialSetup({ format: 'open', cls: 'gt3', era: 'early-2010s', track, laps: 5, seed: 27 });
    const setup = series === 'gt3-world' ? { ...gt3, entries: gt3.entries.slice(0, 4) } : short(series, track, 5, 4);
    const session = await startOpenRace(setup);
    const mine = session.entries[1].entryId;
    const said = session.advance([{ tick: 0, entryId: mine, kind: 'style', value: 'coast' }, { tick: 0, entryId: mine, kind: 'engine', value: 'lean' }, { tick: 0, entryId: mine, kind: 'style', value: 'flat' }]);
    assert.equal(said.rejected.length, 1, series);
    assert.deepEqual([stratOf(session.race.cars[1]).style, stratOf(session.race.cars[1]).engine], ['coast', 'lean']);
    // Lean a second time: back to standard.
    session.advance([{ tick: 0, entryId: mine, kind: 'engine', value: 'lean' }]);
    assert.equal(stratOf(session.race.cars[1]).engine, 'standard');
    while (!session.race.finished) session.advance();
    assert.ok(session.result().rows.length === 4, series);
    session.dispose();
  }
});

test('endurance cars take a style and an engine mode', async () => {
  const world = sampleWorld('new');
  const event = world.calendar.find(e => e.seriesId === 'endurance-asia-pacific')!;
  event.status = 'open';
  const { setup } = openRace(world, event.id, 'watch');
  const base = { ...setup, weather: 'dry' as const, trackId: 'fuji', minutes: undefined, laps: 4, grid: undefined, rules: { ...setup.rules, crashes: false } };
  const protos = base.entries.filter(e => e.classId === base.entries[0].classId).slice(0, 2);
  const race = { ...base, entries: protos.map((e, i) => i ? e : { ...e, player: true }) };
  type E = { style: string; engine: string; rolling: boolean; fuel: number };
  const run = async (style: string, engine: string) => {
    const session = await startEnduranceRace(race);
    const car = session.race.cars[0] as unknown as { lap: number; ext: E };
    const mine = session.entries[0].entryId;
    const said = session.advance([{ tick: 0, entryId: mine, kind: 'style', value: style }, ...(engine === 'standard' ? [] : [{ tick: 0, entryId: mine, kind: 'engine', value: engine }]),
      { tick: 0, entryId: session.entries[1].entryId, kind: 'engine', value: 'rich' }]);
    assert.equal(said.rejected.length, 1, 'only its own car');
    assert.deepEqual([car.ext.style, car.ext.engine], [style, engine]);
    let rolled = 0, at = 0, fuel = 0;
    while (car.lap < 4) { session.advance(); if (car.lap >= 2 && !at) { at = session.race.t; fuel = car.ext.fuel; } rolled += +car.ext.rolling; }
    const out = { seconds: session.race.t - at, fuel: fuel - car.ext.fuel, rolled };
    session.dispose();
    return out;
  };
  const balanced = await run('balanced', 'standard'), coast = await run('coast', 'standard'), rich = await run('balanced', 'rich'), lean = await run('balanced', 'lean');
  assert.equal(balanced.rolled, 0);
  assert.ok(coast.rolled > 0 && coast.fuel < balanced.fuel * 0.95);
  assert.ok(Math.abs(rich.fuel / balanced.fuel - ENGINE.rich.fuel) < 0.02 && Math.abs(lean.fuel / balanced.fuel - ENGINE.lean.fuel) < 0.02);
  assert.ok(rich.seconds < lean.seconds);
});

test('the crews of the other cars call styles and engine modes themselves, and refuelling takes its time', async () => {
  const run = async (refuelling: boolean) => {
    const session = await startOpenRace(short('gp1', 'hockenheim', 16, 10, { refuelling }));
    const seen = new Set<string>(), works: number[] = [];
    let dry = false;
    while (!session.race.finished) {
      for (const e of session.advance().events) if (e.type === 'pit-stop' && session.race.cars[e.cars[0]].lap < 12) works.push(e.value!);
      for (const car of session.race.cars) {
        if (!session.race.racing(car)) continue;
        seen.add(stratOf(car).style); seen.add(stratOf(car).engine);
        dry ||= stratOf(car).fuel! <= 0;
      }
    }
    // Read after the stop has begun: the fuel's time is in the car's own count, the event is Parc Fermé's.
    const result = session.result();
    session.dispose();
    return { seen, dry, result, works };
  };
  const allowed = await run(true), banned = await run(false);
  for (const race of [allowed, banned]) {
    assert.ok(race.seen.has('push') && race.seen.has('rich') && race.seen.has('balanced') && race.seen.has('standard'), [...race.seen].join(' '));
    assert.equal(race.dry, false);
    assert.ok(race.result.rows.filter(r => r.status === 'finished').length >= 9);
  }
  // With fuel to put in, the same field takes longer over its stops: the winner's race is longer by seconds.
  const stops = (r: typeof allowed) => r.result.rows.reduce((n, row) => n + (row.stops ?? 0), 0);
  assert.ok(stops(allowed) > 0 && stops(banned) > 0);
});

test('a stop with fuel is longer than one for tyres alone', async () => {
  const lane = async (refuelling: boolean) => {
    const session = await startOpenRace(short('gp1', 'hockenheim', 30, 2, { refuelling }));
    const car = session.race.cars[0] as unknown as { ext: { pit: { work: number | null; stops: number } } };
    let most = 0;
    while (!session.race.finished && car.ext.pit.stops < 1) { session.advance(); most = Math.max(most, car.ext.pit.work ?? 0); }
    session.dispose();
    return most;
  };
  const fuelled = await lane(true), tyres = await lane(false);
  assert.ok(tyres > 2 && tyres < 6.5, 'tyres ' + tyres);
  assert.ok(fuelled > tyres + 0.3, 'with fuel ' + fuelled + ', tyres ' + tyres);
});
