// Points and tables.
import type { Id, StandingRow, Standings, World } from './types.ts';

export const emptyRow = (id: Id): StandingRow => ({ id, points: 0, wins: 0, podiums: 0, poles: 0, starts: 0, best: 0, places: [] });
export function tableFor(world: World, seriesId: Id, classId: Id, year: number): Standings {
  let s = world.standings.find(x => x.seriesId === seriesId && x.classId === classId);
  if (!s) world.standings.push(s = { seriesId, classId, year, round: 0, drivers: [], teams: [], makes: [] });
  return s;
}
export function rowIn(rows: StandingRow[], id: Id): StandingRow {
  let r = rows.find(x => x.id === id);
  if (!r) rows.push(r = emptyRow(id));
  return r;
}
/** One car's result for one row of a table. `round` is 1-based; a row keeps its place in every round. */
export function credit(row: StandingRow, round: number, place: number, points: number, started: boolean, pole: boolean, countStart = true) {
  row.points += points;
  if (started && countStart) row.starts++;
  if (pole) row.poles++;
  if (place === 1) row.wins++;
  if (place >= 1 && place <= 3) row.podiums++;
  if (place >= 1 && (row.best === 0 || place < row.best)) row.best = place;
  while (row.places.length < round) row.places.push(0);
  if (place >= 1 && (row.places[round - 1] === 0 || place < row.places[round - 1])) row.places[round - 1] = place;
}
export function sortRows(rows: StandingRow[]) {
  const count = (r: StandingRow, p: number) => r.places.filter(x => x === p).length;
  rows.sort((a, b) => b.points - a.points || b.wins - a.wins || count(b, 2) - count(a, 2) || count(b, 3) - count(a, 3) || (a.best || 999) - (b.best || 999) || a.id.localeCompare(b.id));
}
