// Brings RallyX into Motorsport World at one pinned commit, unchanged.
// It makes two things under content/generated/rallyx/ and public/rallyx/ (both untracked):
//   headless.js  RallyX's own race code, event format and data as one module, for races without a picture
//   site         RallyX's own pages, so its broadcast (race.html) can be opened for a watched race
// Nothing of RallyX is edited: its sources are built as they are.
import { execFile } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import sources from '../content/sources.json' with { type: 'json' };

const run = promisify(execFile);
const revision = (sources.revisions as Record<string, string>).rallyx;
const root = 'content/generated/rallyx/';
const checkout = root + 'checkout/';
const stamp = root + 'built';
const force = process.argv.includes('--force');

const ENTRY = `// Written by Motorsport World's scripts/rallyx.ts. What its RallyX runner uses.
export { runSpec, buildSpec } from '../src/series/races';
export { eventShape, eventState, recordResult, rowsFromResults } from '../src/series/format';
export { FORMAT, POINTS } from '../src/series/config';
export { REGIONS } from '../src/series/regions';
export { TEAMS, DRIVERS, FREE_AGENTS, aiCalls, defaultCalls } from '../src/sim/field';
export { TRACKS, trackName } from '../src/track/tracks';
export { CARS } from '../src/sim/cars';
export { seedFrom, shuffled } from '../src/series/seeds';
export { createRng } from '../src/sim/rng';
export { conditionsAt } from '../src/series/conditions';
export { usualTyres } from '../src/sim/weather';
export const REVISION = '${revision}';
`;
const CONFIG = `import { defineConfig } from 'vite';
import { resolve } from 'node:path';
export default defineConfig({
  publicDir: false,
  build: {
    outDir: resolve(import.meta.dirname, '../../'), emptyOutDir: false, target: 'es2022',
    lib: { entry: resolve(import.meta.dirname, 'headless.ts'), formats: ['es'], fileName: () => 'headless.js' },
  },
});
`;

async function main() {
  if (!force && (await readFile(stamp, 'utf8').catch(() => '')) === revision) return console.log('RallyX ' + revision.slice(0, 7) + ' is ready');
  await rm(root, { recursive: true, force: true });
  await mkdir(checkout, { recursive: true });
  const url = 'https://codeload.github.com/zPanda20/RallyX-manager/tar.gz/' + revision;
  const response = await fetch(url, { signal: AbortSignal.timeout(300000) });
  if (!response.ok) throw new Error(url + ' returned ' + response.status);
  await writeFile(root + 'source.tgz', Buffer.from(await response.arrayBuffer()));
  await run('tar', ['-xzf', root + 'source.tgz', '-C', checkout, '--strip-components=1']);
  await rm(root + 'source.tgz');
  const sh = { cwd: checkout, maxBuffer: 64 << 20 };
  await run('npm', ['ci', '--no-audit', '--no-fund'], sh);
  await mkdir(checkout + 'mw', { recursive: true });
  await writeFile(checkout + 'mw/headless.ts', ENTRY);
  await writeFile(checkout + 'mw/vite.headless.ts', CONFIG);
  await run('npx', ['vite', 'build', '--config', 'mw/vite.headless.ts'], sh);
  await run('npx', ['vite', 'build'], sh);
  await rm('public/rallyx', { recursive: true, force: true });
  await cp(checkout + 'dist', 'public/rallyx', { recursive: true });
  // Typed in src/series/rallyx/upstream.ts, which is the only file that imports it.
  await writeFile(root + 'headless.d.ts', 'declare const rallyx: Record<string, any>;\nexport = rallyx;\n');
  await writeFile(stamp, revision);
  console.log('RallyX ' + revision.slice(0, 7) + ' built');
}
await main();
