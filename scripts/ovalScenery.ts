import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';

// Parc Fermé shares these helpers with street circuits. Keep the oval assets
// isolated from the Roval, airport and city data. Extract only from verified
// inputs. If the upstream boundaries change, fail the import for review.
export async function prepareOvalScenery() {
  const root = 'content/generated/parc-ferme-gen4/client/src/race/';
  async function adapt(file: string, select: (source: string) => string) {
    const path = root + file + '.ts';
    const source = await readFile(path, 'utf8');
    const result = select(source);
    assert.notEqual(result, source, 'Review upstream oval dependencies in ' + file);
    await writeFile(path, result);
  }
  function part(source: string, start: string, end?: string) {
    const i = source.indexOf(start);
    const j = end ? source.indexOf(end, i + start.length) : source.length;
    assert(i >= 0 && j > i, 'Missing upstream helper ' + start);
    return source.slice(i, j);
  }
  await adapt('trackside/speedways', source => source
    .replace(/^import .* from '\.\/roval';\n/m, '')
    .replace(part(source, "/** Where the Roval's last chicane", 'export const SPEEDWAYS'), '')
    .replace(/^  'charlotte-roval': ROVAL,\n/m, ''));
  await adapt('trackside/street', source => source.replace("import type { TyreWalls } from './trackside';",
    "type TyreWalls = (s: number, side: Side) => string | null;"));
  await adapt('trackside/airfield', source => [
    "import * as THREE from 'three';",
    "import type { FlatBuilder } from './build';",
    part(source, 'export function layer(', 'export function flatArea('),
  ].join('\n'));
  await adapt('trackside/marrakeshRace', source => [
    "import type { Site, V3 } from './build';",
    "import { stroke } from './runOffPaint';",
    "import { strokes } from './burke';",
    part(source, 'export function letters(', '/** Over the end of the straight'),
  ].join('\n'));
  await adapt('scenery', source => [
    "import * as THREE from 'three';",
    "import { roadLift, type Track } from 'race-manager-3d-engine';",
    part(source, 'const KERB_LENGTH', '/** Stretches'),
    part(source, 'const ROAD =', 'export interface Scenery'),
    part(source, 'type Edge =').replace('function band(', 'export function band(')
      .replace('function chequers(', 'export function chequers('),
  ].join('\n'));
}
