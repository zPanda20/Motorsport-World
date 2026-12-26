import type { CarResult, RaceEvent, TimelineInfo } from 'race-manager-3d-engine';

export type RaceSummary = {
  seed: number;
  ticks: number;
  checksum: string;
  classification: (CarResult & { entryId: string; driverId: string })[];
};

// The worker never receives camera or playback controls. Tick demand is absolute.
export type WorkerRequest = { type: 'advance'; tick: number };
export type WorkerReply =
  | { type: 'ready'; info: TimelineInfo; frame: Float32Array }
  | { type: 'frames'; frames: { tick: number; frame: Float32Array }[]; events: RaceEvent[]; result?: RaceSummary }
  | { type: 'error'; message: string };
