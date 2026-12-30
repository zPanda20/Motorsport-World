// Read-only views of the world for screens and reports. No DOM, no storage, stable ids.
import type { CalendarEvent, Contract, Entry, Id, Org, Person, SeasonRecord, SeriesDef, SeriesState, Standings, TrackRef, Transfer, World, WorldData } from './types.ts';

export type SeriesView = { def: SeriesDef; state: SeriesState; open: boolean; cycle: SeriesDef['cycles'][number] | null; classes: Id[]; entries: Entry[] };
export type EventView = CalendarEvent & { series: SeriesDef; track: TrackRef; mine: boolean; clashes: Id[] };
export type TeamView = { org: Org; entries: (Entry & { drivers: Person[] })[]; staff: { contract: Contract; person: Person }[]; seasons: SeasonRecord[] };
export type PersonView = { person: Person; age: number; contracts: Contract[]; seasons: { record: SeasonRecord; position: number; points: number; orgId: Id }[]; transfers: Transfer[] };

export function seriesViews(_w: World, _d: WorldData): SeriesView[] { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
export function calendarView(_w: World, _d: WorldData): EventView[] { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
export function standingsOf(_w: World, _seriesId: Id, _classId?: Id): Standings | undefined { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
export function teamView(_w: World, _orgId: Id): TeamView { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
export function personView(_w: World, _personId: Id): PersonView { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
export function driversOf(_w: World, _entryId: Id): Person[] { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
export function freeAgents(_w: World, _role?: Person['roles'][number]): Person[] { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
