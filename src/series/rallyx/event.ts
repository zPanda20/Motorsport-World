// One RallyX event, from the world's RaceSetup to the world's RaceResult.
// RallyX's own format decides the races (heats, quarter-finals, semi-finals, Last Chance, final)
// and RallyX's own race code runs them. The runner and the race screen both go through here,
// so a watched event and a skipped one give the same result for the same setup and calls.
import type { RaceEntry, RaceOrder, RaceResult, RaceSetup, ResultRow, WorldData } from '../../universe/types.ts';
import { rx, type RxCalls, type RxDriver, type RxEvent, type RxOutcome, type RxRace, type RxSpec, type RxState, type RxWeather } from './upstream.ts';

export const RUNNER = 'rallyx';
export const RULES = 1;
export const engineName = () => 'rallyx@' + rx.REVISION.slice(0, 7);

// Series settings a setup may carry in `rules`. Everything has RallyX's own number as its default.
export type RallyxRules = {
  entry?: number;        // cars that start an event (RallyX: 75 of a region's 96)
  automatic?: number;    // of those, the first on championship points get in without the draw (30)
  playerMinimum?: number; // the player's team gets at least this many of its cars in (2)
  standing?: string[];   // entry ids in championship order before the event; empty for a first round
  scored?: number;       // how many of them have points; default: all of them
  background?: 'mine' | 'full' | 'quick'; // which skipped events are raced in full (runner.ts); default 'mine'
  // Gravel, tarmac and jump skill as offsets from pace, by person id (module.ts keeps them for RallyX's own drivers).
  surfaces?: Record<string, { gravel: number; tarmac: number; jumps: number }>;
};

export type EventRun = {
  setup: RaceSetup; trackKey: string; weather: RxWeather; event: RxEvent; format: typeof rx.FORMAT;
  drivers: RxDriver[]; byId: Map<string, RaceEntry>; entered: string[]; risk: Record<string, number>;
  calls: Record<string, Record<string, RxCalls>>;   // by race key ("heat1-r2", "final") and entry id
};

const clamp = (v: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const hash01 = (seed: number, name: string) => rx.seedFrom(seed, name) / 0x100000000;
export const raceKey = (run: EventRun, raceId: string) => raceId.slice(run.event.id.length + 1);

/** The team id RallyX knows this car by: its own, or one made from the world's for a team RallyX never had. */
export const teamKey = (e: RaceEntry) => e.team.externalId ?? 'mw-' + e.orgId;

const known = new Set(rx.TEAMS.map(t => t.id));

// The world keeps five ratings. RallyX's three others follow the driver for good: a fixed offset
// from pace, named by the person's id. A percent of car pace is worth two points of pace rating.
function driverOf(e: RaceEntry, rules: RallyxRules): RxDriver {
  const id = e.driverIds[0], r = e.ratings[0];
  const pace = clamp(r.pace + (e.pace - 1) * 200);
  const own = rules.surfaces?.[id];
  const near = (what: 'gravel' | 'tarmac' | 'jumps') => clamp(Math.round(r.pace + (own ? own[what] : (hash01(0x5eed, id + '/' + what) - 0.5) * 24)));
  return {
    id: e.entryId, team: teamKey(e), seat: (e as { car?: number }).car ?? 1, name: e.drivers[0].name, nationality: '',
    code: e.drivers[0].code, number: e.number,
    ratings: { pace, racecraft: r.racecraft, aggression: r.aggression, consistency: r.consistency, starts: r.starts, gravel: near('gravel'), tarmac: near('tarmac'), jumps: near('jumps') },
    ...(!known.has(teamKey(e)) && { ownTeam: { id: teamKey(e), name: e.team.name, short: e.team.short, colours: e.team.colours as [string, string], car: e.modelId.replace('rallyx/', '') } }),
  };
}

export function trackKeyOf(setup: RaceSetup, data: WorldData): string | null {
  const track = data.tracks.find(t => t.id === setup.trackId);
  if (track?.source?.catalogue === 'rallyx') return track.source.key;
  return rx.TRACKS.some(t => t.id === setup.trackId) ? setup.trackId : null;
}

/** Who starts: the first on points, then a draw, and the player's team is never left with fewer than two cars. */
function enter(setup: RaceSetup, rules: RallyxRules, format: typeof rx.FORMAT): string[] {
  const all = setup.entries.map(e => e.entryId);
  const size = Math.min(all.length, rules.entry ?? format.regional?.entry ?? format.entry.max);
  const known = new Set(all);
  const standing = (rules.standing ?? []).filter(id => known.has(id));
  const entered = new Set(standing.slice(0, rules.automatic ?? format.entry.automatic));
  const drawn = rx.shuffled(all, rx.createRng(rx.seedFrom(setup.seed, 'entry')));
  for (const id of drawn) if (entered.size < size) entered.add(id);
  const mine = setup.entries.filter(e => e.player).map(e => e.entryId);
  const wanted = Math.min(mine.length, rules.playerMinimum ?? format.entry.playerMinimum ?? 2);
  for (const id of mine) {
    if (mine.filter(m => entered.has(m)).length >= wanted) break;
    if (entered.has(id)) continue;
    const out = [...drawn].reverse().find(d => entered.has(d) && !mine.includes(d) && !standing.slice(0, rules.automatic ?? format.entry.automatic).includes(d));
    if (out && entered.size >= size) entered.delete(out);
    entered.add(id);
  }
  const order = standing.length ? [...standing, ...drawn.filter(id => !standing.includes(id))] : drawn;
  return order.filter(id => entered.has(id));
}

export function startEvent(setup: RaceSetup, orders: RaceOrder[], data: WorldData): EventRun {
  const trackKey = trackKeyOf(setup, data);
  if (!trackKey) throw new Error('RallyX has no track for ' + setup.trackId);
  const rules = setup.rules as RallyxRules;
  const format = rx.FORMAT;
  const seeding = enter(setup, rules, format);
  const standing = new Set(rules.standing ?? []);
  const scorers = rules.scored ?? seeding.filter(id => standing.has(id)).length;
  const byId = new Map(setup.entries.map(e => [e.entryId, e]));
  // RallyX's failures are set per team: the mean of its cars' reliability, turned round.
  const risk: Record<string, number> = {};
  for (const team of new Set(setup.entries.map(teamKey))) {
    const cars = setup.entries.filter(e => teamKey(e) === team);
    const mean = cars.reduce((a, e) => a + e.reliability, 0) / cars.length;
    if (Math.abs(mean - 1) > 1e-9) risk[team] = 1 / Math.max(0.25, mean);
  }
  const run: EventRun = {
    setup, trackKey, weather: setup.weather === 'changing' ? 'damp' : setup.weather, format,
    event: { id: setup.id.replace(/[^a-z0-9-]/gi, '-'), seeding, scorers, gridSlots: rx.TRACKS.find(t => t.id === trackKey)!.grid.slots, results: {} },
    drivers: setup.entries.map(e => driverOf(e, rules)), byId, entered: seeding, risk, calls: {},
  };
  for (const o of orders) setCalls(run, o);
  return run;
}

/** The player's calls are orders at tick 0: `{ kind: 'calls', value: { race: 'heat1-r2', calls } }`. */
export function setCalls(run: EventRun, o: RaceOrder): void {
  if (o.kind !== 'calls') return;
  const v = o.value as { race: string; calls: RxCalls };
  (run.calls[v.race] ??= {})[o.entryId] = v.calls;
}
export const callsOrder = (entryId: string, race: string, calls: RxCalls): RaceOrder => ({ tick: 0, entryId, kind: 'calls', value: { race, calls } });

export const stateOf = (run: EventRun): RxState => rx.eventState(run.event, run.format, rx.POINTS);

export function specOf(run: EventRun, race: RxRace, returnUrl = ''): RxSpec {
  const mine = run.setup.entries.filter(e => e.player).map(e => e.entryId);
  return rx.buildSpec(race, {
    seasonSeed: run.setup.seed, trackId: run.trackKey, weather: run.weather, eventName: undefined,
    calls: run.calls[raceKey(run, race.id)], engineRisk: run.risk, focusDriverIds: mine, returnUrl, drivers: run.drivers,
  });
}

export function record(run: EventRun, race: RxRace, outcome: RxOutcome): void {
  rx.recordResult(run.event, race, rx.rowsFromResults(race.grid!, outcome.results));
}

/** Run every race that is left, without a picture. */
export async function finishEvent(run: EventRun, simulate: (spec: RxSpec) => Promise<RxOutcome> = rx.runSpec): Promise<void> {
  for (let race = stateOf(run).nextRace; race; race = stateOf(run).nextRace) record(run, race, await simulate(specOf(run, race)));
}

function checksum(run: EventRun): string {
  let a = 0x1234567, b = 0x89abcdef;
  for (const [id, rows] of Object.entries(run.event.results).sort(([x], [y]) => (x < y ? -1 : 1))) {
    const text = id + JSON.stringify(rows);
    a = rx.seedFrom(a, text); b = rx.seedFrom(b ^ a, text);
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

export function resultOf(run: EventRun, source: RaceResult['source'], orders: RaceOrder[]): RaceResult {
  const state = stateOf(run);
  if (!state.classification) throw new Error('This RallyX event is not over yet');
  const races = Object.entries(run.event.results);
  const laps = new Map<string, number>(), best = new Map<string, number>(), lastDnf = new Map<string, boolean>();
  const lapsOf = new Map(state.stages.flatMap(s => s.races).map(r => [r.id, r.laps]));
  for (const [id, rows] of races) for (const r of rows) {
    if (!r.dnf) laps.set(r.driverId, (laps.get(r.driverId) ?? 0) + (lapsOf.get(id) ?? 0));
    if (r.bestLap !== null) best.set(r.driverId, Math.min(best.get(r.driverId) ?? Infinity, r.bestLap));
    lastDnf.set(r.driverId, r.dnf);
  }
  const final = new Map((run.event.results[run.event.id + '-final'] ?? []).map(r => [r.driverId, r]));
  const row = (entryId: string, position: number, status: ResultRow['status']): ResultRow => {
    const e = run.byId.get(entryId)!;
    const f = final.get(entryId);
    const lap = best.get(entryId);
    return {
      entryId, classId: e.classId, driverIds: e.driverIds, position, classPosition: position, status,
      laps: laps.get(entryId) ?? 0, timeMs: f && f.time !== null ? Math.round(f.time * 1000) : null,
      ...(status === 'dnq' ? {} : { grid: run.entered.indexOf(entryId) + 1 }),
      ...(lap === undefined ? {} : { bestLapMs: Math.round(lap * 1000) }),
      ...(f?.penalty ? { penaltyMs: Math.round(f.penalty * 1000) } : {}),
      ...(f?.dnf ? { reason: 'retired in the final' } : {}),
    };
  };
  // Everyone who started is classified by RallyX's event order and scores by place, also after a
  // retirement in their last race: that is how RallyX's championship counts.
  const rows = state.classification.map(c => row(c.driverId, c.position, 'finished'));
  const stayedHome = run.setup.entries.map(e => e.entryId).filter(id => !run.entered.includes(id));
  stayedHome.forEach(id => rows.push(row(id, rows.length + 1, 'dnq')));
  rows.forEach((r, i) => { r.position = r.classPosition = i + 1; });
  const fastest = [...best.entries()].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))[0];
  const top = state.heatRanking[0]?.driverId;
  return {
    setupId: run.setup.id, eventId: run.setup.eventId, session: run.setup.session, source,
    engine: { runner: RUNNER, rules: RULES, engine: engineName() },
    checksum: checksum(run), rows,
    // RallyX has no qualifying: the best driver over the four heats takes the place of a pole.
    ...(top ? { pole: top } : {}),
    ...(fastest ? { fastestLap: { entryId: fastest[0], driverId: run.byId.get(fastest[0])!.driverIds[0], ms: Math.round(fastest[1] * 1000) } } : {}),
    incidents: [], orders,
  };
}
