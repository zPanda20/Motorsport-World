// Read-only views of the owner's side of the world, for screens, reports and the automated player.
// Shapes are in ./types.ts. Nothing here changes the world it is given.
import type { Id, Inbox, StaffRole, World, WorldData } from '../types.ts';
import type { CarView, CrownView, InboxAction, MarketRow, MoneyView, SponsorsView } from './types.ts';
import { books } from './books.ts';
import { rowFor, askingSalary, askingYears } from './people.ts';
import { sponsorsView } from './sponsors.ts';
import { carsView } from './upgrades.ts';
import { peek, reading, season } from './state.ts';

/** Teams that can be bought, cheapest first. `payerId` is the team that would pay; leave it out for a new career. */
export { teamsForSale, seriesOptions, firstSeries } from './teams.ts';
export { tripleCrown } from './crown.ts';

/** The market for one role as this team sees it, best first. `entryId` names the car the offer would be for. */
export function market(w: World, d: WorldData, orgId: Id, role: StaffRole, entryId?: Id): MarketRow[] {
  const entry = entryId ? w.entries[entryId] : undefined;
  return reading(w, () => Object.values(w.people).filter(p => p.roles.includes(role) && !p.retired).map(p => rowFor(w, d, orgId, p, role, entry)))
    .sort((a, b) => (b.rating.low + b.rating.high) - (a.rating.low + a.rating.high) || a.personId.localeCompare(b.personId));
}
/** One person for one seat or job: the same row as in `market`. */
export function marketRow(w: World, d: WorldData, orgId: Id, personId: Id, role: StaffRole, entryId?: Id): MarketRow | null {
  const p = w.people[personId];
  return p && w.orgs[orgId] ? rowFor(w, d, orgId, p, role, entryId ? w.entries[entryId] : undefined) : null;
}
export function sponsors(w: World, d: WorldData, orgId: Id): SponsorsView { return sponsorsView(w, d, orgId); }
/** The books of the season decisions are for. Pass `year` for another one. */
export function money(w: World, d: WorldData, orgId: Id, year?: number): MoneyView { return books(w, d, orgId, year ?? season(w)); }
/** One per series and class the team races in. */
export function cars(w: World, d: WorldData, orgId: Id): CarView[] { return carsView(w, d, orgId); }
/** The last answers people gave to this team's offers, newest first. */
export function answersTo(w: World, orgId: Id) { return peek(w).answers.filter(a => a.orgId === orgId); }

/** What can be done about an inbox item. Empty when the item is only news. */
export function inboxActions(w: World, d: WorldData, item: Inbox): InboxAction[] {
  const orgId = item.refs.orgId;
  if (item.answered || !orgId || !w.player.orgIds.includes(orgId)) return [];
  if (item.type === 'owner/sponsor-offer') {
    const offerId = String(item.values?.offerId ?? '');
    return peek(w).offers.some(o => o.id === offerId) ? [{ label: 'Sign', decision: { type: 'owner/sign-sponsor', orgId, offerId } }, { label: 'See all offers', decision: null, page: 'sponsors' }] : [];
  }
  if (/contract/.test(item.type) && item.refs.personId) {
    const c = Object.values(w.contracts).find(k => k.personId === item.refs.personId && k.orgId === orgId && !k.ended && k.until >= w.date.year);
    const p = w.people[item.refs.personId];
    if (!c || !p) return [];
    return [{ label: 'Renew', decision: { type: 'owner/renew', orgId, contractId: c.id, salary: askingSalary(w, d, p, c.role, orgId, c.seriesId), years: askingYears(w, p) } }, { label: 'Open the market', decision: null, page: 'market' }];
  }
  if (/money/.test(item.type)) return [{ label: 'Open the books', decision: null, page: 'money' }];
  if (/offer/.test(item.type)) return [{ label: 'Open the market', decision: null, page: 'market' }];
  return [];
}
