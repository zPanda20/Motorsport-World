import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { availableParallelism } from 'node:os';
import { circuits } from '../src/race/catalogue.ts';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareCar } from 'race-manager-3d-engine/render';
import sources from '../content/sources.json' with { type: 'json' };
import { dimensions } from '../src/rules/c1/dimensions.ts';
import { bodies, factorySpec } from '../src/view/factorySpec.ts';

const root = 'content/generated/';
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

// Retain Imola and Surfers Paradise maps. Monaco is outside this catalogue.
function adapt(key: string, bytes: Buffer) {
  if (!key.endsWith('.ts')) return bytes;
  return Buffer.from(bytes.toString()
    .replace(/^import monaco from '.*\/tracks\/.*\.json';\n/gm, '')
    .replace(/^(const (?:FILES|TOWNS): Record<string, \w+> = )\{ monaco \};/gm, '$1{};'));
}

async function prepare([key, digest]: [string, string]) {
  const repo = key.split('/')[0] as keyof typeof sources.revisions;
  const path = key.slice(repo.length + 1);
  const revision = (sources.overrides as Record<string, string>)[key] ?? sources.revisions[repo];
  const url = 'https://raw.githubusercontent.com/zPanda20/' + repo + '/' + revision + '/' + path;
  const file = path === 'tracks/hockenheim.json' ? 'content/hockenheim.json' : root + key;
  const cache = root + 'cache/' + digest;
  let bytes = await readFile(cache).catch(() => null);
  if (!bytes || hash(bytes) !== digest) {
    for (let attempt = 0; ; attempt++) {
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
        if (!response.ok) throw new Error(url + ' returned ' + response.status);
        bytes = Buffer.from(await response.arrayBuffer());
        break;
      } catch (err) {
        if (attempt === 2) throw err;
        await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)));
      }
    }
    assert.equal(hash(bytes), digest, 'Source mismatch for ' + key);
    await writeFile(cache, bytes);
  }
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, adapt(key, bytes));
}

await mkdir(root + 'cache', { recursive: true });
const files = Object.entries(sources.sha256);
for (let i = 0; i < files.length; i += 6) await Promise.all(files.slice(i, i + 6).map(prepare));
console.log('Verified', files.length, 'source inputs');
for (const id of Object.keys(bodies)) {
  const data = await readFile(root + 'livery-garage/assets/class-1/' + id + '.glb');
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
  const model = prepareCar(gltf.scene, factorySpec(id)).root;
  const size = new Box3().setFromObject(model, true).getSize(new Vector3());
  const wheel = (id: string) => model.getObjectByName('Wheel_' + id)!;
  for (const corner of ['FL', 'FR', 'RL', 'RR']) {
    assert(Math.abs(new Box3().setFromObject(wheel(corner), true).min.y) < 0.001, corner + ' tyre off ground');
  }
  const wheelbase = wheel('FL').position.z - wheel('RL').position.z;
  const measured = { length: size.z, width: size.x, height: size.y, wheelbase };
  for (const key of Object.keys(dimensions) as (keyof typeof dimensions)[]) {
    const tolerance = id === 'mazda' || key === 'wheelbase' ? 0.001 : 0.10;
    assert(Math.abs(measured[key] - dimensions[key]) < tolerance, 'Unexpected ' + id + ' ' + key);
  }
  console.log(id, size.toArray(), wheelbase);
}

const { Track, buildLines } = await import('race-manager-3d-engine');
const { c1Rules } = await import('../src/rules/c1/rules.ts');
const definition = JSON.parse(await readFile('content/hockenheim.json', 'utf8'));
const track = new Track(definition);
const { pack, linesToJson } = await import('../content/generated/parc-ferme/server/src/sim/packedLines.ts');
const groups = Math.min(3, availableParallelism());
const home = buildLines(c1Rules, track);
// Always regenerate from the pinned inputs. Vite hashes each file for deployment.
await writeFile(root + 'hockenheim.lines', linesToJson(pack(home)));
const other = circuits.filter(id => id !== 'hockenheim');
await Promise.all(Array.from({ length: groups }, async (_, group) => {
  const ids = other.filter((_, index) => index % groups === group);
  const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', 'scripts/lines.ts', ...ids]);
  console.log(stdout.trim());
}));
const line = home.lines.main;
const turn = definition.data.turns.find((t: { name: string }) => t.name === 'Nordkurve');
const i = line.path.indexAt(turn.s);
const point = (j: number) => line.path.pointAt(line.path.ss[j], line.d[j]);
const [x, z] = point(i);
const [x0, z0] = point(i - 1);
const [x1, z1] = point(i + 1);
const distance = Math.hypot(x1 - x0, z1 - z0);
const pose = { x, z, tx: (x1 - x0) / distance, tz: (z1 - z0) / distance };
assert(Object.values(pose).every(Number.isFinite));
await writeFile(root + 'nordkurve.json', JSON.stringify(pose));
console.log('Prepared Nordkurve on the C1 line at', line.path.ss[i], 'm');
