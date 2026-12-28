import { TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';

const incidents = new Set(['contact', 'spin', 'barrier', 'off', 'rejoin', 'mistake']);
const ticks = (seconds: number) => Math.round(seconds * TICK_RATE);

// Use the complete event stream. The engine confirms an overtake several
// seconds after the order change, so an incident can appear before or after it.
// Check lap one at the change, not at confirmation.
export function cleanPasses(events: readonly RaceEvent[], entries: readonly { classId: string }[],
  pastStart: (car: number, time: number) => boolean) {
  const cars = entries.map(() => ({
    finish: Infinity, incidents: [] as { from: number; to: number }[],
  }));
  for (const e of events) {
    if (e.type === 'finish') cars[e.cars[0]].finish = e.tick;
    if (!incidents.has(e.type)) continue;
    for (const i of e.cars) {
      const history = cars[i].incidents;
      // Keep an excursion open until a rejoin, even across a long recovery.
      if (e.type === 'rejoin') {
        const off = history.find(period => period.to === Infinity);
        if (off) off.to = e.tick;
      }
      history.push({ from: e.tick, to: e.type === 'off' ? Infinity : e.tick });
    }
  }
  return events.filter(e => {
    if (e.type !== 'overtake') return false;
    const [a, b] = e.cars;
    if (entries[a].classId !== entries[b].classId) return false;
    const change = ticks(e.t), from = change - 6 * TICK_RATE, to = e.tick + 2 * TICK_RATE;
    return e.cars.every(i => {
      const car = cars[i];
      return pastStart(i, e.t) && e.tick < car.finish &&
        !car.incidents.some(period => period.from <= to && period.to >= from);
    });
  });
}

/** The timeline is sorted by the time of the move, not by confirmation tick. */
export function nextClassPass(events: readonly RaceEvent[], entries: readonly { classId: string }[],
  pastStart: (car: number, time: number) => boolean, group: string, now: number, through: number) {
  // The engine can wait 8 s to confirm a pass. Include the incident window
  // and one frame of tolerance, even for a pass confirmed more quickly.
  const pass = cleanPasses(events, entries, pastStart).find(e =>
    e.t > now + 6 && e.t + 10.1 <= through && (!group || entries[e.cars[0]].classId === group));
  return pass && { time: pass.t - 6, car: pass.cars[0] };
}
