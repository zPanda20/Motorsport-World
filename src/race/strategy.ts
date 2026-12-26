import type { teams } from './grid.ts';

export type Model = keyof typeof teams;
export const modes = ['save', 'balanced', 'push'] as const;
export type Pace = typeof modes[number];
export type Order = { entryId: string; pace?: Pace | 'auto'; stop?: number | 'auto' };
export type Telemetry = {
  car: number; pace: Pace; stop: number; wear: number; queue: number; hold: number;
  lane: number; service: number; stops: number; phase: number; lastLap: number;
  lockedThrough: number; finished: boolean;
};
export type Decision = {
  tick: number; author: 'crew' | 'player'; entryId: string;
  field: 'pace' | 'stop'; value: Pace | number;
};
