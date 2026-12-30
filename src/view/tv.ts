import { standingsAt, type Standing } from 'race-manager-3d-engine';
import { DIRECTOR, SHOTS, type DirectorConfig, type EventReader } from 'race-manager-3d-engine/director';

// What the TV director puts first: the fight for the overall lead and the
// fight for the lead of each class. The engine's director scores a fight by
// how close it is and by its overall place, so a scrap for 14th at 0.1 s beat
// the leaders at 0.4 s, and the GT1 lead, 21st overall, counted for nothing.

/** A car this close behind the one ahead is in the same fight (s). */
export const LEAD_FIGHT = 1;
/** At most this many cars of a class count as fighting for its lead. */
const DEPTH = 3;
/** How much more a fight for a lead counts. */
const LEAD_BONUS = 1.5;

const racing = (row: Standing) => !row.finished && !row.retired && !row.onBranch;

/**
 * The cars in a fight for the overall lead or a class lead: each leader with
 * the cars lined up behind it. A leader on its own is not in a fight.
 */
export function leadFights(order: Standing[], classOf: (car: number) => string): number[] {
  const cars = new Set<number>();
  const groups = new Map<string, Standing[]>([['', []]]);
  for (const row of order) {
    groups.get('')!.push(row);
    const id = classOf(row.car);
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id)!.push(row);
  }
  for (const group of groups.values()) {
    if (!group[0] || !racing(group[0])) continue;
    for (let i = 1; i < Math.min(DEPTH, group.length); i++) {
      const ahead = group[i - 1], row = group[i];
      // The leader has no gap of its own.
      const gap = (row.gap ?? Infinity) - (ahead.gap ?? (ahead.position === 1 ? 0 : Infinity));
      if (!racing(row) || !(gap >= 0 && gap <= LEAD_FIGHT)) break;
      cars.add(ahead.car).add(row.car);
    }
  }
  return [...cars];
}

/** A pass for a class lead is a lead change, and a pass counts by its place in the class. */
function classPasses(classOf: (car: number) => string): EventReader {
  return (e, add, tl) => {
    const [a, b] = e.cars;
    const id = classOf(a);
    if (b === undefined || classOf(b) !== id) {
      return add('overtake', e.t, a, { rival: b, ahead: b, behind: a, position: e.value || undefined });
    }
    const group = standingsAt(tl, e.t).filter(row => classOf(row.car) === id);
    const place = Math.min(...[a, b].map(car => group.findIndex(row => row.car === car) + 1).filter(p => p > 0));
    if (place === 1 && group[0].position > 1) add('lead', e.t, a, { rival: b, ahead: b, behind: a, position: 1, factor: 0.85 });
    else add('overtake', e.t, a, { rival: b, ahead: b, behind: a, position: Number.isFinite(place) ? place : e.value || undefined });
  };
}

/**
 * Settings for the engine's director, and the list of cars it favours. Call
 * `watch` now and then with the running order to keep that list up to date.
 */
export function leadFirst(classOf: (car: number) => string) {
  const focus: number[] = [];
  const config: DirectorConfig = {
    ...DIRECTOR,
    shots: { ...SHOTS, focusBonus: LEAD_BONUS },
    events: { ...DIRECTOR.events, overtake: classPasses(classOf) },
  };
  return {
    focus, config,
    watch(order: Standing[]) {
      focus.length = 0;
      focus.push(...leadFights(order, classOf));
    },
  };
}
