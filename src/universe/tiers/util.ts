// Small readers and writers the tiers module shares. Nothing here draws random numbers.
import type { Contract, Entry, Id, Movement, Org, RulesCycleDef, SeasonSummary, SeriesDef, StandingRow, World, WorldData } from '../types.ts';
import { stateOf, TUNING } from './state.ts';

export const defOf = (data: WorldData, id: Id): SeriesDef | undefined => data.series.find(s => s.id === id);
export function cycleOf(world: World, data: WorldData, seriesId: Id): RulesCycleDef | null {
  const st = world.series[seriesId], def = defOf(data, seriesId);
  if (!st || !def || !st.cycleId) return null;
  return def.cycles.find(c => c.id === st.cycleId) ?? null;
}
export const isOpen = (world: World, data: WorldData, seriesId: Id) => cycleOf(world, data, seriesId) !== null;
export const classSpec = (world: World, data: WorldData, seriesId: Id, classId: Id) =>
  cycleOf(world, data, seriesId)?.classes.find(c => c.classId === classId);

export const alive = (o: Org | undefined): o is Org => !!o && o.folded === undefined;
export const entriesIn = (world: World, seriesId: Id, classId?: Id): Entry[] =>
  Object.values(world.entries).filter(e => e.seriesId === seriesId && (classId === undefined || e.classId === classId));
export const entriesOf = (world: World, orgId: Id): Entry[] => Object.values(world.entries).filter(e => e.orgId === orgId);
export function teamsIn(world: World, seriesId: Id, classId: Id): Id[] {
  return [...new Set(entriesIn(world, seriesId, classId).map(e => e.orgId))];
}

const better = (a: StandingRow, b: StandingRow) => b.points - a.points || b.wins - a.wins || b.podiums - a.podiums || a.best - b.best || (a.id < b.id ? -1 : 1);

/** The final team table of a class in a finished season, best first. */
export function teamTable(world: World, seriesId: Id, classId: Id, year: number): StandingRow[] {
  const rec = world.history.seasons.find(s => s.year === year && s.seriesId === seriesId && s.classId === classId)
    ?? world.standings.find(s => s.year === year && s.seriesId === seriesId && s.classId === classId);
  return rec ? [...rec.teams].sort(better) : [];
}
/** Teams that hold a car in the class now, best first by that season's table. Teams without a row come last. */
export function teamOrder(world: World, seriesId: Id, classId: Id, year: number): Id[] {
  const here = teamsIn(world, seriesId, classId);
  const table = teamTable(world, seriesId, classId, year).map(r => r.id);
  const rank = (id: Id) => { const i = table.indexOf(id); return i < 0 ? 1e6 - (world.orgs[id]?.reputation ?? 0) : i; };
  return here.sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : 1));
}
/** Where a team finished in its class, as a share: 0 = champion, 1 = last. Undefined when it did not race. */
export function finishShare(world: World, seriesId: Id, classId: Id, year: number, orgId: Id): number | undefined {
  const table = teamTable(world, seriesId, classId, year);
  const i = table.findIndex(r => r.id === orgId);
  return i < 0 ? undefined : table.length < 2 ? 0 : i / (table.length - 1);
}

export const activeIn = (c: Contract, year: number) => !c.ended && c.from <= year && c.until >= year;

/** Take a number nobody in the series carries, keeping the car's own when it is free. */
export function freeNumber(world: World, seriesId: Id, wanted: string, self?: Id): string {
  const taken = new Set(entriesIn(world, seriesId).filter(e => e.id !== self).map(e => e.number));
  if (!taken.has(wanted)) return wanted;
  for (let n = 2; n < 1000; n++) if (!taken.has(String(n))) return String(n);
  return wanted;
}

export function link(world: World, entry: Entry, seriesId: Id) {
  for (const st of Object.values(world.series)) st.entryIds = st.entryIds.filter(id => id !== entry.id);
  entry.seriesId = seriesId;
  world.series[seriesId]?.entryIds.push(entry.id);
}
export function record(world: World, summary: SeasonSummary, move: Movement) {
  summary.movements.push(move);
  stateOf(world).log.push({ ...move, year: summary.year });
}

/** What a team pays to run one car in a series for a season, in thousands. */
export function carCost(def: SeriesDef): number {
  return (def as SeriesDef & { money?: { carCost?: number } }).money?.carCost ?? TUNING.carCost[def.kind];
}
export function seasonCost(world: World, data: WorldData, orgId: Id): number {
  return entriesOf(world, orgId).reduce((sum, e) => { const d = defOf(data, e.seriesId); return sum + (d ? carCost(d) : 0); }, 0);
}
