// Race screens by id (SeriesDef.screen). Each lane that brings a screen adds one line.
import type { RaceScreen } from '../universe/screen.ts';

export const raceScreens: Record<string, () => Promise<RaceScreen>> = {
  rallyx: () => import('../series/rallyx/screen.ts').then(m => m.rallyxScreen),
};
