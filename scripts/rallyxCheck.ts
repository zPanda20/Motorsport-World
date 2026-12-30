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

// --season: three regional championships of six rounds and the World Championship of the best 24
// of each, with RallyX's points, to show a season runs to its champions. About five minutes.
if (process.argv.includes('--season')) {
  const { rx } = await import('../src/series/rallyx/upstream.ts');
  const { rallyxRegion } = await import('../src/series/rallyx/seed.ts');
  const points = rx.POINTS.championship.byPosition;
  const rounds = Number(process.argv[process.argv.indexOf('--rounds') + 1]) || rx.FORMAT.regional?.rounds || 6;
  const started = performance.now();
  const through: { region: string; ids: string[] }[] = [];
  const everyone = new Map<string, ReturnType<typeof sampleSetup>['entries'][number]>();
  const championship = async (label: string, events: ReturnType<typeof sampleSetup>[]) => {
    const table = new Map<string, number>();
    for (const setup of events) {
      setup.rules = { ...setup.rules, standing: [...table.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id) };
      const result = await rallyxRunner.run(setup, [], data);
      result.rows.forEach((r, i) => { if (r.status !== 'dnq') table.set(r.entryId, (table.get(r.entryId) ?? 0) + (points[i] ?? 0)); });
    }
    const order = [...table.entries()].sort((a, b) => b[1] - a[1]);
    console.log(`${label}: ${order.slice(0, 3).map(([id, p], i) => `${i + 1} ${everyone.get(id)!.drivers[0].name} (${everyone.get(id)!.team.name}) ${p}`).join(', ')}`);
    return order.map(([id]) => id);
  };
  for (const region of ['europe', 'americas', 'asia-pacific']) {
    const events = Array.from({ length: rounds }, (_, i) => sampleSetup(region, { seed: 2013 * 100 + i, round: i + 1 }));
    for (const e of events[0].entries) everyone.set(e.entryId, e);
    through.push({ region, ids: (await championship(region, events)).slice(0, rx.FORMAT.world?.perRegion ?? 24) });
  }
  const ids = new Set(through.flatMap(t => t.ids));
  const world = through.map((t, i) => {
    const setup = sampleSetup(t.region, { seed: 2013 * 1000 + i, round: i + 1, track: rx.REGIONS.find(r => r.id === rallyxRegion(t.region))!.tracks[0] });
    return { ...setup, id: `2013-rallyx-world-r${i + 1}/race`, eventId: `2013-rallyx-world-r${i + 1}`, seriesId: 'rallyx-world', entries: [...everyone.values()].filter(e => ids.has(e.entryId)) };
  });
  await championship('World Championship', world);
  console.log(`A season of ${rounds * 3 + 3} events took ${((performance.now() - started) / 60000).toFixed(1)} minutes without a picture`);
}
