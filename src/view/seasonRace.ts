import { classify } from '../race/championship.ts';
import { savedEvent, type SessionRef } from '../race/savedEvent.ts';
import type { RaceSummary } from '../race/protocol.ts';
import { resolve } from '../world/season.ts';
import { commit } from '../storage/season.ts';

export async function openRace(params: URLSearchParams) {
  const match = /^([0-2])-(a|b|feature)$/.exec(params.get('watch') ?? '');
  if (!match || !params.has('rev')) throw Error('Invalid race link');
  const ref: SessionRef = {
    slot: params.has('m5') ? 'years' : params.has('m4') ? 'career' : 'trial', revision: Number(params.get('rev')),
    round: Number(match[1]), stage: match[2] as SessionRef['stage'],
  };
  const { event, replay, season } = await savedEvent(ref, true);
  return {
    event, replay, ref,
    async finish(result: RaceSummary) {
      const next = resolve(season, classify(event, result));
      if (!replay) await commit(next, ref.revision);
      return replay ? 'Replay matched · points unchanged' : 'Saved · return to championship';
    },
  };
}
