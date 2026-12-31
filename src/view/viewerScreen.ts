// The game's own race viewer as a race screen of the alpha world: GP1, R500, stock cars and, with a line in
// src/view/worldRace.ts and src/race/formats.ts, any other class it can show. It runs in a frame of its own,
// because the viewer is a whole page with its own keys and clock.
import type { RaceScreen, RaceScreenExit } from '../universe/screen.ts';
import type { RaceTicket, World, WorldData } from '../universe/types.ts';

/** What the viewer finds on the window that opened it. */
export type ViewerHandover = { ticket: RaceTicket; data: WorldData; world?: World; done(exit: RaceScreenExit): void };
type Host = { viewerHandover?: ViewerHandover };

const screen = (id: string): RaceScreen => ({
  id,
  open(ticket, host, { data, world, skip }) {
    if (skip) return Promise.resolve({ orders: [] });
    return new Promise(resolve => {
      const frame = document.createElement('iframe');
      frame.title = 'Race';
      frame.allow = 'fullscreen';
      Object.assign(frame.style, { width: '100%', height: '100%', border: '0', display: 'block' });
      (window as Host).viewerHandover = {
        ticket, data, world,
        done(exit) {
          frame.remove();
          delete (window as Host).viewerHandover;
          resolve(exit);
        },
      };
      frame.src = new URL('./?world=race', document.baseURI).href;
      host.append(frame);
      frame.focus();
    });
  },
});
export const viewerScreen = screen('viewer');
export const stockScreen = screen('stock');
