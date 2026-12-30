// VoltX's own race screen and pit wall, opened by the world. It runs in a frame of its own, so that VoltX's page
// keeps its styles, its keys and its clock to itself. The frame's page is page.ts.
import type { RaceScreen, RaceScreenExit } from '../../universe/screen.ts';
import type { RaceTicket, WorldData } from '../../universe/types.ts';

/** What page.ts finds on the window that opened it. */
export type Handover = { ticket: RaceTicket; data: WorldData; done(exit: RaceScreenExit): void };

export const voltxScreen: RaceScreen = {
  id: 'voltx',
  open(ticket, host, { data, skip }) {
    // Nothing to show: the world runs the weekend without a picture.
    if (skip) return Promise.resolve({ orders: [] });
    return new Promise(resolve => {
      const frame = document.createElement('iframe');
      frame.title = 'VoltX race';
      frame.allow = 'fullscreen';
      Object.assign(frame.style, { width: '100%', height: '100%', border: '0', display: 'block' });
      const handover: Handover = {
        ticket, data,
        done(exit) {
          frame.remove();
          delete (window as { voltxHandover?: Handover }).voltxHandover;
          resolve(exit);
        },
      };
      (window as { voltxHandover?: Handover }).voltxHandover = handover;
      frame.src = new URL('voltx-race.html', document.baseURI).href;
      host.append(frame);
      frame.focus();
    });
  },
};
