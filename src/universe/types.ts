// Shared contracts of the alpha world. docs/CONTRACTS.md explains them.
// Everything here is plain JSON data: no classes, no Dates, no DOM, no engine imports.
// The foundation lane owns this file. Other lanes ask for a change instead of editing it.

export type Id = string;
export const SAVE_VERSION = 1;

// ───────────────────────── static data (src/universe/data/) ─────────────────────────

export type RegionId = 'europe' | 'americas' | 'asia-pacific';
// A discipline is what a driver gains experience in. `related` in the data says how much
// experience carries over (0 to 1). New disciplines are data, so this is a string.
export type Discipline = string;
export type DisciplineDef = { id: Discipline; name: string; related: Record<Discipline, number> };

export type EraDef = { id: Id; name: string; from: number };

export type TrackRef = {
  id: Id; name: string; region: RegionId; kind: 'road' | 'street' | 'oval' | 'rallycross';
  // Where the playable track lives, if it does. Without it the race can only be a quick result.
  source?: { catalogue: 'c1' | 'stock' | 'voltx' | 'rallyx' | 'parc-ferme'; key: string };
  lapKm: number;
};

export type MakeDef = { id: Id; name: string; country: string; colour: string };
export type CarModelDef = {
  id: Id; name: string; makeId: Id; classId: Id;
  // Garage or game asset key. Absent = no model yet, drawn in plain paint on a class stand-in.
  asset?: { source: 'livery-garage' | 'parc-ferme' | 'voltx' | 'rallyx'; key: string };
  from?: number; evoOf?: Id;
};

export type ClassDef = {
  id: Id; name: string; discipline: Discipline;
  // A solo lap at the reference track, used by the quick model to rank classes in one race.
  basePace: number;
  driversPerCar: number; spec: boolean;
};

export type PointsTable = { id: Id; race: number[]; pole?: number; fastestLap?: number; fastestLapTop?: number; finishersOnly: boolean };

// One set of rules a series runs under. A series changes cycle inside `window`,
// in a year drawn per save, and announces it `notice` seasons ahead.
export type RulesCycleDef = {
  id: Id; eraId: Id; name: string;
  window: { from: number; to: number };
  notice: number;
  // cars: the full grid. factoryLocked: factory teams of this class are never relegated (LMP1).
  classes: { classId: Id; cars: number; carsPerTeam: number; factoryCarsPerTeam?: number; factoryLocked?: boolean }[];
  rounds: number; pointsId: Id;
  // Race length in the full engine and the watch time it aims at. Crown jewels override per round.
  race: { laps?: number; minutes?: number };
};

export type SeriesKind = 'world' | 'regional' | 'single' | 'junior';
export type SeriesDef = {
  id: Id; name: string; short: string; family: Id; kind: SeriesKind; region?: RegionId;
  discipline: Discipline;
  // First season is drawn per save inside this window. Fixed when from === to.
  opens: { from: number; to: number }; closes?: number;
  cycles: RulesCycleDef[];
  factoryTeams: boolean;        // false: every team is independent with a support level
  ownable: boolean;             // false: results only, the player cannot own a team (juniors)
  resultsOnly: boolean;         // true: never opened in a race screen
  numberOwner: 'team' | 'driver';
  // Tiers. A world series names its feeders; movement is per class.
  feeders?: Id[]; relegated?: number; promotionOff?: Id[] /* class ids */;
  feedsDriversTo?: Id[];        // junior ladders
  // A championship of drivers, not teams: after `from` have finished, the best `drivers` of each
  // race it from zero points in their own cars (RallyX's World Championship).
  qualifies?: { from: Id[]; drivers: number };
  // Luke's four upgrade modes: nothing, some parts, between seasons only, projects during a season.
  development: 'spec' | 'part-spec' | 'winter' | 'season';
  // Thousands per season. carCost is what running one car costs; prizeFund is shared out by results.
  money: { carCost: number; prizeFund: number };
  // Which screen plays its races and which rules run them in the background.
  screen: Id; runner: Id;
  // How its grids are set (src/universe/qualifying.ts). Left out: by the kind of series and the year.
  qualifying?: 'session' | 'one-shot' | 'knockout' | 'groups-shootout' | 'groups-duels';
  // Fixed rounds. The rest of the calendar is drawn from `pool` each season.
  // `week` pins the weekend (Monaco is two weeks before the Indy 500, so a driver can try both). `cars` widens the grid (Le Mans, Indy).
  jewels?: { round: number; trackId: Id; name: string; week?: number; crown?: CrownJewel; race?: { laps?: number; minutes?: number }; cars?: number }[];
  pool: Id[];
  doubleHeaders?: boolean;      // rounds come in pairs on one weekend and track (VoltX)
  weeks: { first: number; last: number };
};
export type CrownJewel = 'le-mans' | 'indy-500' | 'monaco';

export type WorldData = {
  eras: EraDef[]; disciplines: DisciplineDef[]; tracks: TrackRef[]; makes: MakeDef[];
  models: CarModelDef[]; classes: ClassDef[]; points: PointsTable[]; series: SeriesDef[];
};

// ───────────────────────── the world (what a save holds) ─────────────────────────

export type WorldDate = { year: number; week: number };   // week 1 to 52; a race weekend is one week

export type Ratings = { pace: number; starts: number; racecraft: number; consistency: number; aggression: number };
export type StaffRole = 'driver' | 'principal' | 'engineer' | 'technical' | 'scout';
export type Person = {
  id: Id; name: string; code: string; born: number; country: string; gender: 'f' | 'm';
  roles: StaffRole[];
  talent: number;                               // 0 to 100, never changes
  peak: number;                                 // age at which they are best
  ratings: Ratings;                             // what talent, age and injuries make of them this season
  experience: Record<Discipline, number>;       // 0 to 100 per discipline
  skill?: number;                               // staff: 0 to 100
  number?: string;                              // race number, where the driver carries it
  injury?: { since: WorldDate; until: WorldDate; lasting: number };
  retired?: number; debut?: number;
  traits?: string[];
  externalIds?: Record<string, string>;         // e.g. { voltx: 'drv-wes' }
};

export type Org = {
  id: Id; name: string; short: string; region: RegionId; country: string;
  colours: [string, string];
  kind: 'team' | 'factory';                     // factory: run by a make
  makeId?: Id;
  owner: 'player' | 'ai';
  money: number;                                // thousands
  reputation: number;                           // 0 to 100
  founded: number; folded?: number;
  logo?: string;
  externalIds?: Record<string, string>;         // e.g. { voltx: 'aurelle', rallyx: 'phantom-circuit-racing' }
};

export type ContractKind = 'driver' | 'staff';
export type Contract = {
  id: Id; kind: ContractKind; personId: Id; orgId: Id; role: StaffRole;
  seriesId?: Id; entryId?: Id; seat?: number;   // main drive; a guest drive names its events
  guest?: Id[];                                 // event ids
  from: number; until: number;                  // seasons, inclusive
  salary: number; buyout: number;
  ended?: WorldDate; endedBy?: 'expired' | 'bought-out' | 'released' | 'retired' | 'folded';
};

// Everything outside a team that deals with it is one kind of thing.
export type PartnerKind = 'make' | 'engine' | 'chassis' | 'tyre' | 'oil' | 'sponsor' | 'rule-maker';
export type Partner = {
  id: Id; kind: PartnerKind; name: string; size: number;          // 1 to 5
  ratings?: Record<string, number>;                               // e.g. power, reliability
  makeId?: Id; active: boolean;
};
export type Deal = {
  id: Id; partnerId: Id; holder: Target;
  role: 'factory' | 'support' | 'supply' | 'title' | 'sponsor' | 'spec';
  level?: number;                               // support level 0 to 3
  from: number; until: number;
  pay: number;                                  // per season to the holder; negative = the holder pays
  goals?: { kind: 'finish' | 'wins' | 'title'; seriesId: Id; value: number; bonus: number }[];
  effects: Effect[];
};

// The one list every influence on cars, money and people passes through.
export type Target = { kind: 'entry' | 'org' | 'person' | 'series' | 'class' | 'make'; id: Id };
export type Stat = 'pace' | 'reliability' | 'wear' | 'fuel' | 'power' | 'income' | 'cost' | 'carCost'
  | 'morale' | 'development' | 'injuryRisk';
export type Effect = {
  target: Target; stat: Stat; mul?: number; add?: number;
  source: { kind: 'deal' | 'staff' | 'support' | 'upgrade' | 'rule' | 'event' | 'person'; id: Id };
  from?: WorldDate; until?: WorldDate; note?: string;
};

// A car a team runs in a series for a season. Its id never changes while the team keeps the car.
export type Entry = {
  id: Id; orgId: Id; seriesId: Id; classId: Id; car: number;      // car 1, 2, 3 of the team
  number: string;
  makeId: Id; modelId: Id; engineMakeId?: Id;
  status: 'factory' | 'independent';
  support: number;                                                // 0 to 3 from its make
  liveryId?: Id; oneOff?: Id;
  since: number; rule?: 'women' | 'juniors' | { country: string };
  development: number;                                            // pace gained inside the cycle, as a factor
};

export type SeriesState = {
  id: Id; opens: number;                                          // drawn first season
  cycleId: Id | null;                                             // null before it opens
  next?: { cycleId: Id; year: number; announced: number; rumoured: number };
  health: number;                                                 // 0 to 100
  entryIds: Id[];
};

export type EventStatus = 'ahead' | 'open' | 'done' | 'cancelled';
export type CalendarEvent = {
  id: Id; year: number; seriesId: Id; round: number; week: number; trackId: Id; name: string;
  crown?: CrownJewel; race?: { laps?: number; minutes?: number };
  status: EventStatus; resultId?: Id;
};

// ───────────────────────── races ─────────────────────────

// What goes into a race. With `orders` and `engine` it is all that is needed to run it again exactly.
export type RaceEntry = {
  entryId: Id; orgId: Id; classId: Id; car: number; number: string; makeId: Id; modelId: Id; liveryId?: Id;
  driverIds: Id[];                              // in stint order; the first one starts
  ratings: Ratings[];                           // as raced: experience, age and injuries applied
  pace: number;                                 // car factor from effects, 1 = the class's base car
  reliability: number;                          // 1 = normal
  team: { name: string; short: string; colours: [string, string]; externalId?: string };
  drivers: { name: string; code: string }[];
  player?: boolean;
};
export type RaceSetup = {
  id: Id;                                       // `${eventId}/${session}`
  eventId: Id; session: 'qualifying' | 'race' | string;
  seriesId: Id; cycleId: Id; trackId: Id; year: number;
  seed: number; laps?: number; minutes?: number;
  weather: 'dry' | 'damp' | 'wet' | 'changing'; night?: boolean;
  grid?: Id[];                                  // entry ids in start order, when qualifying set it
  entries: RaceEntry[];
  // Series switches (overtime, attack mode, joker ...). The core always sets `standing`: entry ids in
  // championship order before this event. Modules add their own keys in the `setup` hook.
  rules: Record<string, unknown>;
};
// A call the player made, at the engine tick it took effect. The payload belongs to the runner.
export type RaceOrder = { tick: number; entryId: Id; kind: string; value?: unknown };

export type RowStatus = 'finished' | 'retired' | 'dsq' | 'dns' | 'dnq';
export type ResultRow = {
  entryId: Id; classId: Id; driverIds: Id[];
  position: number; classPosition: number;      // 1-based, everyone is classified in order
  status: RowStatus; laps: number; timeMs: number | null;
  grid?: number; bestLapMs?: number; penaltyMs?: number; stops?: number;
  reason?: 'crash' | 'mechanical' | 'damage' | 'fuel' | string;
  led?: number;                                 // laps led
};
export type Incident = {
  kind: 'crash' | 'big-crash' | 'injury' | 'safety-car' | 'red-flag' | 'failure';
  lap?: number; tick?: number; entryIds: Id[]; personId?: Id; weeksOut?: number;
};
export type RaceResult = {
  setupId: Id; eventId: Id; session: string;
  source: 'quick' | 'engine' | 'watched' | 'played';
  // What ran it, so the same race can be run again: runner id, its rules version, engine version.
  engine: { runner: Id; rules: number; engine: string };
  checksum?: string; ticks?: number;
  rows: ResultRow[];
  pole?: Id; fastestLap?: { entryId: Id; driverId: Id; ms: number };
  incidents: Incident[];
  orders: RaceOrder[];                          // the player's calls; empty when staff decided
};

// A background runner turns a setup into a result with no picture. `quick` is the built-in model.
// Runners must be deterministic: the same setup and orders give the same result.
export type Runner = {
  id: Id; rules: number; engine: string;
  canRun(setup: RaceSetup, data: WorldData): boolean;
  run(setup: RaceSetup, orders: RaceOrder[], data: WorldData): RaceResult | Promise<RaceResult>;
  /** A good lap of this class's car here, alone on a dry road (ms): what qualifying times are built on. */
  lapMs?(setup: RaceSetup, classId: Id): number | undefined;
};

// ───────────────────────── history and news ─────────────────────────

export type StandingRow = { id: Id; points: number; wins: number; podiums: number; poles: number; starts: number; best: number; places: number[] };
export type Standings = {
  seriesId: Id; classId: Id; year: number; round: number;
  drivers: StandingRow[]; teams: StandingRow[]; makes: StandingRow[];
};
export type SeasonRecord = {
  year: number; seriesId: Id; classId: Id; cycleId: Id;
  drivers: StandingRow[]; teams: StandingRow[]; makes: StandingRow[];
  champion: { driverId?: Id; orgId?: Id; makeId?: Id };
  // Who drove what, so a person's page can list every season.
  seats: { entryId: Id; orgId: Id; makeId: Id; modelId: Id; number: string; driverIds: Id[] }[];
  moves?: Movement[];
};
export type Movement = { orgId: Id; classId: Id; from: Id; to: Id; kind: 'promoted' | 'relegated' | 'refused' | 'entered' | 'left' | 'folded' };
export type Transfer = { date: WorldDate; personId: Id; role: StaffRole; fromOrgId?: Id; toOrgId?: Id; seriesId?: Id; kind: 'signed' | 'renewed' | 'released' | 'bought-out' | 'retired' | 'debut' | 'guest'; fee?: number };
export type RaceRecord = { setup: RaceSetup; result: RaceResult };
export type CrownWin = { year: number; crown: CrownJewel; eventId: Id; entryId: Id; orgId: Id; makeId: Id; driverIds: Id[]; classId: Id };

// News is data. src/universe/news.ts turns an item into text and links.
export type NewsItem = {
  id: Id; date: WorldDate; type: string; weight: 1 | 2 | 3;       // 3 = headline
  refs: { personId?: Id; orgId?: Id; seriesId?: Id; eventId?: Id; makeId?: Id; partnerId?: Id; otherOrgId?: Id; otherPersonId?: Id };
  values?: Record<string, string | number>;
};

// ───────────────────────── the player ─────────────────────────

export type StopKind = 'my-race' | 'crown-jewel' | 'contract-expiring' | 'offer' | 'injury' | 'rule-change'
  | 'season-end' | 'money-low' | 'promotion';
export type Player = {
  personId: Id; name: string; mode: 'owner' | 'spectator';
  orgIds: Id[];                                 // at most one team per series between them
  stops: Record<StopKind, boolean>;
  follows: Id[];                                // series the player wants news and races from
  // Races picked one by one: true to watch it, false to leave it. The others go by the series and the crown jewels (`toWatch`).
  picks?: Record<Id, boolean>;
  god?: { used: boolean; level: 0 | 1 | 2 };
};

// A decision the player (or an AI team, through the same door) makes. Modules register
// handlers by `type`; `check` answers before anything is sent, so screens never copy rules.
export type Decision = { type: string; orgId?: Id; [key: string]: unknown };
export type Verdict = { ok: true; cost?: number; note?: string } | { ok: false; reason: string };
export type Inbox = { id: Id; date: WorldDate; type: string; refs: NewsItem['refs']; values?: Record<string, string | number>; expires?: WorldDate; answered?: boolean };

export type World = {
  version: number; seed: number; revision: number;                // revision grows with every change
  date: WorldDate; start: number;
  player: Player;
  people: Record<Id, Person>; orgs: Record<Id, Org>;
  contracts: Record<Id, Contract>; partners: Record<Id, Partner>; deals: Record<Id, Deal>;
  entries: Record<Id, Entry>; series: Record<Id, SeriesState>;
  effects: Effect[];                                              // standing effects not owned by a deal
  calendar: CalendarEvent[];                                      // the current season
  standings: Standings[];                                         // the current season
  races: Record<Id, RaceRecord>;                                  // by setup id, current season in full
  // history.races: crown jewels and the player's races in full, for good. history.results: every other
  // race of past seasons, short rows only (no grid, best lap or stops), packed by rows.ts: read them with
  // raceRows in view.ts. A past race is in one of the two.
  history: { seasons: SeasonRecord[]; transfers: Transfer[]; crowns: CrownWin[]; races: Record<Id, RaceRecord>; results: Record<Id, string | ResultRow[]> };
  news: NewsItem[]; inbox: Inbox[];
  phase: 'season' | 'winter';
  // Room for the other lanes. A module keeps its own state under its id and nowhere else.
  modules: Record<Id, unknown>;
  counters: Record<string, number>;                               // id counters, so ids are stable
};

export type Save = { format: 'motorsport-world'; version: number; name: string; saved: string; world: World };

// ───────────────────────── time ─────────────────────────

export type StopReason = { kind: StopKind | 'date' | 'event' | 'decision'; date: WorldDate; eventId?: Id; inboxId?: Id; text?: string };
export type AdvanceTo = { until: 'next-event' | 'stop' | 'season-end' } | { until: 'date'; date: WorldDate };

// How a weekend the player may watch is opened and closed. `ticket.revision` must equal the
// world's revision when the result comes back, so a stale tab cannot apply it twice.
export type RaceTicket = { setup: RaceSetup; revision: number; screen: Id; mode: 'watch' | 'calls'; orgIds: Id[] };

export type SeasonSummary = {
  year: number;
  champions: { seriesId: Id; classId: Id; driverId?: Id; orgId?: Id; makeId?: Id }[];
  movements: Movement[]; retirements: Id[]; rookies: Id[]; transfers: Transfer[];
  rules: { seriesId: Id; cycleId: Id; year: number; kind: 'rumour' | 'announced' | 'starts' | 'opens' }[];
  crowns: CrownWin[];
};

// ───────────────────────── modules ─────────────────────────

// How the other lanes add behaviour without editing the core. Hooks may change `world` in place:
// the core hands them a private copy. They take randomness only from `ctx.rng`.
export type Rng = { next(): number; int(n: number): number; pick<T>(list: readonly T[]): T; range(a: number, b: number): number; normal(mean?: number, sd?: number): number };
export type Ctx = {
  data: WorldData;
  rng(...keys: (string | number)[]): Rng;                         // a stream named by its keys and the world seed
  news(item: Omit<NewsItem, 'id' | 'date'>): void;
  ask(item: Omit<Inbox, 'id' | 'date'>): void;
  id(prefix: string): Id;
};
export type WorldModule = {
  id: Id;
  init?(world: World, ctx: Ctx): void;                            // a new career, and old saves that lack this module
  seasonStart?(world: World, ctx: Ctx): void;                     // after entries and the calendar are set
  // A series opens for its first season. Return true if this module built its field (teams, entries,
  // drivers); otherwise the core fills it with generated teams.
  seriesOpens?(world: World, seriesId: Id, ctx: Ctx): boolean | void;
  beforeEvent?(world: World, event: CalendarEvent, ctx: Ctx): void;
  setup?(world: World, setup: RaceSetup, ctx: Ctx): void;         // add to setup.rules, change nothing else
  afterEvent?(world: World, event: CalendarEvent, result: RaceResult, ctx: Ctx): void;
  week?(world: World, ctx: Ctx): void;                            // every week, season and winter
  seasonEnd?(world: World, summary: SeasonSummary, ctx: Ctx): void; // after standings are final
  winter?(world: World, summary: SeasonSummary, ctx: Ctx): void;  // markets, entries, promotion; in module order
  check?: Record<string, (world: World, d: Decision, ctx: Ctx) => Verdict>;
  apply?: Record<string, (world: World, d: Decision, ctx: Ctx) => void>;
  stops?(world: World, ctx: Ctx): StopReason | null;
};
