// npm run rallyx:check: a whole RallyX event without a picture, twice, with its checksum and time.
import { rallyxRunner } from '../src/series/rallyx/runner.ts';
import { sampleData, sampleSetup } from '../src/series/rallyx/sample.ts';

const data = sampleData();
for (const region of ['europe', 'americas', 'asia-pacific']) {
  const setup = sampleSetup(region);
  const started = performance.now();
  const a = await rallyxRunner.run(setup, [], data);
  const seconds = (performance.now() - started) / 1000;
  const b = await rallyxRunner.run(setup, [], data);
  const name = (id: string) => setup.entries.find(e => e.entryId === id)!.drivers[0].name;
  console.log(`${region}: ${a.checksum} ${a.checksum === b.checksum && JSON.stringify(a) === JSON.stringify(b) ? 'same twice' : 'DIFFERS'} · ${seconds.toFixed(1)} s · ` +
    `${a.rows.filter(r => r.status !== 'dnq').length} started, ${a.rows.filter(r => r.status === 'dnq').length} stayed home · 1 ${name(a.rows[0].entryId)}, 2 ${name(a.rows[1].entryId)}, 3 ${name(a.rows[2].entryId)}`);
}
