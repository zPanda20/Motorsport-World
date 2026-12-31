// How a series brings its own race screen. Type only: the world never imports a screen.
// Register screens in src/view/raceScreens.ts and name one in SeriesDef.screen.
import type { Id, RaceOrder, RaceResult, RaceTicket, World, WorldData } from './types.ts';

export type RaceScreenExit = {
  // `result` with source 'watched' or 'played'. Absent: the player left early and the
  // world resolves the race in the background with the orders given so far.
  result?: RaceResult; orders: RaceOrder[];
};
export type RaceScreen = {
  id: Id;
  // Draw the race in `host` and resolve when it is over or the player leaves.
  // `from` is the tick to start showing at (0 = the start); room for replays, unused in the alpha.
  // `world` is the world the ticket came from, to look at only: the drivers' faces.
  open(ticket: RaceTicket, host: HTMLElement, opts: { data: WorldData; world?: World; from?: number; skip?: boolean }): Promise<RaceScreenExit>;
};
