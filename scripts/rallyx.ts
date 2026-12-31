// Brings RallyX into Motorsport World at one pinned commit. One line is changed (OWN_TEAMS), the rest is as it is.
// It makes two things under content/generated/rallyx/ and public/rallyx/ (both untracked):
//   headless.js  RallyX's own race code, event format and data as one module, for races without a picture
//   site         RallyX's own pages, so its broadcast (race.html) can be opened for a watched race
// RallyX itself is not edited: the change is made in the copy that is built here.
import { execFile } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import sources from '../content/sources.json' with { type: 'json' };

const run = promisify(execFile);
const revision = (sources.revisions as Record<string, string>).rallyx;
const root = 'content/generated/rallyx/';
const checkout = root + 'checkout/';
const stamp = root + 'built';
// A team RallyX never had comes with its driver (event.ts): its name, colours and car. Without it, it raced grey and nameless.
const OWN_TEAMS = { file: 'src/sim/field.ts', from: 'TEAMS.find((t) => t.id === driver.team)', to: 'TEAMS.find((t) => t.id === driver.team) ?? (driver as { ownTeam?: TeamDef }).ownTeam' };
const wanted = revision + ' own-teams';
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
  if (!force && (await readFile(stamp, 'utf8').catch(() => '')) === wanted) return console.log('RallyX ' + revision.slice(0, 7) + ' is ready');
  await rm(root, { recursive: true, force: true });
  await mkdir(checkout, { recursive: true });
  const url = 'https://codeload.github.com/zPanda20/RallyX-manager/tar.gz/' + revision;
  const response = await fetch(url, { signal: AbortSignal.timeout(300000) });
  if (!response.ok) throw new Error(url + ' returned ' + response.status);
  await writeFile(root + 'source.tgz', Buffer.from(await response.arrayBuffer()));
  await run('tar', ['-xzf', root + 'source.tgz', '-C', checkout, '--strip-components=1']);
  await rm(root + 'source.tgz');
  const sh = { cwd: checkout, maxBuffer: 64 << 20 };
  const field = await readFile(checkout + OWN_TEAMS.file, 'utf8');
  if (!field.includes(OWN_TEAMS.from)) throw new Error('RallyX changed ' + OWN_TEAMS.file + ': bring OWN_TEAMS in scripts/rallyx.ts up to date');
  await writeFile(checkout + OWN_TEAMS.file, field.replace(OWN_TEAMS.from, OWN_TEAMS.to));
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
  await writeFile(stamp, wanted);
  console.log('RallyX ' + revision.slice(0, 7) + ' built');
}
await main();
