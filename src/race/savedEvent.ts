import { load, type SlotName } from '../storage/season.ts';
import { eventFor } from './championship.ts';
import type { Stage } from '../world/season.ts';

export type SessionRef = { slot: SlotName; revision: number; round: number; stage: Stage };

// Neither worker accepts a field, role, car setup or budget from the viewer.
// Resolve the exact same saved commitment for playback and simulation.
export async function savedEvent(ref: SessionRef, watching: boolean) {
  if (ref.slot !== 'trial' && ref.slot !== 'career' && ref.slot !== 'years') throw Error('Invalid save slot');
  const { season, revision } = await load(ref.slot);
  const { stage, round } = ref;
  const w = season.weekends[round];
  if (!Number.isInteger(round) || !w || revision !== ref.revision || (ref.slot !== 'trial' && !season.career))
    throw Error('Session expired. Reload your season.');
  if (watching && stage !== 'a' && stage !== 'b' && stage !== 'feature') throw Error('Not a race');
  const replay = watching && Boolean(w[stage]?.length);
  if (!replay && (season.next !== stage || w !== season.weekends.at(-1))) throw Error('Session unavailable');
  return { season, replay, event: eventFor(season, w, stage) };
}
