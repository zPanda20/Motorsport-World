import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createRace, step, type RaceEvent } from 'race-manager-3d-engine';
import type { StockCar } from '../content/generated/parc-ferme-gen4/rules/stock/index.ts';
import { keenness, paceSpeed, slot, type CautionRace } from '../src/rules/caution.ts';
import { stockField } from '../src/race/stockField.ts';
import { stockContext, stockResult } from '../src/race/stockSession.ts';
import type { StockTrial } from '../src/race/stock.ts';
import { parseExhibition } from '../src/race/trial.ts';

test('the line forms single file, then two by two behind the same leader', () => {
  assert.deepEqual([0, 1, 2, 3].map(i => slot(i, true).column), [0, 1, 0, 1]);
  assert.equal(slot(0, true).back, slot(1, true).back);
  assert.ok(slot(2, true).back > slot(1, true).back);
  assert.equal(slot(0, false).back, slot(0, true).back);
  assert.ok(slot(23, true).back < slot(23, false).back);
});

test('the pace car leaves time for a stop on a short lap', () => {
  const [lap, lane, limited] = [842, 500, 330];
  const v = paceSpeed(lap, lane, limited);
  assert.ok(lap / v > limited / 22.2 + 12);
  assert.ok(paceSpeed(4000, 900, 500) > v);
});

test('worn tyres and a place at the back make a crew keener to stop', () => {
  assert.ok(keenness(0.4, 0.5, 10) > keenness(0.1, 0.5, 10));
  assert.ok(keenness(0.2, 0.9, 10) > keenness(0.2, 0.1, 10));
  assert.ok(keenness(0, 0, 1) >= 0 && keenness(1, 1, 25) < 1);
});

test('cautions are on unless the trial turns them off', () => {
  const parse = (s: string) => parseExhibition(new URLSearchParams('stock=race&format=stock&track=bristol-oval&seed=27&laps=25' + s));
  assert.equal((parse('') as StockTrial).cautions, true);
  assert.equal((parse('&cautions=off') as StockTrial).cautions, false);
  assert.equal((parse('') as StockTrial).overtime, true);
  assert.equal((parse('&overtime=off') as StockTrial).overtime, false);
  assert.equal((parse('&cautions=off') as StockTrial).overtime, false);
  assert.throws(() => parse('&cautions=maybe'));
  assert.throws(() => parse('&overtime=maybe'));
});

test('a crash plays out, then come the yellow, stops, a free pass and a double-file restart', async () => {
  const trial = { format: 'stock', track: 'bristol-oval', laps: 25, seed: 73, cautions: true } as unknown as StockTrial;
  const def = JSON.parse(await readFile('content/generated/parc-ferme-gen4/tracks/bristol-oval.json', 'utf8'));
  const race = createRace<StockCar, CautionRace>(await stockContext(trial, def), stockField(trial), { frames: 'none' });
  const seen: RaceEvent[] = [];
  let lucky = -1, moved = false;
  try {
    while (!seen.some(e => e.type === 'restart')) {
      assert.ok(race.t < 600, 'No restart');
      if (!moved && race.t > 160) {
        // Put a healthy car near the back a lap down.
        const car = race.order.map(i => race.cars[i]).filter(c => c.state === 'drive' && c.ext.limp === 1)[20];
        car.progress -= race.lapLength;
        car.lap--;
        lucky = car.idx;
        moved = true;
      }
      const { events } = step(race);
      seen.push(...events);
      if (race.state.caution.phase) assert.ok(!events.some(e => e.type === 'spin'), 'Spin behind the pace car');
    }
    const at = (type: string) => seen.find(e => e.type === type)!.t;
    const spin = seen.filter(e => (e.type === 'spin' || e.type === 'crash') && e.t < at('caution')).at(-1)!.t;
    assert.ok(at('caution') - spin > 1.5, 'Yellow before the crash was over');
    assert.ok(at('caution') < at('pace-car') && at('pace-car') < at('pits-open'));
    assert.ok(at('pits-open') < at('one-to-go') && at('one-to-go') < at('pace-car-in') && at('pace-car-in') < at('restart'));
    assert.ok(seen.filter(e => e.type === 'pit-stop' && e.t > at('pits-open')).length > 5);
    const { queue } = race.state.caution;
    const lead = race.cars[queue[0]];
    assert.deepEqual(seen.filter(e => e.type === 'free-pass').map(e => e.cars[0]), [lucky]);
    assert.ok(lead.progress - race.cars[lucky].progress < race.lapLength, 'The free pass did not give the lap back');
    for (const [place, i] of queue.entries()) {
      const back = (lead.progress - race.cars[i].progress) % race.lapLength;
      assert.ok(Math.abs(back - slot(place, true).back + slot(0, true).back) < 7, 'Car ' + i + ' is out of line');
    }
    // Inside and outside lanes side by side.
    for (let i = 0; i + 1 < queue.length; i += 2) assert.ok(Math.abs(race.cars[queue[i]].d - race.cars[queue[i + 1]].d) > 2);
  } finally { race.dispose(); }
});

test('a late caution adds laps until the last attempt, and only when the series allows it', async () => {
  const def = JSON.parse(await readFile('content/generated/parc-ferme-gen4/tracks/daytona-oval.json', 'utf8'));
  async function run(overtime: boolean, used: number) {
    // Seed 110 has its accident late. The trial page only offers 27, 51 and 83.
    const trial = { format: 'stock', track: 'daytona-oval', laps: 5, seed: 110, cautions: true, overtime } as unknown as StockTrial;
    const field = stockField(trial);
    const race = createRace<StockCar, CautionRace>(await stockContext(trial, def), field, { frames: 'none' });
    race.state.caution.overtimes = used;
    try {
      while (!race.finished) step(race);
      const result = stockResult(race);
      assert.equal(field.laps, 5, 'The race changed the caller\'s setup');
      return { laps: race.setup.laps, green: race.state.caution.phase === 0, result,
        restart: race.events.find(e => e.type === 'restart')?.t, called: race.events.filter(e => e.type === 'overtime').length };
    } finally { race.dispose(); }
  }
  const extra = await run(true, 0);
  assert.ok(extra.green && extra.called > 0 && extra.laps > 5);
  const winner = extra.result.classification[0];
  assert.equal(winner.lapTimes.length, extra.laps);
  // Two full laps of racing after the green flag.
  const since = winner.finishTime! + 3 - extra.restart!;
  assert.ok(since > 2 * 47 && since < 2 * 60, 'Raced ' + since + ' s after the restart');
  for (const [allowed, used] of [[false, 0], [true, 3]] as const) {
    const { laps, green, called } = await run(allowed, used);
    assert.deepEqual([laps, green, called], [5, false, 0]);
  }
});
