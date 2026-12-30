// npm run tiers -- --seeds 5 --seasons 10
// Runs careers without opening a race and reports grid sizes, champions and team movements.
// With --world it plays the real alpha world (every series, about two minutes a career; run
// `npm run content` once first). Without it, it uses the lane's small stand-in world
// (src/universe/tiers/harness.ts), which measures the module on its own in a second.
import { writeFileSync, mkdirSync } from 'node:fs';
import { tiers } from '../src/universe/tiers/index.ts';
import { runSeason, SAMPLE, sampleWorld } from '../src/universe/tiers/harness.ts';
import { asText, measure } from '../src/universe/tiers/report.ts';
import { advanceNow, data, newWorld } from '../src/universe/api.ts';
import type { World } from '../src/universe/types.ts';

const arg = (name: string, fallback: number) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? Number(process.argv[i + 1]) : fallback; };
const seeds = Array.from({ length: arg('seeds', 5) }, (_, i) => i + 1);
const seasons = arg('seasons', 10);

const real = process.argv.includes('--world');
const start = arg('start', 2000);

const report = real
  ? measure(data, seeds, seasons, (seed, n, grid) => {
    let world: World = newWorld({ seed, name: 'Watcher', mode: 'spectator', start });
    for (const k of Object.keys(world.player.stops) as (keyof World['player']['stops'])[]) world.player.stops[k] = false;
    grid(world);
    for (let i = 0; i < n; i++) { world = advanceNow(world, { until: 'date', date: { year: world.date.year + 1, week: 1 } }).world; grid(world); }
    return world;
  })
  : measure(SAMPLE, seeds, seasons, (seed, n, grid) => {
    const world = sampleWorld(seed);
    for (let i = 0; i < n; i++) { runSeason(world, SAMPLE, [tiers]); grid(world); }
    return world;
  });
const text = (real ? 'The real alpha world. ' : 'The stand-in world. ') + asText(report);
console.log(text);
mkdirSync('docs/evidence', { recursive: true });
writeFileSync(real ? 'docs/evidence/tiers-world.md' : 'docs/evidence/tiers.md', text + '\n');
if (report.failures.length) process.exit(1);
