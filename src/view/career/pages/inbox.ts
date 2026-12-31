// Things that wait for an answer. The buttons come from the decisions that answer them.
import type { Inbox } from '../../../universe/types.ts';
import { dateText, link, personLink, teamLink, teamsOfPlayer } from '../format.ts';
import { html, none, type Html } from '../html.ts';
import type { Page } from '../page.ts';
import { answers, inboxText, reminders, waitingFor } from '../owner.ts';

export function inbox(page: Page): Html {
  const waiting = waitingFor(page.world);
  const desk = teamsOfPlayer(page.world).flatMap(o => reminders(page, o));
  if (page.world.player.mode === 'owner' && !page.world.player.orgIds.length) desk.push(html`${link('buy', 'You have no team. Pick a new one')}`);
  if (!waiting.length && !desk.length) return none;
  return html`<section><h2>Waiting for you</h2>${waiting.length ? html`<ul class="inbox">${waiting.map(i => item(page, i))}</ul>` : none}${desk.length ? html`<ul class="desk">${desk.map(d => html`<li>${d}</li>`)}</ul>` : none}</section>`;
}
function item(page: Page, i: Inbox) {
  const { world } = page;
  return html`<li><div><strong>${inboxText(page, i)}</strong>
    <span class="quiet">${[i.refs.personId && personLink(world, i.refs.personId), i.refs.orgId && teamLink(world, i.refs.orgId),
      i.refs.seriesId && link('standings/' + i.refs.seriesId, page.data.series.find(s => s.id === i.refs.seriesId)?.name ?? i.refs.seriesId)].filter(Boolean).map((x, n) => html`${n ? ' · ' : ''}${x as Html}`)}
      ${i.expires ? ' · Until ' + dateText(i.expires) : none}</span></div><div class="stack">${answers(page, i)}</div></li>`;
}
