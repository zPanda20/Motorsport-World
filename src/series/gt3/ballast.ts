// Success ballast in GT3: the podium carries extra weight into the next round, and it comes off again as others do well.
// No engine and no fetched content in here: the world loads this file.
import { GT3_JEWELS } from '../../universe/data/gt3Teams.ts';
import type { CalendarEvent, Id, World, WorldModule } from '../../universe/types.ts';

/** Every number of the rule. Change them here and nowhere else. */
export const BALLAST = {
  family: 'gt3',
  /** Kilos added after a round for first, second and third. Fourth adds nothing. */
  podium: [15, 10, 5],
  /** Kilos taken off after a round for every other car that took part. */
  relief: 10,
  /** The most one car can carry. */
  max: 40,
  /** What a kilo costs, as a share of pace: 10 kg is about 0.15 s on a two minute lap, 40 kg about 0.6 s. */
  perKg: 0.00014,
  /** Crown jewels: nobody carries weight there, and the result there changes nobody's weight. */
  free: GT3_JEWELS,
};

type State = { year: number; kg: Record<Id, number> };
const ID = 'ballast';
const state = (world: World) => (world.modules[ID] ??= { year: world.date.year, kg: {} }) as State;

// Every GT3 series' id starts with its family.
const applies = (seriesId: Id) => seriesId.startsWith(BALLAST.family + '-');
export const ballastFree = (event: Pick<CalendarEvent, 'trackId' | 'crown'>) => !!event.crown || BALLAST.free.includes(event.trackId);
/** What a car would carry into the next round that has ballast, in kilos. */
export const ballastOf = (world: World, entryId: Id): number => (world.modules[ID] as State | undefined)?.kg[entryId] ?? 0;

/** A car's weight after a round in which it finished in this place. A car that retired counts as outside the podium. */
export const nextBallast = (kg: number, place: number): number =>
  Math.max(0, Math.min(BALLAST.max, kg + (BALLAST.podium[place - 1] ?? -BALLAST.relief)));

const clear = (world: World, seriesId?: Id) => {
  world.effects = world.effects.filter(e => !(e.source.kind === 'rule' && e.source.id.startsWith(ID + '/') && (!seriesId || e.source.id === ID + '/' + seriesId)));
};

export const ballastModule: WorldModule = {
  id: ID,
  init(world) { state(world); },
  seasonStart(world) { clear(world); world.modules[ID] = { year: world.date.year, kg: {} } satisfies State; },
  beforeEvent(world, event) {
    if (!applies(event.seriesId)) return;
    clear(world, event.seriesId);
    if (ballastFree(event)) return;
    const when = { year: event.year, week: event.week }, { kg } = state(world);
    for (const id of world.series[event.seriesId]?.entryIds ?? []) if (kg[id]) world.effects.push({
      target: { kind: 'entry', id }, stat: 'pace', mul: 1 - kg[id] * BALLAST.perKg, source: { kind: 'rule', id: ID + '/' + event.seriesId }, from: when, until: when,
      note: 'Success ballast, ' + kg[id] + ' kg',
    });
  },
  // `ballast` is there for every GT3 race: kilos per car, or no car at all at a crown jewel.
  setup(world, setup) {
    if (!applies(setup.seriesId)) return;
    const free = BALLAST.free.includes(setup.trackId) || !!world.calendar.find(e => e.id === setup.eventId)?.crown;
    setup.rules.ballast = free ? {} : Object.fromEntries(setup.entries.filter(e => ballastOf(world, e.entryId)).map(e => [e.entryId, ballastOf(world, e.entryId)]));
    if (free) setup.rules.ballastFree = true;
  },
  afterEvent(world, event, result) {
    if (!applies(event.seriesId)) return;
    clear(world, event.seriesId);
    if (ballastFree(event)) return;
    const { kg } = state(world);
    for (const row of result.rows) {
      if (row.status === 'dns' || row.status === 'dnq') continue;
      const next = nextBallast(kg[row.entryId] ?? 0, row.status === 'finished' ? row.classPosition : 0);
      if (next) kg[row.entryId] = next; else delete kg[row.entryId];
    }
  },
};
