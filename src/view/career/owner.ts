// What the pages need from the owner's side of the world, in one place: the decisions of the
// inbox and the settings, the Triple Crown boards, and small parts the owner pages share.
import { headline } from '../../universe/api.ts';
import { cars, inboxActions, money as moneyView, sponsors, tripleCrown } from '../../universe/owner/views.ts';
import type { CrownRow, OwnerState } from '../../universe/owner/types.ts';
import type { Decision, Id, Inbox, Org, StopKind } from '../../universe/types.ts';
import { crownMini } from './art.ts';
import { numberOf, chip, dateText, link, money, personLink, teamLink, teamsOfPlayer } from './format.ts';
import { html, none, type Html } from './html.ts';
import type { Page } from './page.ts';
import type { Holder } from './pages/crown.ts';

export const stopDecision = (stop: StopKind, on: boolean): Decision => ({ type: 'player/stop', stop, on });
/** Which races to stop for and watch: one race, all of a series, or the lot. */
export const watchDecision = (what: { eventId: Id; on: boolean } | { seriesId: Id; on: boolean } | { all: 'every' | 'crown' | 'none' }): Decision => ({ type: 'player/watch', ...what });
export const followDecision = (seriesId: Id, on: boolean): Decision => ({ type: 'player/follow', seriesId, on });

const pageNames = { market: 'Look at the market', sponsors: 'See the sponsors', money: 'Open the budget', car: 'See the cars', teams: 'See the teams' };
const pageRoutes = { market: 'market', sponsors: 'sponsors', money: 'money', car: 'cars', teams: 'buy' };
export function inboxText({ world }: Page, item: Inbox) {
  return headline(world, { ...item, weight: 2 } as Parameters<typeof headline>[1]).text;
}
/** Sponsor offers have a page of their own, so they are one line on the desk and not one each. */
export const waitingFor = (world: Page['world']) => world.inbox.filter(i => !i.answered && i.type !== 'owner/sponsor-offer');
export function answers(page: Page, item: Inbox): Html[] {
  const own = item.refs.orgId ? '/' + item.refs.orgId : '';
  if (item.type === 'tiers/promotion-offer') {
    const { orgId = '', seriesId = '' } = item.refs, classId = String(item.values?.classId ?? '');
    const answer = (accept: boolean): Decision => ({ type: 'tiers/answer-promotion', orgId, seriesId, classId, accept });
    return [page.decide('Go up', answer(true)), page.decide('Stay where you are', answer(false)), html`<small>Without an answer the team goes up.</small>`];
  }
  return inboxActions(page.world, page.data, item).map(a => a.decision ? page.decide(a.label, a.decision)
    : link(a.page ? pageRoutes[a.page] + own : 'home', a.label || (a.page ? pageNames[a.page] : 'Open')));
}

export function crownBoards(page: Page): Record<string, Holder[]> {
  const { world } = page;
  const { rows } = tripleCrown(world, page.data);
  const name = (r: CrownRow): Html | string => r.kind === 'driver' || r.kind === 'engineer' ? (world.people[r.id] ? personLink(world, r.id) : r.name)
    : r.kind === 'team' ? (world.orgs[r.id] ? teamLink(world, r.id) : r.name) : html`${r.name}${r.complete ? crownMini : none}`;
  const own = (r: CrownRow) => r.kind === 'owner' ? r.id === 'player' : r.kind === 'team' && world.player.orgIds.includes(r.id);
  const of = (kind: CrownRow['kind']) => rows.filter(r => r.kind === kind).map(r => ({ id: r.id, name: name(r), own: own(r), wins: r.won }));
  return { Drivers: of('driver'), Teams: of('team'), Owners: of('owner'), Engineers: of('engineer'), Makes: of('make') };
}

// ── the pages of the player's own team ──
export const ownerPages: [id: string, name: string][] = [['mine', 'Overview'], ['contracts', 'Contracts'], ['market', 'Hire'], ['sponsors', 'Sponsors'], ['money', 'Budget'], ['cars', 'Series and cars'], ['buy', 'More teams']];
/** The team this page is about: the one in the address, or the player's first. */
export const orgOf = ({ world, args }: Page): Org | undefined => {
  const own = teamsOfPlayer(world);
  return own.find(o => o.id === args[0]) ?? own[0];
};
/** Which team, and which of its pages. */
export function ownerNav(page: Page, org: Org, here: string) {
  const own = teamsOfPlayer(page.world);
  return html`${own.length > 1 ? html`<p class="tabs">${own.map(o => html`<a href="#${here}/${o.id}"${o === org ? html` aria-current="page"` : none}>${chip(o.colours)}${o.name}</a>`)}</p>` : none}
    <p class="tabs">${ownerPages.map(([id, name]) => html`<a href="#${id}/${org.id}"${id === here ? html` aria-current="page"` : none}>${name}</a>`)}</p>`;
}
export const noTeam = { title: 'Your team', body: html`<p class="empty">You don’t own a team.</p>` };

/** A number the player sets with the mouse. */
export function stepper(page: Page, name: string, start: number, step: number, show: (n: number) => string, { min = 0, max = Infinity } = {}) {
  const typed = Number(page.ui[name]);
  const value = Math.max(min, Math.min(max, page.ui[name] === undefined || !Number.isFinite(typed) ? start : typed));
  const to = (n: number) => name + '=' + Math.max(min, Math.min(max, n));
  const big = step * 10 < Math.max(value, start) ? step * 10 : 0;
  return {
    value,
    control: html`<span class="stepper">${big ? html`<button data-set="${to(value - big)}" aria-label="Much less"${value <= min ? html` disabled` : none}>«</button>` : none}<button data-set="${to(value - step)}" aria-label="Less"${value <= min ? html` disabled` : none}>−</button><output>${show(value)}</output><button data-set="${to(value + step)}" aria-label="More"${value >= max ? html` disabled` : none}>+</button>${big ? html`<button data-set="${to(value + big)}" aria-label="Much more"${value >= max ? html` disabled` : none}>»</button>` : none}</span>`,
  };
}

/** The last answers from people this team asked. */
export function lastAnswers({ world }: Page, org: Org) {
  const list = ((world.modules.owner as OwnerState | undefined)?.answers ?? []).filter(a => a.orgId === org.id).slice(0, 5);
  return list.length ? html`<section><h2>Latest answers</h2><ol class="news">${list.map(a => html`<li><time>${dateText(a.date, false)}</time> <span>${personLink(world, a.personId)} <strong>${a.accepted ? 'said yes' : 'said no'}</strong>. ${a.reason}</span></li>`)}</ol></section>` : none;
}

/** One line for each thing on the owner's side that could use attention. */
export function reminders({ world, data }: Page, org: Org): Html[] {
  const out: Html[] = [];
  const entries = Object.values(world.entries).filter(e => e.orgId === org.id && world.series[e.seriesId]?.entryIds.includes(e.id));
  const contracts = Object.values(world.contracts).filter(c => c.orgId === org.id && !c.ended);
  for (const e of entries) {
    const seats = data.classes.find(c => c.id === e.classId)?.driversPerCar ?? 1;
    const filled = contracts.filter(c => c.kind === 'driver' && c.entryId === e.id && c.from <= world.date.year).length;
    if (filled < seats) out.push(html`${link('market/' + org.id + '/driver/' + e.id, 'No. ' + numberOf({ world, data }, e) + ' needs a driver')}`);
  }
  const { slots, offers } = sponsors(world, data, org.id);
  const open = slots.title + slots.sponsor;
  if (open > 0 && offers.length) out.push(html`${link('sponsors/' + org.id, offers.length === 1 ? 'A sponsor has an offer' : offers.length + ' sponsors have offers')}`);
  const m = moneyView(world, data, org.id);
  if (m.debt.lastChance !== undefined) out.push(html`<span class="bad">${link('money/' + org.id, org.name + ' owes too much. If it still owes more than ' + money(m.debt.limit) + ' when the ' + m.debt.lastChance + ' season ends, you lose the team')}</span>`);
  else if (m.debt.past) out.push(html`${link('money/' + org.id, org.name + ' owes too much to hire or buy')}`);
  else if (m.endOfSeason < 0) out.push(html`${link('money/' + org.id, 'The money runs out before the season ends')}`);
  if (cars(world, data, org.id).some(c => c.offers.some(o => !o.blocked) && !c.running.length)) out.push(html`${link('cars/' + org.id, 'Upgrades are on offer')}`);
  const ending = contracts.filter(c => c.until === world.date.year).length;
  if (ending && world.date.week > 26) out.push(html`${link('contracts/' + org.id, ending === 1 ? 'A contract ends this year' : ending + ' contracts end this year')}`);
  return out;
}
