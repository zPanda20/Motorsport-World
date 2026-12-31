// Works out the racing lines of every series on each of its tracks and keeps them in content/lines.json, so that no
// race has to (src/race/lineBook.ts). Run it after a change to a track or to a car's speed, grip or brakes:
//   npm run lines             adds what is missing and drops what no race uses any more
//   npm run lines -- --check  only says how many are missing, and fails if there are any
// Lines that are already there cost a quarter of a second each, new ones 5 to 30 seconds.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { availableParallelism } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildLines, Track, type LineBook, type LineModel, type TrackDef } from 'race-manager-3d-engine';
import { data } from '../src/universe/api.ts';
import { circuits } from '../src/race/catalogue.ts';
import { ERA_OF, loadOpenLayout, openTracks, rulesFor, type OpenKind } from '../src/race/open.ts';
import { DEFS } from '../src/series/voltx/runner.ts';
import { street } from '../content/generated/voltx/rules/street/index.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { enduranceLineRules } from '../src/rules/lmp1.ts';
import { c1Rules } from '../src/rules/c1/rules.ts';
import { stockTracks } from '../src/race/stockTracks.ts';

const FILE = 'content/lines.json', check = process.argv.includes('--check');
type Job = { name: string; track: () => Promise<TrackDef>; rules: (def: TrackDef, metres: number) => LineModel };
const jobs: Job[] = [];
for (const cls of ['gp1', 'r500', 'gt3'] as OpenKind['cls'][]) {
  // The tracks the career's series can go to.
  const used = new Set(data.series.filter(s => s.runner === cls).flatMap(s => [...s.pool, ...(s.jewels ?? []).map(j => j.trackId)]).map(id => id.split(/[:/]/).pop()!));
  for (const era of cls === 'gt3' ? ['early-2010s' as const] : Object.values(ERA_OF)) for (const layout of openTracks[cls].filter(id => used.has(id)))
    // GT3 before and after its later cars. In the few years between, the pace is in between too, and the line is searched.
    for (const newer of cls === 'gt3' ? [0, 1] : [0])
      jobs.push({ name: [cls, newer ? 'late-2010s' : era, layout].join(' '), track: () => loadOpenLayout(layout), rules: (def, metres) => rulesFor({ kind: { cls, era }, layout, cautions: false, overtime: false, newer }, def, metres) });
}
for (const layout of Object.keys(stockTracks))
  jobs.push({ name: 'stock ' + layout, track: () => loadOpenLayout(layout), rules: (def, metres) => rulesFor({ kind: { cls: 'stock', era: 'early-2000s' }, layout, cautions: true, overtime: true, newer: 0 }, def, metres) });
for (const [name, rules] of [['lmp900', prototypeRules], ['lmp1', enduranceLineRules], ['c1', c1Rules]] as const) for (const layout of circuits)
  jobs.push({ name: name + ' ' + layout, track: () => loadOpenLayout(layout), rules: () => rules });
for (const [key, def] of Object.entries(DEFS)) jobs.push({ name: 'voltx ' + key, track: async () => def, rules: () => street });

const stored: Record<string, string> = JSON.parse(await readFile(FILE, 'utf8').catch(() => '{}'));
const part = process.argv.indexOf('--part');
if (part > 0) {
  const [mine, of] = process.argv[part + 1].split('/').map(Number), used: Record<string, string> = {}, missing: string[] = [];
  for (const [i, job] of jobs.entries()) {
    if (i % of !== mine) continue;
    const def = await job.track(), track = new Track(def);
    let fresh = false;
    const book: LineBook = {
      get(key) {
        if (stored[key]) { used[key] = stored[key]; return Uint8Array.from(Buffer.from(stored[key], 'base64')); }
        fresh = true;
        // To count, any answer will do: an empty one means no moves.
        return check ? new Uint8Array() : undefined;
      },
      set(key, moves) { used[key] = Buffer.from(moves).toString('base64'); },
    };
    buildLines(job.rules(def, track.paths.main.length), track, book);
    // What is done so far stays, in case the script is stopped.
    if (fresh) { missing.push(job.name); if (!check) { console.error('new:', job.name); await writeFile(`${FILE}.${mine}`, JSON.stringify(used)); } }
  }
  console.log(JSON.stringify({ used, missing }));
} else {
  const of = Math.min(4, availableParallelism());
  const parts = await Promise.all(Array.from({ length: of }, async (_, i) => {
    const child = promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/lines.ts', '--part', `${i}/${of}`, ...(check ? ['--check'] : [])], { maxBuffer: 1 << 28 });
    child.child.stderr?.pipe(process.stderr);
    return JSON.parse((await child).stdout) as { used: Record<string, string>; missing: string[] };
  }));
  const used = Object.fromEntries(parts.flatMap(p => Object.entries(p.used)).sort(([a], [b]) => a < b ? -1 : 1)), missing = parts.flatMap(p => p.missing);
  if (check && missing.length) { console.error(missing.length + ' of ' + jobs.length + ' lines are not in ' + FILE + '. Run npm run lines:\n' + missing.join('\n')); process.exit(1); }
  if (!check) await writeFile(FILE, JSON.stringify(used, null, 0).replaceAll('","', '",\n"') + '\n');
  if (!check) await Promise.all(parts.map((_, i) => rm(`${FILE}.${i}`, { force: true })));
  console.log(jobs.length + ' lines, ' + Object.keys(used).length + ' roads, ' + missing.length + ' new');
}
