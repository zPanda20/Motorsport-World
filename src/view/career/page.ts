// What every career page is given, and what it gives back. A page never holds rules:
// it reads the world, and sends decisions that the world checks.
import type { AdvanceTo, Decision, Id, RaceSetup, Verdict, World, WorldData } from '../../universe/types.ts';
import type { Html } from './html.ts';
import type { Stage } from './stage.ts';

export type Ui = Record<string, string>;
export type Page = {
  world: World; data: WorldData;
  /** The parts of the address after the page's name. */
  args: string[];
  /** What the player typed or picked on this page. Kept until the career is closed. */
  ui: Ui;
  /** A button that makes a decision. It shows the price, or why it can't be done. */
  decide(label: string, decision: Decision, options?: { quiet?: boolean; then?: string; confirm?: string }): Html;
  /** A switch of the player's own, on or off, that needs no message. */
  toggle(label: string | Html, on: boolean, decision: Decision, options?: { className?: string; title?: string }): Html;
  /** The answer to a decision that isn't on a button yet. */
  check(decision: Decision): Verdict;
  /** A button that lets time pass. */
  advance(label: string | Html, to: AdvanceTo, options?: { main?: boolean; title?: string }): Html;
  /** A button for a race of this week. */
  race(label: string, eventId: Id, mode: 'calls' | 'watch' | 'staff', options?: { main?: boolean }): Html;
  /** A field that remembers its value in `ui`. */
  select(name: string, options: readonly (readonly [value: string, label: string])[], label: string): Html;
};
/** `stage` is the poster at the top. Without one the page gets the player's colours and car. `ahead` is a race that may be
 *  handed to the staff from here: it is run in the background while the page is open. */
export type PageView = { title: string; body: Html; stage?: Stage; ahead?: RaceSetup };
export type Render = (page: Page) => PageView;
