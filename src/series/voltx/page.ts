// The page in the frame: turns the world's race into a VoltX event, loads VoltX's broadcast, and turns what it hands
// back into the world's result. VoltX's page reads `window.voltxHost` (its src/race/hosted.ts).
import { ENGINE_VERSION } from 'race-manager-3d-engine';
import type { Hosted } from '../../../content/generated/voltx/src/race/hosted.ts';
import { TRACKS, type TrackId } from '../../../content/generated/voltx/shared/tracks.ts';
import { resultOf, weekendOf } from './event.ts';
import type { Handover } from './screen.ts';

const handover = (parent as { voltxHandover?: Handover }).voltxHandover;
if (!handover || parent === window) {
  document.body.textContent = 'This page shows a VoltX race of a Motorsport World career. Open the race from the career.';
} else {
  const { ticket, data, done } = handover;
  const { setup } = ticket;
  const ref = data.tracks.find(track => track.id === setup.trackId);
  const key = ref?.source?.catalogue === 'voltx' && Object.hasOwn(TRACKS, ref.source.key) ? (ref.source.key as TrackId) : null;
  if (!key) {
    // The world then resolves the race without a picture.
    done({ orders: [] });
  } else {
    const weekend = weekendOf(setup, key);
    // The pit wall runs one team: the player's first car in this race says which.
    const mine = ticket.mode === 'calls' ? setup.entries.findIndex(entry => ticket.orgIds.includes(entry.orgId)) : -1;
    const event = data.series.find(series => series.id === setup.seriesId);
    const host: Hosted = {
      name: 'Motorsport World',
      title: `${event?.name ?? 'VoltX'} ${setup.year}, ${ref!.name}`,
      track: key,
      event: weekend.event,
      series: weekend.series,
      team: mine < 0 ? null : weekend.teams[mine]!,
      qualifying: setup.rules.quick !== true,       // the playlist goes straight to the race
      done: outcome => done(outcome
        ? { result: resultOf(setup, outcome, mine < 0 ? 'watched' : 'played', ENGINE_VERSION), orders: [] }
        : { orders: [] }),
    };
    (window as { voltxHost?: Hosted }).voltxHost = host;
    await import('../../../content/generated/voltx/src/race/main.ts');
  }
}
