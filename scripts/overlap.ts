import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { TICK_RATE } from 'race-manager-3d-engine';
import { delegate, startPair } from '../src/race/overlap.ts';
import { eventsFor, inspect, series, settle, type OverlapSave, type Series } from '../src/world/overlap.ts';

async function watch(events: ReturnType<typeof eventsFor>, side: Series, step: number) {
  const race = await startPair(events, side, true);
  let latest = 0;
  try {
    for (let tick = step; ; tick += step) {
      const packet = race.advance(tick);
      for (const update of packet.updates ?? []) {
        assert.equal(new Set(update.order).size, 12);
        assert.ok(update.lap >= 1 && update.lap <= 5);
        assert.ok(update.tick > latest && update.tick <= latest + TICK_RATE);
        if (!packet.result) assert.ok(update.tick <= tick);
        latest = update.tick;
      }
      if (packet.pair) {
        assert.ok(latest > 300 * TICK_RATE);
        return packet.pair;
      }
    }
  } finally { race.dispose(); }
}

let save: OverlapSave = { version: 1, log: [] };
for (const [round, assignment] of series.entries()) {
  const events = eventsFor(round, assignment);
  const pair = await delegate(events);
  assert.deepEqual(await watch(events, 'cup', 197), pair);
  assert.deepEqual(await watch(events, 'trophy', 1823), pair);
  if (!round) {
    const control = await delegate(eventsFor(0, 'none'));
    assert.notDeepEqual(control.cup.rows, pair.cup.rows);
    assert.deepEqual(control.trophy.rows, pair.trophy.rows);
    console.log('Without engineer', control.cup.checksum, control.trophy.checksum);
  }
  save = settle(save, assignment, pair);
  const restored = JSON.parse(JSON.stringify(save));
  assert.deepEqual(inspect(restored), inspect(save));
  save = restored;
  console.log('Round', round + 1, pair.cup.checksum, pair.trophy.checksum, inspect(save).ledger[round]);
}
const { tables, ledger, balance } = inspect(save);
const table = (side: Series) => tables[side].map(r => [r.seat.driver.code, r.points]);
const checksums = save.log.map(({ reports }) => series.map(key => reports[key].checksum));
const proof = { checksums, ledger, balance, cup: table('cup'), trophy: table('trophy') };
await mkdir('captures', { recursive: true });
await writeFile('captures/overlap.json', JSON.stringify(proof, null, 2) + '\n');
console.log('Both cameras and delegation matched. Closing balance', balance);
