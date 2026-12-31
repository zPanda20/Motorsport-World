// RallyX's own code, as built by scripts/rallyx.ts from the commit pinned in content/sources.json.
// The types repeat what this lane uses of RallyX's src/sim/types.ts, src/series/format.ts and
// src/contracts/raceSpec.ts. Nothing else in Motorsport World imports the generated module.
import * as built from '../../../content/generated/rallyx/headless.js';

export type RxWeather = 'dry' | 'damp' | 'wet';
export type RxRatings = { pace: number; racecraft: number; aggression: number; consistency: number; starts: number; gravel: number; tarmac: number; jumps: number };
export type RxDriver = { id: string; team: string; seat: number; name: string; nationality: string; age?: number; code: string; number: number | string; ratings: RxRatings; ownTeam?: RxTeam };
export type RxFreeAgent = Omit<RxDriver, 'team' | 'seat'> & { region: string };
export type RxTeam = { id: string; name: string; short: string; colours: [string, string]; car: string };
export type RxCar = { id: string; make: string; name: string };
export type RxCalls = {
  joker: 'early' | 'mid' | 'late' | 'reactive'; aggression: 'clean' | 'balanced' | 'elbows'; start: 'safe' | 'normal' | 'big';
  setup: { surfaceBias: number; suspension: number }; tyres: 'dry' | 'wet';
};
export type RxEntry = { driver: RxDriver; calls: RxCalls; engineRisk?: number; livery?: string; car?: string };
export type RxSpec = {
  id: string; trackId: string; seed: number; laps: number; entries: RxEntry[]; weather: RxWeather;
  round: 'heat' | 'lcr' | 'semi' | 'final' | 'exhibition'; raceName: string; eventName?: string; focusDriverIds: string[]; returnUrl: string;
};
export type RxCarResult = {
  car: number; position: number; finishTime: number | null; penalty: number; totalTime: number | null; lapTimes: number[];
  bestLap: number | null; jokerLap: number | null; gridPosition: number; status: 'finished' | 'dnf'; note?: string; hits?: { car: number; speed: number }[];
};
export type RxOutcome = { specId: string; results: RxCarResult[]; skipped: boolean };
export type RxRow = { driverId: string; position: number; dnf: boolean; time: number | null; penalty: number; bestLap: number | null; jokerLap: number | null };
export type RxEvent = { id: string; seeding: string[]; scorers?: number; gridSlots: number; results: Record<string, RxRow[]> };
export type RxRace = { id: string; round: 'heat' | 'quarter' | 'semi' | 'lcr' | 'final'; name: string; laps: number; size: number; grid: string[] | null; result: RxRow[] | null };
export type RxStage = { key: string; name: string; round: RxRace['round']; races: RxRace[]; done: boolean };
export type RxClassified = { driverId: string; position: number; reached: 'heats' | 'quarter' | 'semi' | 'lcq' | 'final'; points: number; eventPoints?: number };
export type RxState = {
  stages: RxStage[]; nextRace: RxRace | null; classification: RxClassified[] | null;
  heatRanking: { driverId: string; rank: number; points: number }[];
  eventRanking: { driverId: string; rank: number; points: number }[] | null;
};
export type RxFormat = {
  entry: { min: number; max: number; automatic: number; playerMinimum?: number };
  regional?: { entry?: number; rounds?: number }; world?: { perRegion: number };
  [key: string]: unknown;
};
export type RxRegion = { id: string; name: string; tracks: string[]; teams: string[] };
export type RxTrack = { id: string; name: string; grid: { slots: number } };

type Upstream = {
  REVISION: string;
  runSpec(spec: RxSpec): Promise<RxOutcome>;
  buildSpec(race: RxRace, o: {
    seasonSeed: number; trackId: string; weather: RxWeather; eventName?: string; calls?: Record<string, RxCalls>;
    engineRisk?: Record<string, number>; cars?: Record<string, string>; focusDriverIds?: string[]; returnUrl: string; drivers: RxDriver[];
  }): RxSpec;
  eventState(ev: RxEvent, format: RxFormat, points: unknown): RxState;
  recordResult(ev: RxEvent, race: RxRace, rows: RxRow[]): void;
  rowsFromResults(grid: string[], results: RxCarResult[]): RxRow[];
  FORMAT: RxFormat; POINTS: { championship: { byPosition: number[] } } & Record<string, unknown>;
  REGIONS: RxRegion[]; TEAMS: RxTeam[]; DRIVERS: RxDriver[]; FREE_AGENTS: RxFreeAgent[]; TRACKS: RxTrack[]; CARS: RxCar[];
  trackName(track: RxTrack): string;
  aiCalls(driver: RxDriver, rng: () => number, on?: { weather: RxWeather; dirt: number }): RxCalls;
  defaultCalls(): RxCalls;
  conditionsAt(trackId: string, weather: RxWeather): { weather: RxWeather; dirt: number };
  usualTyres(weather: RxWeather, dirt: number): 'dry' | 'wet';
  seedFrom(seed: number, name: string): number;
  shuffled<T>(list: readonly T[], rng: () => number): T[];
  createRng(seed: number): () => number;
};
export const rx = built as unknown as Upstream;
