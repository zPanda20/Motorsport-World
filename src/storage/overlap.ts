import { eventsFor, inspect, roundCost, series, settle, type Assignment, type OverlapSave, type Pair, type Series } from '../world/overlap.ts';
import { readSlot, writeSlot } from './season.ts';

export type RoundSlot = { season: OverlapSave; pending?: Assignment };
export type RoundRef = { series: Series; round: number; revision: number };
const blank = (): RoundSlot => ({ season: { version: 1, log: [] } });

export async function readTrial() {
  const { revision, save } = await readSlot('overlap') ?? { revision: 0, save: blank() };
  const totals = inspect(save.season);
  if (save.pending !== undefined) eventsFor(save.season.log.length, save.pending);
  return { revision, ...save, ...totals };
}

export function resetTrial(revision: number) {
  return writeSlot('overlap', blank(), revision);
}

export async function lock(revision: number, pending: Assignment) {
  const trial = await readTrial();
  if (revision !== trial.revision || trial.pending !== undefined) throw Error('Assignment changed. Reload this page.');
  eventsFor(trial.season.log.length, pending);
  if (trial.balance < roundCost(pending)) throw Error('Insufficient Mazda funds');
  return writeSlot('overlap', { season: trial.season, pending }, revision);
}

export function parseRef(params: URLSearchParams): RoundRef {
  const round = params.get('round'), revision = params.get('rev');
  if (round === null || !/^[01]$/.test(round) || !revision || !/^[1-9]\d*$/.test(revision))
    throw Error('Invalid race link');
  return { series: params.get('view') as Series, round: Number(round), revision: Number(revision) };
}

export async function openRound(ref: RoundRef) {
  const { season, pending, revision } = await readTrial();
  const { round, series: side } = ref;
  if (ref.revision !== revision || !series.includes(side)) throw Error('Race link expired. Reopen from the trial.');
  const prior = season.log[round];
  const assignment = prior?.assignment ?? pending;
  if (assignment === undefined || round > season.log.length) throw Error('Confirm the assignment first');
  const events = eventsFor(round, assignment);
  const other = side === 'cup' ? 'trophy' : 'cup';
  return {
    ref, events, event: events[side], remote: events[other], replay: !!prior,
    async finish(reports: Pair) {
      if (prior) {
        if (series.some(key => JSON.stringify(prior.reports[key]) !== JSON.stringify(reports[key])))
          throw Error('Paired replay mismatch');
        return 'Both replays verified · no changes';
      }
      const next = settle(season, assignment, reports);
      ref.revision = await writeSlot('overlap', { season: next }, revision);
      return 'Both results saved · round ' + (round + 1);
    },
  };
}
