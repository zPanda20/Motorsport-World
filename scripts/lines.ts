import { readFile, writeFile } from 'node:fs/promises';
import { Track, buildLines } from 'race-manager-3d-engine';
import { pack, linesToJson } from '../content/generated/parc-ferme/server/src/sim/packedLines.ts';
import { prototypeRules } from '../src/rules/lmp900.ts';
import { c1Rules } from '../src/rules/c1/rules.ts';

for (const id of process.argv.slice(2)) {
  const file = 'content/generated/parc-ferme/tracks/' + id + '.json';
  const track = new Track(JSON.parse(await readFile(file, 'utf8')));
  if (track.def.id !== id || !track.branch('pit')) throw Error('Wrong circuit or missing pits for ' + id);
  const lines = buildLines(c1Rules, track);
  await writeFile('content/generated/' + id + '.lines', linesToJson(pack(lines)));
  const prototypes = buildLines(prototypeRules, track);
  await writeFile('content/generated/lmp900-' + id + '.lines', linesToJson(pack(prototypes)));
  console.log('Prepared', id, lines.lines.main.path.count, 'C1 and LMP900 samples');
}
