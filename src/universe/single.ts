// One race outside a career: any series, its cars of one era, a track and the weather. The world is made for the
// race and thrown away after it, so nothing here touches a save.
import type { Id, RaceSetup, RaceTicket, World, WorldData } from './types.ts';
import { makeCtx, seriesDef } from './build.ts';
import { createWorld, drawPlan, plannedCycle } from './create.ts';
import { openWeek, ticketFor } from './weekend.ts';
import { formatOf, setGrid, type QualifyingFormat } from './qualifying.ts';

export type SingleRace = {
  seed: number; seriesId: Id; cycleId: Id; trackId: Id;
  /** The series' own big race at this track (`SeriesDef.jewels`), with its grid, length and name. */
  jewel?: boolean;
  weather?: RaceSetup['weather'];
  /** Times the usual distance. */
  length?: number;
  /** Another qualifying format than the series' own. */
  qualifying?: QualifyingFormat;
  /** A certain year of these cars, such as GT3's later ones. Without it, their second. */
  year?: number;
};

const worlds = new Map<string, World>();
/** The world of this number in a year in which the series runs these cars. */
function worldFor(seed: number, seriesId: Id, cycleId: Id, data: WorldData, year?: number): World {
  const def = seriesDef(data, seriesId), plan = drawPlan(seed, data);
  const from = def.opens.from, years = Array.from({ length: 40 }, (_, i) => from + i).filter(y => plannedCycle(plan, def, y)?.id === cycleId);
  if (!years.length) throw Error(def.name + ' never runs these cars');
  // A year in, when every other series has had time to change as well.
  const start = year !== undefined && years.includes(year) ? year : years[Math.min(1, years.length - 1)], key = seed + '/' + start;
  if (!worlds.has(key)) {
    if (worlds.size > 5) worlds.clear();
    worlds.set(key, createWorld({ seed, start, name: '', mode: 'spectator' }, data));
  }
  return worlds.get(key)!;
}

export function singleRace(o: SingleRace, data: WorldData): { world: World; ticket: RaceTicket } {
  const def = seriesDef(data, o.seriesId);
  if (def.resultsOnly || def.qualifies) throw Error(def.name + ' can’t be raced by itself');
  const world = structuredClone(worldFor(o.seed, o.seriesId, o.cycleId, data, o.year));
  const track = data.tracks.find(t => t.id === o.trackId);
  if (!track) throw Error('There is no track ' + o.trackId);
  const jewel = o.jewel ? def.jewels?.find(j => j.trackId === o.trackId) : undefined;
  // Any round that isn't one of the big races, so that the grid is the season's own.
  let round = 1;
  while (!jewel && def.jewels?.some(j => j.round === round)) round++;
  const { year, week } = world.date, id = year + '-' + def.id + '-single';
  world.calendar = [{ id, year, seriesId: def.id, round: jewel?.round ?? round, week, trackId: track.id, name: jewel?.name ?? track.name,
    ...(jewel?.crown ? { crown: jewel.crown } : {}), ...(jewel?.race ? { race: jewel.race } : {}), status: 'ahead' }];
  openWeek(world, makeCtx(world, data));
  const ticket = ticketFor(world, id, 'watch', data), { setup } = ticket;
  setup.weather = o.weather ?? 'dry';
  if (o.length && setup.laps) setup.laps = Math.max(2, Math.round(setup.laps * o.length));
  else if (o.length && setup.minutes) setup.minutes = Math.max(2, setup.minutes * o.length);
  // The weather may have changed, and with it the laps.
  const own = formatOf(def, setup.year, track);
  if (own) setGrid(setup, data, o.qualifying ?? own);
  return { world, ticket };
}
