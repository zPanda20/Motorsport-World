// The races of the alpha world that the viewer can show, by SeriesDef.runner. Each racing lane adds its own:
// `start` runs the race in the viewer's worker, `view` (src/view/worldRace.ts) says what the picture needs.
import type { TimelineInfo } from 'race-manager-3d-engine';
import type { RaceOrder, RaceSetup } from '../universe/types.ts';
import type { WorkerReply } from './protocol.ts';

export type WorldSession = {
  info: TimelineInfo;
  initial(): Float32Array;
  /** Run to this tick. `calls` take effect on the first tick of the run. The last packet carries `result.world`. */
  advance(tick: number, calls: RaceOrder[]): Extract<WorkerReply, { type: 'frames' }>;
  dispose(): void;
};
export type RaceFormat = { start(setup: RaceSetup): Promise<WorldSession> };

const endurance: RaceFormat = { start: async setup => (await import('./endurance.ts')).startEnduranceSession(setup) };
const open: RaceFormat = { start: async setup => (await import('./openSession.ts')).startOpenSession(setup) };

export const formats: Record<string, RaceFormat> = {
  gp1: open, r500: open, stock: open, gt3: open,
  endurance,
};
