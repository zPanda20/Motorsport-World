// Races of past seasons, packed small. A career of twenty years holds tens of thousands of these rows,
// and as objects they were half of a save and most of the time it takes to copy a world.
import type { ResultRow } from './types.ts';

const OUT = ['finished', 'retired', 'dsq', 'dns', 'dnq'] as const;
/** One line per car, best first. The reason comes last, so it may hold any sign but a line break. */
export function packRows(rows: ResultRow[]): string {
  return rows.map(r => [r.entryId, r.classId, r.driverIds.join(' '), r.position, r.classPosition, Math.max(0, OUT.indexOf(r.status as typeof OUT[number])), r.laps, r.timeMs ?? '',
    (r.reason ?? '').replace(/\s+/g, ' ')].join('|')).join('\n');
}
/** The rows again. Saves from before the packing hold them as they are. */
export function unpackRows(packed: string | ResultRow[]): ResultRow[] {
  if (typeof packed !== 'string') return packed;
  if (!packed) return [];
  return packed.split('\n').map(line => {
    const [entryId, classId, drivers, position, classPosition, out, laps, time, ...reason] = line.split('|');
    return { entryId, classId, driverIds: drivers ? drivers.split(' ') : [], position: Number(position), classPosition: Number(classPosition), status: OUT[Number(out)],
      laps: Number(laps), timeMs: time === '' ? null : Number(time), ...(reason.join('|') ? { reason: reason.join('|') } : {}) };
  });
}
