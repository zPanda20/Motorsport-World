// Race screens by id (SeriesDef.screen). Each lane that brings a screen adds one line.
import type { RaceScreen } from '../universe/screen.ts';
import type { SeriesDef, TrackRef } from '../universe/types.ts';
import { formats } from '../race/formats.ts';

export const raceScreens: Record<string, () => Promise<RaceScreen>> = {
  viewer: async () => (await import('./viewerScreen.ts')).viewerScreen,
  stock: async () => (await import('./viewerScreen.ts')).stockScreen,
  rallyx: () => import('../series/rallyx/screen.ts').then(m => m.rallyxScreen),
  voltx: async () => (await import('../series/voltx/screen.ts')).voltxScreen,
};

/** Screens that show a race but take no calls yet, so the career only offers "Watch". Take a screen out when it can. */
export const watchOnly: readonly string[] = ['viewer', 'stock'];

/** Whether the career can open this race. The game's own viewer shows the runners named in `formats`, the other screens the tracks with a source. */
export const canShow = (series: SeriesDef, track: TrackRef) => !series.resultsOnly && Object.hasOwn(raceScreens, series.screen)
  && (['viewer', 'stock'].includes(series.screen) ? Object.hasOwn(formats, series.runner) : Boolean(track.source));
