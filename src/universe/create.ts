import type { Id, World, WorldData } from './types.ts';
export type NewCareer = {
  seed: number; start?: number;                 // first season, default 2000
  name: string; mode: 'owner' | 'spectator';
  // Owner: take over a team that exists, or found one (the owner lane fills in what founding needs).
  buy?: Id; found?: { name: string; short: string; colours: [string, string]; region: 'europe' | 'americas' | 'asia-pacific'; seriesId: Id };
  difficulty?: 'easy' | 'medium' | 'hard';
};
export function createWorld(_o: NewCareer, _d: WorldData): World { throw Error('The world foundation is still being built: this arrives on alpha shortly'); }
