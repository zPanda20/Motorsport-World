import type { Standing } from 'race-manager-3d-engine';
import type { Battle } from 'race-manager-3d-engine/director';

// Keep the original running order. Skipping a car in the pits must not create a
// battle between non-neighbours. Pre-line estimates also aren't measured splits.
function split(row: Standing, crossed: ReadonlySet<number>) {
  if (row.finished || row.retired || row.onBranch || !crossed.has(row.car)) return null;
  return row.position === 1 ? 0 : row.gap;
}

export function interval(order: Standing[], row: Standing, crossed: ReadonlySet<number>) {
  const ahead = order[row.position - 2];
  if (!ahead) return null;
  const a = split(ahead, crossed), b = split(row, crossed);
  return a === null || b === null || b < a ? null : b - a;
}

// As in Parc Fermé's gaps.ts prefer the closer neighbour of the car in shot.
// When it is running alone, offer the closest contest elsewhere in the field.
export function fight(battles: Battle[], order: Standing[], crossed: ReadonlySet<number>, camera: number) {
  const valid = battles.filter(b => interval(order, order[b.position], crossed) !== null);
  valid.sort((a, b) => a.gap - b.gap);
  return valid.find(b => b.cars.includes(camera)) ?? valid[0] ?? null;
}
