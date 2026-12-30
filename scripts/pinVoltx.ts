// Pins VoltX's files in content/sources.json at one commit of a local checkout:
//   npx tsx scripts/pinVoltx.ts ../voltx <commit>
// Everything VoltX's rules, circuits, cars, paint and race screen need comes along; its garage and viewer stay behind.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const [checkout, asked] = process.argv.slice(2);
if (!checkout || !asked) throw new Error('usage: pinVoltx.ts <voltx checkout> <commit>');
const git = (...args: string[]) => execFileSync('git', ['-C', checkout, ...args], { maxBuffer: 1 << 28 });
const revision = git('rev-parse', asked).toString().trim();

const TAKE = ['rules/', 'config/street.json', 'shared/', 'liveries/', 'data/', 'tracks/', 'src/race/', 'src/play/', 'src/season/', 'src/garage/stands.ts', 'docs/tracks.md',
  'assets/cars/cars.ts', 'assets/cars/damage.ts'];
const LEAVE = ['liveries/README.md', 'tracks/parc/sync.ts'];
const wanted = (path: string) => !LEAVE.includes(path)
  && (TAKE.some(prefix => path === prefix || (prefix.endsWith('/') && path.startsWith(prefix))) || /^assets\/cars\/[a-z]+(-far|-parts)?\.glb$/.test(path));

const paths = git('ls-tree', '-r', '--name-only', revision).toString().trim().split('\n').filter(wanted).sort();
const file = 'content/sources.json';
const sources = JSON.parse(readFileSync(file, 'utf8'));
sources.revisions.voltx = revision;
for (const key of Object.keys(sources.sha256)) if (key.startsWith('voltx/')) delete sources.sha256[key];
for (const path of paths) sources.sha256['voltx/' + path] = createHash('sha256').update(git('show', revision + ':' + path)).digest('hex');
writeFileSync(file, JSON.stringify(sources, null, 2) + '\n');
console.log('Pinned', paths.length, 'VoltX files at', revision);
