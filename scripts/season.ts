import { newSeason, resolve, restore, snapshot } from '../src/world/season.ts';
import { eventFor, simulate } from '../src/race/championship.ts';
import assert from 'node:assert/strict';

let s = newSeason(process.argv.includes('--small') ? 24 : 54);
while (s.next) {
  const w = s.weekends.at(-1)!;
  const event = eventFor(s.size, w, s.next);
  const start = performance.now();
  const report = await simulate(event);
  const updated = resolve(s, report);
  assert.equal(resolve(updated, report), updated);
  const reloaded = restore(JSON.parse(JSON.stringify(snapshot(updated))));
  assert.deepEqual(reloaded, updated);
  s = reloaded;
  console.error(event.track, event.stage, report.rows.length, report.checksum ?? '-', report.rows[0].timeMs,
    report.rows.filter(r => r.status === 'retired').length, Math.round(performance.now() - start) + 'ms');
}
console.log(JSON.stringify(snapshot(s)));
