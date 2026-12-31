import { prepareOvalScenery } from './ovalScenery.ts';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { prepareCar } from 'race-manager-3d-engine/render';
import sources from '../content/sources.json' with { type: 'json' };
import { dimensions } from '../src/rules/c1/dimensions.ts';
import { bodies, factorySpec } from '../src/view/factorySpec.ts';

const root = 'content/generated/';
const hash = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');

// A namespace is a second pinned revision of a repository, kept in a folder of its own.
const upstream = (repo: string) => repo === 'parc-ferme-gen4' ? 'parc-ferme' : repo.startsWith('livery-garage-') ? 'livery-garage' : repo;

// Retain Imola and Surfers Paradise maps. Monaco is outside this catalogue.
function adapt(key: string, bytes: Buffer) {
  if (!key.endsWith('.ts')) return bytes;
  // VoltX's files are used as they are: it is built on engine 0.6 and runs the same on 0.7 (docs/voltx.md).
  if (key.startsWith('voltx/')) return bytes;
  // The Tokyo night circuit is from a later revision than the scenery it stands in: it brings the two types that revision added.
  if (key.endsWith('/trackside/shuto.ts')) {
    const source = bytes.toString();
    assert.ok(source.includes("import type { GroundShape } from '../ground';") && source.includes("import type { Roof } from './overpass';"));
    return Buffer.from(source
      .replace("import type { GroundShape } from '../ground';", "import type { GroundShape as Ground } from '../ground';\ntype GroundShape = Ground & { plain?: number; farAt?: (x: number, z: number) => boolean; kindAt?: (x: number, z: number) => number; offAt?: number; mesh?: THREE.Mesh };")
      .replace("import type { Roof } from './overpass';", "interface Roof { over: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]; covers(x: number, z: number): boolean; indoors?(x: number, y: number, z: number): boolean }"));
  }
  // That circuit's look, in the scenery's own table. The later revision's lamp light is in src/view/circuit.ts.
  if (key === 'parc-ferme/client/src/race/trackside/looks.ts') {
    const source = bytes.toString(), table = 'const LOOKS: Record<string, Look> = {\n';
    assert.ok(source.includes(table));
    return Buffer.from(source.replace(table, table + `  'shuto-c1': {
    ...DEFAULT,
    palette: { ...lowland, sky: '#0b1022', bounce: '#5a4a3a', grass: ['#191c22', '#1d2026', '#16191e', '#20232a'], verge: '#3f4247', hills: ['#10131c', '#0e1119', '#12151f'], relief: 0, woods: 0 },
    kerbs: ['#e7c21f', '#1b1c1e'],
    colours: ['#e0462f', WHITE, '#1b1c1e'],
    stands: [0, 0],
    street: true,
    plain: true,
    haze: [260, 2400],
  },
`));
  }
  // Gen 4 sources are a second copy of the rules, at their own revision. Keep strategy types
  // and constants, omitting the validator that eagerly imports the full PF calendar.
  if (key.startsWith('parc-ferme-gen4/')) {
    let source = bytes.toString();
    // These are 5–25 lap sprints. Use one consistent stock tank for starting
    // fuel, cornering load, range checks and repairs, including a push lap.
    if (key.endsWith('/config/ovals.ts')) {
      assert.ok(source.includes('tank: 12,') && source.includes('spare: 0.5,'));
      source = source.replace('tank: 12,', 'tank: 30,').replace('spare: 0.5,', 'spare: 1.5,');
    }
    if (key.endsWith('/shared/strategy.ts')) source = source.split('export function strategyProblem')[0]
      .replace("import { hasPitLane, trackDef } from './track';", '');
    return Buffer.from(source);
  }
  // The Garage's LMP1, GTE and GT3 lists, from a later revision than the other classes'.
  if (key.startsWith('livery-garage-endurance/') || key.startsWith('livery-garage-open/src/')) return Buffer.from(bytes.toString()
    .replace("import type { FactoryLivery, SeriesCar } from './series';", "import type { FactoryLivery, SeriesCar } from '../../../../src/view/lmp1Series.ts';")
    .replace("import type { SeriesCar } from './series';", "import type { SeriesCar } from '../../../../src/view/lmp1Series.ts';"));
  return Buffer.from(bytes.toString()
    .replace("from '../../../liveries/liveries';", "from '../../../../../../src/view/stockCars.ts';")
    .replace("import type { SeriesCar } from './series';", "import type { SeriesCar } from '../../../../src/view/series.ts';")
    .replace(/^import monaco from '.*\/tracks\/.*\.json';\n/gm, '')
    .replace(/^(const (?:FILES|TOWNS): Record<string, \w+> = )\{ monaco \};/gm, '$1{};'));
}

async function prepare([key, digest]: [string, string]) {
  const repo = key.split('/')[0] as keyof typeof sources.revisions;
  const path = key.slice(repo.length + 1);
  const revision = (sources.overrides as Record<string, string>)[key] ?? sources.revisions[repo];
  const url = 'https://raw.githubusercontent.com/zPanda20/' + upstream(repo) + '/' + revision + '/' + path;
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

// CI starts with an empty cache. Fetch only the listed blobs in each pinned
// tree instead of sending hundreds of individual requests to the raw CDN.
async function primeCache() {
  const groups = new Map<string, string[]>();
  for (const key of Object.keys(sources.sha256)) {
    const repo = key.split('/')[0] as keyof typeof sources.revisions;
    const revision = (sources.overrides as Record<string, string>)[key] ?? sources.revisions[repo];
    const id = repo + '/' + revision;
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(key);
  }
  for (const [id, keys] of groups) {
    const [repo, revision] = id.split('/');
    const dir = await mkdtemp(join(tmpdir(), 'mw-content-'));
    const git = (...args: string[]) => promisify(execFile)('git', args, {
      cwd: dir, env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GIT_LFS_SKIP_SMUDGE: '1' },
    });
    const paths = keys.map(key => key.slice(repo.length + 1));
    try {
      await git('init', '--quiet');
      await git('remote', 'add', 'origin', 'https://github.com/zPanda20/' + upstream(repo) + '.git');
      await git('fetch', '--quiet', '--depth=1', '--no-tags', '--filter=blob:none', 'origin', revision);
      // Some Git versions lazily fetch one missing blob per restore path.
      // Request the exact object IDs in one round trip before materialising.
      const { stdout } = await git('ls-tree', '-r', revision, '--', ...paths);
      const blobs = stdout.trim().split('\n').map(row => row.split(/\s+/)[2]);
      assert.equal(blobs.length, paths.length, 'Missing pinned paths in ' + id);
      await git('fetch', '--quiet', '--no-tags', '--no-write-fetch-head', 'origin', ...new Set(blobs));
      // Respect byte-for-byte upstream digests even on Windows.
      await git('-c', 'core.autocrlf=false', 'restore', '--source=' + revision, '--worktree', '--', ...paths);
      for (const [i, key] of keys.entries()) {
        const digest = sources.sha256[key as keyof typeof sources.sha256];
        const bytes = await readFile(join(dir, paths[i]));
        assert.equal(hash(bytes), digest, 'Source mismatch for ' + key);
        await writeFile(root + 'cache/' + digest, bytes);
      }
      console.log('Verified', keys.length, 'files from', id);
    } catch (err) {
      if (err instanceof assert.AssertionError) throw err;
      console.warn('Git fetch failed for', id, 'using individual downloads instead');
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }
}

await mkdir(root + 'cache', { recursive: true });
if (process.env.GITHUB_ACTIONS === 'true' || process.argv.includes('--git')) await primeCache();
const files = Object.entries(sources.sha256);
for (let i = 0; i < files.length; i += 6) await Promise.all(files.slice(i, i + 6).map(prepare));
await prepareOvalScenery();
console.log('Verified', files.length, 'source inputs');
const { prototypeSize } = await import('../src/rules/lmp900.ts');
const { LMP900 } = await import('../content/generated/livery-garage/src/lmp900.ts');
const { GT1 } = await import('../content/generated/livery-garage/src/gt1.ts');
const { mixedField } = await import('../src/race/multiclass.ts');
const grid = mixedField({ model: 'audi', gt: 'viper', track: 'daytona', format: 'mixed', size: 40, laps: 12 });
assert.equal(GT1.length, 10);
assert.equal(LMP900.length, 10);
for (const entry of grid.entries) {
  const car = (entry.classId === 'gt1' ? GT1 : LMP900).find(car => car.id === entry.model)!;
  const paint = car.liveries.find(p => p.id === entry.livery)!;
  assert.equal(paint.name, entry.teamName, 'Wrong team paint on ' + car.id);
  if (paint.race) assert.equal(Number(paint.race), entry.driver.number);
}
const { gtSize } = await import('../src/rules/mixed.ts');
const cars = [
  ...GT1.map(({ id, spec }) => ({ id, folder: 'gt1', spec, expected: gtSize })),
  ...Object.keys(bodies).map(id => ({ id, folder: 'class-1', spec: factorySpec(id), expected: dimensions })),
  ...LMP900.map(({ id, spec }) => ({ id, folder: 'lmp900', spec, expected: prototypeSize })),
];
for (const { id, folder, spec, expected } of cars) {
  const data = await readFile(root + 'livery-garage/assets/' + folder + '/' + id + '.glb');
  const gltf = await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer, '');
  const model = prepareCar(gltf.scene, spec).root;
  const size = new Box3().setFromObject(model, true).getSize(new Vector3());
  const wheel = (id: string) => model.getObjectByName('Wheel_' + id)!;
  for (const corner of ['FL', 'FR', 'RL', 'RR']) {
    assert(Math.abs(new Box3().setFromObject(wheel(corner), true).min.y) < 0.001, corner + ' tyre off ground');
  }
  const wheelbase = wheel('FL').position.z - wheel('RL').position.z;
  const measured = { length: size.z, width: size.x, height: size.y, wheelbase };
  for (const key of Object.keys(expected) as (keyof typeof expected)[]) {
    const tolerance = id === 'mazda' || key === 'wheelbase' ? 0.001 : folder === 'class-1' ? 0.10 : 0.025;
    assert(Math.abs(measured[key] - expected[key]) < tolerance, 'Unexpected ' + id + ' ' + key);
  }
  console.log(folder, id, size.toArray(), wheelbase);
}

// The sign at Hockenheim's Nordkurve stands where the C1 cars drive.
const { prepareContext } = await import('../src/race/context.ts');
const home = await prepareContext(), definition = home.track.def as unknown as { data: { turns: { name: string; s: number }[] } };
const line = home.lines.main;
const turn = definition.data.turns.find(t => t.name === 'Nordkurve')!;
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
