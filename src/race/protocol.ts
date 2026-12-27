import type { SessionRef } from './savedEvent.ts';
import type { Model, Order } from './strategy.ts';
import type { CarResult, RaceEvent, TimelineInfo } from 'race-manager-3d-engine';

export type RaceSummary = {
  seed: number;
  ticks: number;
  team?: Model | null;
  orders?: (Order & { tick: number })[];
  checksum: string;
  classification: (CarResult & { entryId: string; driverId: string })[];
};

// The worker never receives camera or playback controls. Tick demand is absolute.
export type WorkerRequest =
  | { type: 'init'; strategy: boolean; ref?: SessionRef; trial?: string }
  | { type: 'start'; team: Model | null }
  | { type: 'advance'; tick: number; orders: Order[] };
export type WorkerReply =
  | { type: 'ready'; info: TimelineInfo; frame: Float32Array }
  | { type: 'frames'; frames: { tick: number; frame: Float32Array }[]; events: RaceEvent[];
      receipts: { order: Order; tick: number; rejection?: string }[]; result?: RaceSummary }
  | { type: 'error'; message: string };
