import { createRace, type RaceContext, type RulesPlugin } from 'race-manager-3d-engine';
import { c1Rules } from '../rules/c1/rules.ts';
import { strategyRules } from '../rules/c1/management.ts';
import { entryEffects } from 'race-manager-3d-engine/market';
import { config } from '../world/market.ts';
import { projectFor } from '../world/staff.ts';
import { decisions, tyreFor, tyrePlans } from '../world/career.ts';
import { calendar, entrants, grid, stages, type TrackId, type Stage, type Season, type Weekend, type Report } from '../world/season.ts';
import { prepareContext } from './context.ts';
import { startSession, type Field } from './session.ts';
import { tracks } from './tracks.ts';
import type { RaceSummary } from './protocol.ts';

// Trial distances, targeting nine and 36 simulated minutes at dry C1 pace.
const laps = { hockenheim: [5, 22], fuji: [5, 22], spa: [4, 16] };
export type Event = { track: TrackId; stage: Stage; id: string; career: boolean; field: Field };
export function eventFor(s: Season, w: Weekend, stage: Stage): Event {
  const { size, career, tour } = s;
  const project = tour && projectFor(tour.staff);
  const choice = career && decisions(career, s.standings.payments)[calendar.indexOf(w.track)];
  if (career && !choice) throw Error('Missing weekend plan');
  const seats = new Map(entrants(s).map(e => [e.entryId, e]));
  const feature = stage === 'feature';
  const entries = grid(size, w, stage).map(key => {
    const seat = seats.get(key)!;
    const works = seat.organisationId === 'bmw-works-racing';
    const customer = seat.organisationId === 'gipfel';
    const eligible = project && project.team === seat.organisationId && calendar.indexOf(w.track) >= project.round;
    const effects = tour ? {
      marketPace: entryEffects(tour.market, seat.seatId, config).pace,
      development: eligible ? project.pace : 1, wearFactor: eligible ? project.wear : 1,
    } : {};
    if (!choice || (!works && !customer)) return { ...seat, calls: { feature, ...effects } };
    const supported = choice.support === (works ? 'works' : 'gipfel');
    const lead = works && seat.driver.number === 1 && choice.factory === 'back';
    const coached = customer && choice.customer === 'coach';
    const preparation = (supported ? 0.005 : 0) + (lead ? 0.004 : 0) + (coached ? 0.003 : 0);
    const tyre = feature && tour && tyreFor(choice, seat.driver.number);
    if (tyre) return { ...seat, calls: { feature, preparation, split: tyrePlans[tyre], principalPlan: true, ...effects } };
    const split = works && feature ? seat.driver.number - 1 : undefined;
    return { ...seat, calls: { feature, preparation, split, ...effects } };
  });
  if (!entries.length) throw Error('Cannot launch empty race');
  const seed = (tour ? tour.market.seed + 1000 * (tour.market.season - 1) : 27) + calendar.indexOf(w.track) * 100 + stages.indexOf(stage);
  const distance = size === 24 ? (feature ? 5 : 2) : laps[w.track][+feature];
  return { track: w.track, career: !!career, stage, id: w.id, field: { entries, seed, laps: distance, weather: 'dry' } };
}

const contexts = new Map<TrackId, Promise<RaceContext>>();
export async function raceContext(event: Event) {
  const { track, stage } = event;
  if (!contexts.has(track)) contexts.set(track, prepareContext(c1Rules, tracks[track]));
  const ctx = await contexts.get(track)!;
  // Both rulesets share the same vehicle and line inputs.
  const rules: RulesPlugin = {
    ...(stage === 'feature' ? strategyRules : c1Rules),
    version: (event.career ? 'm4.1-' : 'm3.1-') + stage, maxLapSeconds: 260,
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
      ...(event.career && event.stage === 'feature' && c.extra ? { pit: {
        queue: Number(c.extra.queue), service: Number(c.extra.service), stops: Number(c.extra.stops), mode: String(c.extra.mode),
      } } : {}),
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
