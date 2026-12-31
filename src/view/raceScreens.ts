// Race screens by id (SeriesDef.screen). Each lane that brings a screen adds one line.
import type { RaceScreen } from '../universe/screen.ts';
import type { RaceSetup, SeriesDef, TrackRef, WorldData } from '../universe/types.ts';
import { runners } from '../universe/runners.ts';
import { formats } from '../race/formats.ts';
import { planOf } from '../race/open.ts';

export const raceScreens: Record<string, () => Promise<RaceScreen>> = {
  viewer: async () => (await import('./viewerScreen.ts')).viewerScreen,
  stock: async () => (await import('./viewerScreen.ts')).stockScreen,
  rallyx: () => import('../series/rallyx/screen.ts').then(m => m.rallyxScreen),
  voltx: async () => (await import('../series/voltx/screen.ts')).voltxScreen,
};

/** Screens that show a race but take no calls yet, so the career only offers "Watch". Take a screen out when it can. */
export const watchOnly: readonly string[] = [];
/** The game's own viewer shows several kinds of race. These runners' races take calls in it (WorldView.calls, src/view/worldRace.ts). */
const callRunners: readonly string[] = ['gp1', 'r500', 'stock', 'gt3', 'endurance'];
/** Whether the player can make calls in this series' races, or only watch them. */
export const takesCalls = (series: SeriesDef): boolean => !watchOnly.includes(series.screen) &&
  ((series.screen !== 'viewer' && series.screen !== 'stock') || callRunners.includes(series.runner));

/**
 * Whether the career can open this race: yes, or the reason it can't. The game's own viewer shows what its runner
 * can race in full (src/race/formats.ts), the other screens every track with a source.
 */
export function canShow(series: SeriesDef, track: TrackRef, setup: RaceSetup, data: WorldData): true | string {
  const no = 'This race can’t be watched yet.';
  if (series.resultsOnly || !Object.hasOwn(raceScreens, series.screen)) return no;
  if (series.screen !== 'viewer' && series.screen !== 'stock') return track.source ? true : no;
  const runner = Object.hasOwn(formats, series.runner) && runners.find(r => r.id === series.runner);
  if (!runner) return no;
  return runner.canRun(setup, data) || (setup.weather === 'dry' ? no : 'Only dry races can be watched yet.');
}

/** The weather the race really gets: ovals and stock cars wait for a dry track (src/race/open.ts). */
export function skyOf(series: SeriesDef, setup: RaceSetup): RaceSetup['weather'] {
  const plan = callRunners.includes(series.runner) && planOf(setup);
  return plan && typeof plan !== 'string' ? plan.weather : setup.weather;
}
