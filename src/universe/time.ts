import type { AdvanceTo, RaceTicket, StopReason, World, WorldData, WorldDate } from './types.ts';
export type Progress = { date: WorldDate; done: number; of: number; text?: string };
export function advanceWorld(_w: World, _to: AdvanceTo, _d: WorldData, _p?: (p: Progress) => void): { world: World; stopped: StopReason; ticket?: RaceTicket } { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
