import { classify, eventFor } from '../race/championship.ts';
import type { RaceSummary } from '../race/protocol.ts';
import { resolve } from '../world/season.ts';
import { load, commit } from '../storage/season.ts';

export async function openRace(params: URLSearchParams) {
  const { season, revision } = await load();
  const [index, stage] = (params.get('watch') ?? '').split('-');
  const w = season.weekends[Number(index)];
  if (!w || (stage !== 'a' && stage !== 'b' && stage !== 'feature') ||
      String(revision) !== params.get('rev')) throw Error('This race link has expired.');
  const replay = Boolean(w[stage]);
  if (!replay && (season.next !== stage || w !== season.weekends.at(-1))) throw Error('Session unavailable.');
  const event = eventFor(season.size, w, stage);
  return {
    event, replay,
    async finish(result: RaceSummary) {
      const next = resolve(season, classify(event, result));
      if (!replay) await commit(next, revision);
      return replay ? 'Replay matched · points unchanged' : 'Saved · return to championship';
    },
  };
}
