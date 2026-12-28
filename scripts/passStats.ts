import { TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';

// Score each filtered move against the next confirmed change in the other
// direction. Compare the time of the moves, independent of confirmation order.
export function passStats(events: readonly RaceEvent[], clean: readonly RaceEvent[]) {
  const pairs = new Set<string>();
  const exchanges = new Set(clean);
  const last = new Map<string, RaceEvent>();
  let quick = 0;
  for (const event of events.filter(e => e.type === 'overtake').sort((a, b) => a.t - b.t)) {
    const [a, b] = event.cars;
    const pair = Math.min(a, b) + '/' + Math.max(a, b);
    if (exchanges.has(event)) pairs.add(pair);
    const prev = last.get(pair);
    if (prev && exchanges.has(prev) && prev.cars[0] === b &&
        Math.round((event.t - prev.t) * TICK_RATE) <= 15 * TICK_RATE) quick++;
    last.set(pair, event);
  }
  return { quick, pairs: pairs.size };
}
