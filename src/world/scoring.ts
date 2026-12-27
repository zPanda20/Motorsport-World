import { selectFeature, type HeatResult } from './eligibility.ts';

export type Competitor = {
  entryId: string; organisationId: string; make: string; independent: boolean; driver: { id: string };
};
export type Finish = { entryId: string; status: 'finished' | 'retired' | 'dns' | 'dsq' };
export type Round = {
  id: string;
  qualifying: string[]; // All entrants in official order, including those without a time.
  untimed?: string[];
  a: Finish[];
  b: Finish[];
  feature: Finish[];
};
export type Standing = { id: string; points: number; countback: number[] };
export type Payment = { roundId: string; entryId: string; rank: number; amount: number };

type Stage = 'a' | 'b' | 'feature';
const featurePoints = [40, 32, 26, 22, 18, 15, 12, 10, 9, 8, 7, 6, 5, 4, 2];

export function points(stage: Stage, position: number, status: Finish['status']) {
  if (!Number.isInteger(position) || position < 1) throw Error('Expected a one-based position');
  if (status !== 'finished') return 0;
  return stage === 'feature' ? featurePoints[position - 1] ?? 0 : Math.max(0, 16 - position);
}

function exactGrid(expected: string[], results: string[]) {
  const missing = new Set(expected);
  for (const id of results) if (!missing.delete(id)) throw Error('Unexpected or duplicate result for ' + id);
  if (missing.size) throw Error('Missing result for ' + [...missing][0]);
}

function validate(round: Round, entries: string[]) {
  exactGrid(entries, round.qualifying);
  const absent = new Set(round.untimed);
  if (absent.size !== (round.untimed?.length ?? 0) || [...absent].some(id => !entries.includes(id)))
    throw Error('Invalid untimed entries');
  const through = round.qualifying.filter(id => !absent.has(id)).slice(0, 48);
  const a = through.filter((_, i) => i % 2 === 0);
  const b = through.filter((_, i) => i % 2 === 1);
  for (const row of [...round.a, ...round.b, ...round.feature]) {
    if (!['finished', 'retired', 'dsq', 'dns'].includes(row.status)) throw Error('Unknown classification');
  }
  // Official positions already include penalties. Use them as ordinal keys
  // so the same eligibility routine can check the field without retiming it.
  const official = ({ entryId, status }: Finish, i: number): HeatResult =>
    status === 'finished' ? { entryId, status, timeMs: i + 1 } : { entryId, status };
  const field = selectFeature({ a, b, eliminated: [] }, round.a.map(official), round.b.map(official));
  exactGrid([...field.automatic, ...field.transfers], round.feature.map(r => r.entryId));
}

function prizes(round: Round): Payment[] {
  const starters = round.feature.filter(r => r.status !== 'dns').map(r => r.entryId);
  const qualifying = new Map(round.qualifying.map((id, rank) => [id, rank]));
  const heat = new Map<string, number>();
  for (const rows of [round.a, round.b]) rows.forEach((r, i) => heat.set(r.entryId, i));
  const rest = round.qualifying.filter(id => !starters.includes(id));
  rest.sort((a, b) => (heat.get(a) ?? 24) - (heat.get(b) ?? 24) || qualifying.get(a)! - qualifying.get(b)!);
  // Provisional units. Even the last qualifier receives the full base.
  return [...starters, ...rest].map((entryId, i) => ({
    roundId: round.id, entryId, rank: i + 1, amount: 100 + 10 * (qualifying.size - i - 1),
  }));
}

function table(ids: string[]) {
  const rows = new Map<string, Standing>();
  for (const id of ids) {
    if (!id) throw Error('Missing championship identity');
    if (!rows.has(id)) rows.set(id, { id, points: 0, countback: Array(24).fill(0) });
  }
  return rows;
}

export function rank(a: Standing, b: Standing) {
  if (a.points !== b.points) return b.points - a.points;
  // Wins, then seconds, etc. Use a locale-independent fallback for a dead heat.
  for (let i = 0; i < a.countback.length; i++) {
    if (a.countback[i] !== b.countback[i]) return b.countback[i] - a.countback[i];
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// Rebuild from complete, official rounds. Nothing is credited on a replay.
export function score(entries: Competitor[], rounds: Round[]) {
  const seats = new Map(entries.map(e => [e.entryId, e]));
  const drivers = table(entries.map(e => e.driver.id));
  const teams = table(entries.map(e => e.organisationId));
  const makes = table(entries.map(e => e.make));
  const independent = new Set(entries.filter(e => e.independent).map(e => e.organisationId));
  if (entries.length !== seats.size || entries.length !== drivers.size || entries.some(e => !e.entryId))
    throw Error('Missing or duplicate competitor');
  if (entries.some(e => independent.has(e.organisationId) !== e.independent))
    throw Error('Inconsistent independent team status');

  const seen = new Map<string, string>();
  const payments: Payment[] = [];
  for (const round of rounds) {
    if (!round.id) throw Error('Missing round ID');
    validate(round, [...seats.keys()]);
    const result = (rows: Finish[]) => rows.map(r => [r.entryId, r.status]);
    const signature = JSON.stringify([round.qualifying, [...round.untimed ?? []].sort(),
      result(round.a), result(round.b), result(round.feature)]);
    if (seen.has(round.id)) {
      if (signature !== seen.get(round.id)) throw Error('Conflicting result for ' + round.id);
      continue;
    }
    seen.set(round.id, signature);
    payments.push(...prizes(round));
    for (const stage of ['a', 'b', 'feature'] as const) {
      // Each team and make counts its best two finishers in this race.
      const counted = new Map<Standing, number>();
      round[stage].forEach(({ entryId, status }, i) => {
        if (status !== 'finished') return;
        const e = seats.get(entryId)!;
        for (const row of [drivers.get(e.driver.id)!, teams.get(e.organisationId)!, makes.get(e.make)!]) {
          const n = counted.get(row) ?? 0;
          if (n >= 2) continue;
          counted.set(row, n + 1);
          row.points += points(stage, i + 1, status);
          row.countback[i]++;
        }
      });
    }
  }
  const ordered = [...teams.values()].sort(rank);
  return {
    drivers: [...drivers.values()].sort(rank),
    teams: ordered,
    manufacturers: [...makes.values()].sort(rank),
    independents: ordered.filter(row => independent.has(row.id)),
    payments,
  };
}
