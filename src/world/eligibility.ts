/** C1 capacity fixture. Times are best valid laps or equal-distance heat times. */
export interface TimedResult {
  entryId: string;
  timeMs: number;
  penaltyMs?: number;
}

export type HeatResult =
  | (TimedResult & { status: 'finished' })
  | { entryId: string; status: 'retired' | 'dns' | 'dsq'; classified?: boolean };

const HEAT_SIZE = 24;
const AUTOMATIC = 10;

function ranked(rows: readonly TimedResult[]): string[] {
  // Stable sort preserves the supplied order for ties. M0 defines no countback.
  return rows.map(({ entryId, timeMs, penaltyMs = 0 }) => {
    if (timeMs <= 0 || penaltyMs < 0 || !Number.isFinite(timeMs + penaltyMs)) {
      throw new Error('Invalid time or penalty for ' + entryId);
    }
    return { entryId, adjusted: timeMs + penaltyMs };
  }).sort((a, b) => a.adjusted - b.adjusted).map(row => row.entryId);
}

export function seedHeats(timed: readonly TimedResult[]) {
  if (timed.length !== 54 || new Set(timed.map(row => row.entryId)).size !== 54) {
    throw new Error('Expected 54 distinct weekend entries');
  }
  const order = ranked(timed);
  const through = order.slice(0, 2 * HEAT_SIZE);
  return {
    a: through.filter((_, index) => index % 2 === 0),
    b: through.filter((_, index) => index % 2 === 1),
    eliminated: order.slice(2 * HEAT_SIZE),
  };
}

function finishers(grid: readonly string[], rows: readonly HeatResult[]): string[] {
  const pending = new Set(grid);
  for (const row of rows) {
    if (!pending.delete(row.entryId)) throw new Error('Unexpected or duplicate entry ' + row.entryId);
  }
  if (pending.size) throw new Error('Missing heat result');
  // A classification alone never establishes that a car finished.
  return ranked(rows.filter(row => row.status === 'finished'));
}

/** Fixture seeding follows the provisional alternating grid in GAME_DESIGN.md. */
export function selectFeature(
  heats: ReturnType<typeof seedHeats>,
  heatA: readonly HeatResult[],
  heatB: readonly HeatResult[],
) {
  const a = finishers(heats.a, heatA);
  const b = finishers(heats.b, heatB);
  const automatic: string[] = [];
  for (let i = 0; i < AUTOMATIC; i++) {
    if (i < a.length) automatic.push(a[i]!);
    if (i < b.length) automatic.push(b[i]!);
  }
  // Only a heat with more than ten finishers can supply the other's vacancies.
  const vacancies = 2 * AUTOMATIC - automatic.length;
  const transfers = [...a.slice(AUTOMATIC), ...b.slice(AUTOMATIC)].slice(0, vacancies);
  return { automatic, transfers };
}
