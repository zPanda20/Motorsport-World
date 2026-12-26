import { createRace, type RaceContext, type RulesPlugin } from 'race-manager-3d-engine';
import { c1Rules } from '../rules/c1/rules.ts';
import { strategyRules } from '../rules/c1/management.ts';
import { roster } from '../world/roster.ts';
import { calendar, grid, stages, type TrackId, type Stage, type Season, type Weekend, type Report } from '../world/season.ts';
import { prepareContext } from './context.ts';
import { startSession, type Field } from './session.ts';
import { tracks } from './tracks.ts';
import type { RaceSummary } from './protocol.ts';

// Trial distances, targeting nine and 36 simulated minutes at dry C1 pace.
const laps = { hockenheim: [5, 22], fuji: [5, 22], spa: [4, 16] };
export type Event = { track: TrackId; stage: Stage; id: string; field: Field };
export function eventFor(size: Season['size'], w: Weekend, stage: Stage): Event {
  const seats = new Map(roster(size).map(e => [e.entryId, e]));
  const feature = stage === 'feature';
  const entries = grid(size, w, stage).map(key => {
    const seat = seats.get(key)!;
    return { ...seat, calls: { feature } };
  });
  if (!entries.length) throw Error('Cannot launch empty race');
  const seed = 27 + calendar.indexOf(w.track) * 100 + stages.indexOf(stage);
  const distance = size === 24 ? (feature ? 5 : 2) : laps[w.track][+feature];
  return { track: w.track, stage, id: w.id, field: { entries, seed, laps: distance, weather: 'dry' } };
}

const contexts = new Map<TrackId, Promise<RaceContext>>();
export async function raceContext(event: Event) {
  const { track, stage } = event;
  if (!contexts.has(track)) contexts.set(track, prepareContext(c1Rules, tracks[track]));
  const ctx = await contexts.get(track)!;
  // Both rulesets share the same vehicle and line inputs.
  const rules: RulesPlugin = {
    ...(stage === 'feature' ? strategyRules : c1Rules),
    version: 'm3.1-' + stage, maxLapSeconds: 260,
    failures(race) {
      // One repeatable mechanical retirement in heat A tests the exclusion path.
      if (stage === 'a' && race.tick === 60 * 75) {
        const car = race.cars[race.setup.seed % race.cars.length];
        if (race.racing(car)) race.fail(car, 'retired');
      }
    },
  };
  return { ...ctx, rules };
}

export function classify(event: Event, result: RaceSummary): Report {
  return { id: event.id, stage: event.stage, checksum: result.checksum,
    rows: result.classification.map(c => ({
      entryId: c.entryId, status: c.status === 'finished' ? 'finished' : 'retired',
      timeMs: c.finishTime === null ? null : Math.round(1000 * c.finishTime),
      penaltyMs: Math.round(c.penalty * 1000),
      ...(c.lapsDown ? { lapsDown: c.lapsDown } : {}),
    })) };
}

export async function simulate(event: Event, progress: (fraction: number) => void = () => {}): Promise<Report> {
  const ctx = await raceContext(event);
  const { field, id, stage } = event;
  if (stage === 'practice' || stage === 'qualifying') {
    // Each entry gets the same clear road, one warm-up lap and a flying lap.
    const rows = field.entries.map((entry, index) => {
      const race = createRace(ctx, { ...field, entries: [entry], laps: 2, seed: field.seed * 1000 + index }, { frames: 'none' });
      try {
        while (!race.finished) race.advance([]);
        const time = race.cars[0].lapTimes[1];
        progress((index + 1) / field.entries.length);
        if (time === undefined) return { entryId: entry.entryId, status: 'dns' as const, timeMs: null };
        return { entryId: entry.entryId, status: 'finished' as const, timeMs: Math.round(time * 1000) };
      } finally { race.dispose(); }
    });
    return { id, stage, rows };
  }
  const session = startSession(ctx, false, undefined, field);
  try {
    for (let tick = 1200; ; tick += 1200) {
      const packet = session.advance(tick);
      if (packet.result) return classify(event, packet.result);
      progress(Math.min(0.99, tick / (field.laps * (event.track === 'spa' ? 165 : 110) * 60)));
    }
  } finally { session.dispose(); }
}
