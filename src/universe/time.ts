import type { AdvanceTo, RaceTicket, StopReason, World, WorldData, WorldDate } from './types.ts';
export type Progress = { date: WorldDate; done: number; of: number; text?: string };
export type AdvanceOptions = {
  onProgress?: (p: Progress) => void;
  // How races nobody watches are resolved: the quick model (default), or each series' runner
  // (a full engine race without a picture) for the series listed here, e.g. the player's own.
  fullRaces?: string[];
};
export function advanceWorld(_w: World, _to: AdvanceTo, _d: WorldData, _o: AdvanceOptions = {}): Promise<{ world: World; stopped: StopReason; ticket?: RaceTicket }> { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
