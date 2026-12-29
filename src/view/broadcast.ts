import { sampleChannel, type Standing, type TimelineView } from 'race-manager-3d-engine';
import type { Battle } from 'race-manager-3d-engine/director';

// The engine samples custom channels at the nearest frame. Match the
// competitors' smooth motion, without interpolating to or from the absent car.
export function paceDistance(tl: TimelineView, time: number, channel = 'paceCar') {
  const frame = time / tl.frameDt;
  const i = Math.floor(frame);
  const from = sampleChannel(tl, i * tl.frameDt, 0, channel);
  const to = sampleChannel(tl, (i + 1) * tl.frameDt, 0, channel);
  if (!from || !to) return sampleChannel(tl, time, 0, channel);
  return from + (to - from) * (frame - i);
}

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

// The engine's live tower puts all finishers first. At a shared chequered
// flag a lapped finisher can still be behind cars completing a longer distance.
export function mixedOrder(rows: Standing[]) {
  if (!rows.some(r => r.finished)) return rows;
  return [...rows].sort((a, b) => Number(a.retired) - Number(b.retired) ||
    b.lap - a.lap || a.position - b.position).map((r, i) => ({ ...r, position: i + 1 }));
}

export function classOrder(rows: Standing[], included: (car: number) => boolean) {
  const group = rows.filter(r => included(r.car));
  const offset = group[0]?.position === 1 ? 0 : group[0]?.gap;
  return group.map((r, i) => ({ ...r, position: i + 1,
    gap: i && !group[0].finished && offset != null && r.gap !== null && r.gap >= offset ? r.gap - offset : null }));
}

// As in Parc Fermé's gaps.ts prefer the closer neighbour of the car in shot.
// When it is running alone, offer the closest contest elsewhere in the field.
export function fight(battles: Battle[], order: Standing[], crossed: ReadonlySet<number>, camera: number) {
  const valid = battles.filter(b => interval(order, order[b.position], crossed) !== null);
  valid.sort((a, b) => a.gap - b.gap);
  return valid.find(b => b.cars.includes(camera)) ?? valid[0] ?? null;
}
