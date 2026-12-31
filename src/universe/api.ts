// The door to the world. Screens, scripts and tests call these and nothing deeper.
// Every function is pure: it returns a new world and leaves the one it was given alone.
import type { AdvanceTo, Decision, Id, Inbox, NewsItem, RaceOrder, RaceResult, RaceTicket, SeasonSummary, StopReason, Verdict, World, WorldData } from './types.ts';
import { DATA } from './data/index.ts';
import { createWorld, type NewCareer } from './create.ts';
import { advanceWorld, advanceQuick, type AdvanceOptions, type Progress } from './time.ts';
import { checkDecision, applyDecision } from './decisions.ts';
import { ticketFor, applyResult, resolveInBackground } from './weekend.ts';
import { singleRace as single, type SingleRace } from './single.ts';
import { summaryFor } from './seasonEnd.ts';
import { textOf } from './news.ts';
export { effectsOn, activeEffects } from './effects.ts';
export { modules } from './modules.ts';
export { runners } from './runners.ts';
export * from './view.ts';
export { rivalsOf, ownerOf, ownsTeam, storyOf } from './stories.ts';
export { countryName } from './data/countries.ts';
export { sampleWorld } from './sample.ts';

export type { NewCareer, Progress, AdvanceOptions };
export const data: WorldData = DATA;

/** A new career. The same options and seed always give the same world. */
export function newWorld(options: NewCareer): World { return createWorld(options, DATA); }

/**
 * Let time pass. Background races are resolved on the way. Stops at the first thing the player
 * switched on in `world.player.stops`, at a race of theirs (with a ticket to open it), or at `to`.
 */
export function advance(world: World, to: AdvanceTo, options: AdvanceOptions = {}):
  Promise<{ world: World; stopped: StopReason; ticket?: RaceTicket }> { return advanceWorld(world, to, DATA, options); }
/** The same without waiting, with every background race from the quick model: for scripts and tests. */
export function advanceNow(world: World, to: AdvanceTo, options: AdvanceOptions = {}): { world: World; stopped: StopReason; ticket?: RaceTicket } { return advanceQuick(world, to, DATA, options); }

/** Would this decision be accepted, and what does it cost? Never changes anything. */
export function check(world: World, decision: Decision): Verdict { return checkDecision(world, decision, DATA); }
/** Make a decision. Throws with the same reason `check` gives when it is refused. */
export function decide(world: World, decision: Decision): World { return applyDecision(world, decision, DATA); }

/** A ticket for a race of the current week: watch it, make calls in it, or hand it to `simulate`. */
export function openRace(world: World, eventId: Id, mode: 'watch' | 'calls'): RaceTicket { return ticketFor(world, eventId, mode, DATA); }
/** Put a finished race into the world. Refuses a ticket from an older revision, so it counts once. */
export function finishRace(world: World, ticket: RaceTicket, result: RaceResult): World { return applyResult(world, ticket, result, DATA); }
/** Resolve a race without a picture: the series' runner if it can, else the quick model. */
export function simulate(world: World, ticket: RaceTicket, orders: RaceOrder[] = []): Promise<World> { return resolveInBackground(world, ticket, DATA, orders); }

/** One race outside a career, in a world of its own: watch it with the ticket, and put its result into that world to show it. */
export function singleRace(options: SingleRace): { world: World; ticket: RaceTicket } { return single(options, DATA); }
export type { SingleRace };

/** The summary of a finished season: champions, movements, retirements, rule news. */
export function seasonSummary(world: World, year: number): SeasonSummary { return summaryFor(world, year); }
/** A news or inbox item as words, with what each part links to ('person:<id>', 'org:<id>', 'series:<id>', 'event:<id>', 'make:<id>', 'partner:<id>'). */
export function headline(world: World, item: NewsItem | Inbox): { text: string; links: { text: string; ref: string }[] } { return textOf(world, item, DATA); }
