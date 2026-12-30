// RallyX's part of the world. It keeps what only RallyX knows about a person (gravel, tarmac and
// jump skill) and hands it to every RallyX race, and it draws RallyX's own field into the world
// when the series opens. Its state is world.modules.rallyx and nowhere else.
import type { RaceSetup, World, WorldModule } from '../../universe/types.ts';
import type { RallyxRules } from './event.ts';
import type { Surfaces } from './seed.ts';

export type RallyxState = { surfaces: Record<string, Surfaces>; opened?: number };
export const isRallyx = (seriesId: string) => seriesId.startsWith('rallyx-');
export const stateOf = (world: World): RallyxState => (world.modules.rallyx ??= { surfaces: {} }) as RallyxState;

export const rallyxModule: WorldModule = {
  id: 'rallyx',
  init(world) { stateOf(world); },
  setup(world: World, setup: RaceSetup) {
    if (!isRallyx(setup.seriesId)) return;
    const known = stateOf(world).surfaces;
    const surfaces: Record<string, Surfaces> = {};
    for (const e of setup.entries) for (const id of e.driverIds) if (known[id]) surfaces[id] = known[id];
    const rules = setup.rules as RallyxRules;
    rules.surfaces = surfaces;
    // The World Championship's field is exactly who qualified: everyone starts.
    if (setup.seriesId === 'rallyx-world') rules.entry = setup.entries.length;
  },
};
