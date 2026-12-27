import type { Event } from '../race/championship.ts';
import { teams } from '../race/grid.ts';
import { roster, type Seat } from './roster.ts';
import { points, rank } from './scoring.ts';
import { official, type Report } from './season.ts';

export const series = ['cup', 'trophy'] as const;
export type Series = typeof series[number];
export type Assignment = Series | 'none';
export type Pair = Record<Series, Report>;
export type OverlapSave = { version: 1; log: { assignment: Assignment; reports: Pair }[] };

const mazda = teams.mazda.id;
export const dates = [
  { cup: 'hockenheim', trophy: 'fuji' },
  { cup: 'fuji', trophy: 'hockenheim' },
] as const;

export function eventsFor(round: number, assignment: Assignment): Record<Series, Event> {
  if (!Number.isInteger(round) || !dates[round]) throw Error('Unknown race date');
  if (assignment !== 'none' && !series.includes(assignment)) throw Error('Invalid engineer assignment');
  const field = roster(54);
  const cup = field.slice(0, 12);
  const factory = cup.filter(e => e.organisationId === mazda);
  // Interleave the next four trios. The fourth trio drives the second Mazda programme.
  const trophy = [0, 3, 6, 9, 1, 4, 7, 10, 2, 5, 8, 11].map(i => {
    const e = field[12 + i];
    return i < 9 ? e : { ...structuredClone(factory[i - 9]), driver: { ...e.driver, team: mazda } };
  });
  function race(key: Series, grid: Seat[]): Event {
    const competitionId = 'c1-' + key;
    const seasonId = competitionId + '-01';
    const entries = grid.map(e => ({
      ...e, competitionId, seasonId, programmeId: competitionId + '-' + e.organisationId,
      seatId: competitionId + '-' + e.seatId, entryId: seasonId + '-' + e.seatId,
      calls: { preparation: assignment === key && e.organisationId === mazda ? 0.005 : 0 },
    }));
    const seed = 27 + 200 * round + 100 * series.indexOf(key);
    return { id: seasonId + '-' + round + '-' + assignment, track: dates[round][key],
      stage: 'b', career: false, field: { seed, laps: 5, weather: 'dry', entries } };
  }
  const events = { cup: race('cup', cup), trophy: race('trophy', trophy) };
  const entries = series.flatMap(key => events[key].field.entries);
  for (const ids of [entries.map(e => e.driver.id), entries.map(e => e.seatId), entries.map(e => e.entryId)]) {
    if (new Set(ids).size !== 24) throw Error('Incomplete or double-booked grid');
  }
  return events;
}

export function roundCost(assignment: Assignment) {
  return 10 * series.length + (assignment === 'none' ? 0 : 30);
}

export function classification(key: Series, report: Report) {
  const grid = eventsFor(0, 'none')[key].field.entries;
  return official(grid.map(e => e.entryId), report.rows);
}

function table(entries: Seat[]) {
  return new Map(entries.map(seat => [seat.entryId, {
    seat, id: seat.driver.id, points: 0, countback: Array<number>(entries.length).fill(0),
  }]));
}

function standings(rows: ReturnType<typeof table>) {
  return [...rows.values()].sort(rank).map(({ seat, points }) => ({ seat, points }));
}

// The paired log is authoritative. Rebuild both competitions and all Mazda transactions together.
export function inspect(save: OverlapSave) {
  if (save.version !== 1 || !Array.isArray(save.log) || save.log.length > dates.length)
    throw Error('Unsupported overlap save');
  const initial = eventsFor(0, 'none');
  const scores = { cup: table(initial.cup.field.entries), trophy: table(initial.trophy.field.entries) };
  let balance = 100;
  const ledger = [];
  for (const [round, { assignment, reports }] of save.log.entries()) {
    const events = eventsFor(round, assignment);
    const cost = roundCost(assignment);
    if (balance < cost) throw Error('Insufficient Mazda funds');
    const income = { cup: 0, trophy: 0 };
    if (Object.keys(reports).length !== series.length) throw Error('Expected one pair of results');
    for (const key of series) {
      const event = events[key];
      const report = reports[key];
      if (report?.id !== event.id || report.stage !== event.stage || !Array.isArray(report.rows) ||
          typeof report.checksum !== 'string' || !/^[0-9a-f]{16}$/.test(report.checksum))
        throw Error('Invalid race report for ' + event.id);
      const rows = classification(key, report);
      rows.forEach(({ entryId, status, lapsDown }, i) => {
        if ((lapsDown ?? 0) >= event.field.laps) throw Error('Invalid finish distance');
        if (status !== 'finished') return;
        const driver = scores[key].get(entryId)!;
        const earned = points('b', i + 1, status);
        driver.points += earned;
        driver.countback[i]++;
        if (driver.seat.organisationId === mazda) income[key] += earned;
      });
    }
    balance += income.cup + income.trophy - cost;
    ledger.push({ cost, income, balance });
  }
  return { balance, ledger, tables: { cup: standings(scores.cup), trophy: standings(scores.trophy) } };
}

export function settle(save: OverlapSave, assignment: Assignment, reports: Pair): OverlapSave {
  const next = structuredClone({ version: save.version, log: [...save.log, { assignment, reports }] });
  inspect(next);
  return next;
}
