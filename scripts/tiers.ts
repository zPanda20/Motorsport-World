// npm run tiers -- --seeds 5 --seasons 10
// Runs careers without opening a race and reports grid sizes, champions and team movements.
// It uses the tiers lane's stand-in core (src/universe/tiers/harness.ts) so that the module can
// be measured on its own; `npm run world` runs the same module inside the real world.
import { writeFileSync, mkdirSync } from 'node:fs';
import { tiers } from '../src/universe/tiers/index.ts';
import { runSeason, SAMPLE, sampleWorld } from '../src/universe/tiers/harness.ts';
import { asText, measure } from '../src/universe/tiers/report.ts';

const arg = (name: string, fallback: number) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? Number(process.argv[i + 1]) : fallback; };
const seeds = Array.from({ length: arg('seeds', 5) }, (_, i) => i + 1);
const seasons = arg('seasons', 10);

const report = measure(SAMPLE, seeds, seasons, (seed, n, grid) => {
  const world = sampleWorld(seed);
  for (let i = 0; i < n; i++) { runSeason(world, SAMPLE, [tiers]); grid(world); }
  return world;
});
const text = asText(report);
console.log(text);
mkdirSync('docs/evidence', { recursive: true });
writeFileSync('docs/evidence/tiers.md', text + '\n');
if (report.failures.length) process.exit(1);
