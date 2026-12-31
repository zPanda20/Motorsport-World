// The owner lane's contract: every decision an owner can make, and what screens can read.
// Decisions go through `check` and `decide` in src/universe/api.ts. They work for any team,
// so AI teams can use them too. Views are in ./views.ts and never change the world.
import type { CrownJewel, Deal, Id, RegionId, StaffRole, WorldDate } from '../types.ts';

export const OWNER = 'owner';                    // module id, and the prefix of every decision type

// ───────────────────────── decisions ─────────────────────────
// Money is in thousands, like Org.money. `orgId` is the team that acts and pays, except in buy-team.

/** Take over the team `orgId`. The first team of a new career is free; later ones are paid by `payerId`. */
export type BuyTeam = { type: 'owner/buy-team'; orgId: Id; payerId?: Id };
/** Found a team. It has no cars until it enters a series. A later one is funded by `payerId`. */
export type FoundTeam = { type: 'owner/found-team'; name: string; short: string; colours: [string, string]; region: RegionId; country?: string; payerId?: Id };
/** Enter a series with `cars` cars of one model. Only in the winter or before round 1. Left out: the first class, two cars (or the most allowed), the cheapest model. */
export type EnterSeries = { type: 'owner/enter-series'; orgId: Id; seriesId: Id; classId?: Id; cars?: number; modelId?: Id };
/** Add or hand back cars in a series the team is already in. `cars` is the new total. */
export type SetCars = { type: 'owner/set-cars'; orgId: Id; seriesId: Id; classId: Id; cars: number };
/** Leave a series at the end of the season. Contracts tied to it are paid off. */
export type LeaveSeries = { type: 'owner/leave-series'; orgId: Id; seriesId: Id };

/** Offer a driver a seat. A free driver starts now; one under contract costs the buyout and starts next season. The driver can say no. */
export type OfferDriver = { type: 'owner/offer-driver'; orgId: Id; personId: Id; entryId: Id; seat?: number; salary: number; years: number; buyout?: number };
/** Offer a job: principal, technical boss or scout for the team, engineer for one car (`entryId`). */
export type OfferStaff = { type: 'owner/offer-staff'; orgId: Id; personId: Id; role: Exclude<StaffRole, 'driver'>; entryId?: Id; salary: number; years: number };
/** Extend a contract of your own by `years` seasons at a new salary. */
export type Renew = { type: 'owner/renew'; orgId: Id; contractId: Id; salary: number; years: number };
/** End a contract of your own early and pay it off. */
export type Release = { type: 'owner/release'; orgId: Id; contractId: Id };
/** Move a driver of your own to another of your cars. */
export type MoveDriver = { type: 'owner/move-driver'; orgId: Id; contractId: Id; entryId: Id; seat?: number };

/** The season's budget under three headings. Offers and upgrades are refused when their heading is spent. */
export type SetBudget = { type: 'owner/set-budget'; orgId: Id; drivers: number; car: number; staff: number };
/** Sign a sponsor's offer from `sponsorOffers`. */
export type SignSponsor = { type: 'owner/sign-sponsor'; orgId: Id; offerId: Id };
/** Start an upgrade from `upgradesOnOffer` for every car of the team in that series and class. */
export type Develop = { type: 'owner/develop'; orgId: Id; seriesId: Id; classId: Id; upgradeId: Id };

export type OwnerDecision = BuyTeam | FoundTeam | EnterSeries | SetCars | LeaveSeries | OfferDriver | OfferStaff
  | Renew | Release | MoveDriver | SetBudget | SignSponsor | Develop;

// ───────────────────────── what screens read (./views.ts) ─────────────────────────

/** New career and later: teams that can be bought. */
export type TeamForSale = {
  orgId: Id; name: string; price: number; free: boolean;           // free: the first team of a career
  series: { seriesId: Id; classId: Id; cars: number; lastPosition?: number; teams: number }[];
  money: number; reputation: number;
  difficulty: 'easy' | 'medium' | 'hard'; why: string;              // one line: "Front runner in GP1 with money in the bank"
  blocked?: string;                                                 // why you can't buy it, in words
};

/** Teams page: series a team could enter. */
export type SeriesOption = {
  seriesId: Id; classId: Id; opensIn?: number;                      // season it opens, if not open yet
  maxCars: number; free: number;                                    // places left on the grid
  entryFee: number;                                                 // per car
  models: { modelId: Id; makeId: Id; price: number; support: boolean }[];   // price per car, support already taken off
  seasonCost: number;                                               // a rough running cost per car and season
  development: DevelopmentMode;
  blocked?: string;
};

export type Willingness = 'keen' | 'open' | 'reluctant' | 'no';
/** Market page: one person as your team sees them, for one seat or job. */
export type MarketRow = {
  personId: Id; role: StaffRole; age: number;
  // What your scout thinks of them, as a range. A better scout gives a tighter and truer range.
  rating: { low: number; high: number };
  status: 'free' | 'yours' | 'contracted' | 'expiring';             // expiring: their contract ends this season
  contractId?: Id; orgId?: Id; until?: number;
  asking: { salary: number; years: number; buyout: number };        // what they would sign for
  fee: number;                                                      // buyout owed to their team, 0 when free
  startsNextSeason: boolean;
  willing: Willingness; score: number;                              // 0 to 1 at the asking salary
  reasons: string[];                                                // for and against, in words
};

export type SponsorGoal = NonNullable<Deal['goals']>[number];
/** Sponsors page: an offer on the table. */
export type SponsorOffer = {
  id: Id; orgId: Id; partnerId: Id; role: 'title' | 'sponsor';
  pay: number; years: number; goals: SponsorGoal[]; expires: WorldDate;
  style: 'steady' | 'ambitious';                                    // steady pays more up front, ambitious pays for results
};
/** Sponsors page: a signed deal and how its goals stand. */
export type SponsorProgress = {
  dealId: Id; partnerId: Id; role: Deal['role']; pay: number; until: number;
  goals: (SponsorGoal & { now: number | null; onTrack: boolean; text: string })[];
  mood: number;                                                     // 0 to 100: how happy the sponsor is with the team
};
export type SponsorsView = { slots: { title: number; sponsor: number }; signed: SponsorProgress[]; offers: SponsorOffer[] };

export type Heading = 'drivers' | 'car' | 'staff';
export type MoneyLine = { key: 'prize' | 'sponsors' | 'support' | 'driver-pay' | 'staff-pay' | 'cars' | 'upgrades' | 'fees' | 'buyouts' | 'payoffs' | 'teams' | 'other'; heading?: Heading; soFar: number; forecast: number };
/** Money page. Income is positive and costs are negative. `forecast` is the whole season. */
export type MoneyView = {
  orgId: Id; year: number; money: number;
  lines: MoneyLine[];
  endOfSeason: number;                                              // forecast balance
  budget: Record<Heading, { set: number; committed: number; left: number }>;
  budgetSet: boolean;                                               // false: no budget yet, nothing is capped
  debt: DebtView;
};

/** How far a team may go into the red. `lastChance`: the season that must not end past the limit again. */
export type DebtView = { limit: number; past: boolean; lastChance?: number };

export type DevelopmentMode = 'spec' | 'part-spec' | 'winter' | 'season';
/** Car page: an upgrade that can be started now. */
export type UpgradeOffer = {
  id: Id; seriesId: Id; classId: Id; name: string; area: 'engine' | 'aero' | 'chassis' | 'reliability' | 'preparation';
  cost: number;                                                     // for all the team's cars in the class
  gain: { stat: 'pace' | 'reliability'; low: number; high: number };  // as a share: 0.004 = 0.4%
  arrives: { year: number; week: number } | 'next-season';
  risk: number;                                                     // chance it brings little or nothing, 0 to 1
  blocked?: string;
};
export type UpgradeRun = { id: Id; orgId: Id; seriesId: Id; classId: Id; upgradeId: Id; name: string; cost: number; started: WorldDate; arrives: WorldDate | 'next-season'; done?: { gain: number; stat: 'pace' | 'reliability'; date: WorldDate } };
export type CarView = {
  orgId: Id; seriesId: Id; classId: Id; mode: DevelopmentMode; modeText: string;
  development: number;                                              // the entries' factor now, 1 = as bought
  rank?: { position: number; of: number };                          // car pace among the teams of the class
  offers: UpgradeOffer[]; running: UpgradeRun[]; done: UpgradeRun[];
};

/** Triple Crown page. `won` lists the years of each jewel; `complete` when all three are there. */
export type CrownRow = { kind: 'owner' | 'team' | 'driver' | 'engineer' | 'make'; id: Id; name: string; won: Record<CrownJewel, number[]>; count: number; complete: boolean };
export type CrownView = { rows: CrownRow[]; player: CrownRow | null };

/** Inbox: which decision answers an item, ready to hand to `check` and `decide`. */
export type InboxAction = { label: string; decision: OwnerDecision | null; page?: 'market' | 'sponsors' | 'money' | 'car' | 'teams' };

// ───────────────────────── the module's own state (world.modules.owner) ─────────────────────────

export type Answer = { date: WorldDate; orgId: Id; personId: Id; accepted: boolean; reason: string };
export type LedgerEntry = { year: number; orgId: Id; key: MoneyLine['key']; heading?: Heading; amount: number };
export type CrownCredit = { year: number; crown: CrownJewel; eventId: Id; orgId: Id; entryId: Id; makeId: Id; driverIds: Id[]; ownerId?: Id; engineerId?: Id; principalId?: Id };
export type OwnerState = {
  budgets: Record<Id, { year: number; drivers: number; car: number; staff: number }>;
  ledger: LedgerEntry[];                                            // this season and last
  offers: SponsorOffer[];
  mood: Record<Id, number>;                                         // per org: how sponsors see it, 0 to 100
  upgrades: UpgradeRun[];
  answers: Answer[];                                                // the last answers to offers, newest first
  crowns: CrownCredit[];
  seen: Record<Id, number>;                                         // org money before an event, to read prize money
  leaving: { orgId: Id; seriesId: Id; year: number }[];
  debt: Record<Id, { running: number; since?: number }>;            // the player's teams: what their cars cost at the last season's end, and the season that ended past the debt limit
  lost: { orgId: Id; year: number }[];                              // teams a backer took over from the player
};
