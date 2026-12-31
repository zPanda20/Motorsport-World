import type { RoundRef } from '../storage/overlap.ts';
import type { Pair } from '../world/overlap.ts';
import type { SessionRef } from './savedEvent.ts';
import type { Model, Order } from './strategy.ts';
import type { CarResult, RaceEvent, TimelineInfo } from 'race-manager-3d-engine';

export type RemoteTiming = { tick: number; lap: number; order: number[]; finished: boolean };

export type TrafficStats = ReturnType<import('./traffic.ts').TrafficCounter['stats']>;
export type TrafficUpdate = TrafficStats & { tick: number; first?: number };

export type RaceSummary = {
  seed: number;
  ticks: number;
  team?: Model | null;
  orders?: (Order & { tick: number })[];
  checksum: string;
  traffic?: TrafficStats;
  classification: (CarResult & { entryId: string; driverId: string })[];
  /** A race of the alpha world: its result as the world takes it. */
  world?: import('../universe/types.ts').RaceResult;
};

// The worker never receives camera or playback controls. Tick demand is absolute.
export type WorkerRequest =
  | { type: 'init'; strategy: boolean; ref?: SessionRef; trial?: string; overlap?: RoundRef; world?: { runner: string; setup: import('../universe/types.ts').RaceSetup } }
  | { type: 'start'; team: Model | null }
  | { type: 'advance'; tick: number; orders: Order[]; calls?: import('../universe/types.ts').RaceOrder[] };
export type WorkerReply =
  | { type: 'ready'; info: TimelineInfo; frame: Float32Array }
  | { type: 'frames'; frames: { tick: number; frame: Float32Array }[]; events: RaceEvent[];
      receipts: { order: Order; tick: number; rejection?: string }[]; result?: RaceSummary; traffic?: TrafficUpdate[]; pair?: Pair; updates?: RemoteTiming[];
      /** A race of the alpha world: the player's calls this packet took, at their ticks, and those it refused. */
      made?: import('../universe/types.ts').RaceOrder[]; refused?: { entryId: string; kind: string; reason: string }[] }
  | { type: 'error'; message: string };
