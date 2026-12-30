// Read-only views of the owner's side of the world, for screens, reports and the automated player.
// Shapes are in ./types.ts. These are placeholders that return empty answers until the logic lands.
import type { Id, Inbox, StaffRole, World, WorldData } from '../types.ts';
import type { CarView, CrownView, InboxAction, MarketRow, MoneyView, SeriesOption, SponsorsView, TeamForSale } from './types.ts';

/** Teams that can be bought, cheapest first. `orgId` is the team that would pay; leave it out for a new career. */
export function teamsForSale(_w: World, _d: WorldData, _orgId?: Id): TeamForSale[] { return []; }
/** Series and classes this team could enter for the coming season, with what stops it if anything. */
export function seriesOptions(_w: World, _d: WorldData, _orgId: Id): SeriesOption[] { return []; }
/** The market for one role as this team sees it. `entryId` names the seat or car the offer would be for. */
export function market(_w: World, _d: WorldData, _orgId: Id, _role: StaffRole, _entryId?: Id): MarketRow[] { return []; }
/** One person for one seat: the same row as in `market`. */
export function marketRow(_w: World, _d: WorldData, _orgId: Id, _personId: Id, _role: StaffRole, _entryId?: Id): MarketRow | null { return null; }
export function sponsors(_w: World, _d: WorldData, _orgId: Id): SponsorsView { return { slots: { title: 1, sponsor: 2 }, signed: [], offers: [] }; }
export function money(w: World, _d: WorldData, orgId: Id): MoneyView {
  const zero = { set: 0, committed: 0, left: 0 };
  return { orgId, year: w.date.year, money: w.orgs[orgId]?.money ?? 0, lines: [], endOfSeason: w.orgs[orgId]?.money ?? 0, budget: { drivers: zero, car: zero, staff: zero }, budgetSet: false };
}
/** One per series and class the team races in. */
export function cars(_w: World, _d: WorldData, _orgId: Id): CarView[] { return []; }
export function tripleCrown(_w: World, _d: WorldData): CrownView { return { rows: [], player: null }; }
/** What can be done about an inbox item. Empty when the item is only news. */
export function inboxActions(_w: World, _d: WorldData, _item: Inbox): InboxAction[] { return []; }
