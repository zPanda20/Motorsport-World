// Race screens by id (SeriesDef.screen). Each lane that brings a screen adds one line.
import type { RaceScreen } from '../universe/screen.ts';

export const raceScreens: Record<string, () => Promise<RaceScreen>> = {
  voltx: async () => (await import('../series/voltx/screen.ts')).voltxScreen,
};
