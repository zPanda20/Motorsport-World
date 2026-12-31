// Read-only views of the world for screens and reports. No DOM, no storage, stable ids.
import type { CalendarEvent, Contract, Entry, Id, Org, Person, ResultRow, SeasonRecord, SeriesDef, SeriesState, Standings, TrackRef, Transfer, World, WorldData } from './types.ts';
import { unpackRows } from './rows.ts';
import { toWatch } from './core.ts';
import { covers, driversOfEntry, freeOf, seasonOf } from './build.ts';

export type SeriesView = { def: SeriesDef; state: SeriesState; open: boolean; cycle: SeriesDef['cycles'][number] | null; classes: Id[]; entries: Entry[];
  /** False while the series is still a secret or a rumour: don't show its first year yet. */
  announced: boolean };
export type EventView = CalendarEvent & { series: SeriesDef; track: TrackRef; mine: boolean; clashes: Id[]; /** The player wants to watch it. */ watch: boolean };
export type TeamView = { org: Org; entries: (Entry & { drivers: Person[] })[]; staff: { contract: Contract; person: Person }[]; seasons: SeasonRecord[] };
export type PersonView = { person: Person; age: number; contracts: Contract[]; seasons: { record: SeasonRecord; position: number; points: number; orgId: Id }[]; transfers: Transfer[] };

const entriesIn = (world: World, seriesId: Id) => (world.series[seriesId]?.entryIds ?? []).map(id => world.entries[id]).filter(Boolean);

export function seriesViews(world: World, data: WorldData): SeriesView[] {
  return data.series.filter(def => world.series[def.id]).map(def => {
    const state = world.series[def.id];
    const cycle = def.cycles.find(c => c.id === state.cycleId) ?? null;
    return { def, state, open: !!cycle, cycle, classes: cycle?.classes.map(c => c.classId) ?? [], entries: entriesIn(world, def.id),
      announced: !!cycle || state.opens - seasonOf(world) <= 2 };
  });
}

export function calendarView(world: World, data: WorldData): EventView[] {
  const mineIn = new Set(world.player.orgIds.flatMap(id => Object.values(world.entries).filter(e => e.orgId === id).map(e => e.seriesId)));
  const fallback: TrackRef = { id: '?', name: 'Unknown track', region: 'europe', kind: 'road', lapKm: 4 };
  return world.calendar.map(event => {
    const series = data.series.find(s => s.id === event.seriesId)!;
    const mine = mineIn.has(event.seriesId);
    // A clash is another race of the player's teams in the same week.
    const clashes = mine ? world.calendar.filter(o => o.id !== event.id && o.week === event.week && mineIn.has(o.seriesId)).map(o => o.id) : [];
    return { ...event, series, track: data.tracks.find(t => t.id === event.trackId) ?? { ...fallback, id: event.trackId }, mine, clashes, watch: !series.resultsOnly && toWatch(world, event) };
  });
}

export function standingsOf(world: World, seriesId: Id, classId?: Id): Standings | undefined {
  return world.standings.find(s => s.seriesId === seriesId && (!classId || s.classId === classId));
}

export function teamView(world: World, orgId: Id): TeamView {
  const org = world.orgs[orgId];
  if (!org) throw Error('There is no team ' + orgId);
  const year = seasonOf(world);
  const entries = Object.values(world.entries).filter(e => e.orgId === orgId).sort((a, b) => a.seriesId.localeCompare(b.seriesId) || a.car - b.car)
    .map(e => ({ ...e, drivers: driversOfEntry(world, e.id, year) }));
  const staff = Object.values(world.contracts).filter(c => c.orgId === orgId && c.kind === 'staff' && covers(c, year)).map(contract => ({ contract, person: world.people[contract.personId] })).filter(s => s.person);
  return { org, entries, staff, seasons: world.history.seasons.filter(s => s.teams.some(t => t.id === orgId)) };
}

export function personView(world: World, personId: Id): PersonView {
  const person = world.people[personId];
  if (!person) throw Error('There is no person ' + personId);
  const seasons = world.history.seasons.flatMap(record => {
    const at = record.drivers.findIndex(r => r.id === personId);
    if (at < 0) return [];
    const seat = record.seats.find(s => s.driverIds.includes(personId));
    return [{ record, position: at + 1, points: record.drivers[at].points, orgId: seat?.orgId ?? '' }];
  });
  return { person, age: world.date.year - person.born, contracts: Object.values(world.contracts).filter(c => c.personId === personId).sort((a, b) => a.from - b.from),
    seasons, transfers: world.history.transfers.filter(t => t.personId === personId) };
}

export const driversOf = (world: World, entryId: Id): Person[] => driversOfEntry(world, entryId);
export const freeAgents = (world: World, role: Person['roles'][number] = 'driver'): Person[] => freeOf(world, role);

/** The rows of any race, this season's or an old one's. Old races that weren't jewels or the player's own have
 *  short rows: no grid, best lap or stops. */
export function raceRows(world: World, raceId: Id): ResultRow[] | null {
  return world.races[raceId]?.result.rows ?? world.history.races[raceId]?.result.rows ?? (world.history.results[raceId] === undefined ? null : unpackRows(world.history.results[raceId]));
}
