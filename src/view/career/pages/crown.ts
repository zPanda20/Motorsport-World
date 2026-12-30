// The Triple Crown: who has won Le Mans, the Indy 500 and Monaco.
import type { CrownJewel, Id } from '../../../universe/types.ts';
import { personLink, teamLink } from '../format.ts';
import { html, none, type Html } from '../html.ts';
import type { Page, PageView } from '../page.ts';
import { crownBoards } from '../owner.ts';
import { crownNames } from './calendar.ts';

export type Holder = { id: Id; name: Html | string; own?: boolean; wins: Partial<Record<CrownJewel, number[]>> };
const jewels = Object.keys(crownNames) as CrownJewel[];

export function crown(page: Page): PageView {
  const { world, data, ui } = page;
  const boards = crownBoards(page);
  const names = Object.keys(boards);
  const kind = names.includes(ui.kind) ? ui.kind : names[0];
  const complete = (h: Holder) => jewels.filter(j => h.wins[j]?.length).length;
  const total = (h: Holder) => jewels.reduce((n, j) => n + (h.wins[j]?.length ?? 0), 0);
  const rows = [...boards[kind] ?? []].sort((a, b) => complete(b) - complete(a) || total(b) - total(a));
  return {
    title: 'Triple Crown',
    body: html`<p class="lead">Win Le Mans, the Indy 500 and Monaco. It can take a lifetime.</p>
      <p class="tools"><span class="switch">${names.map(n => html`<button data-set="kind=${n}" aria-pressed="${String(n === kind)}">${n}</button>`)}</span></p>
      ${rows.length ? html`<table class="crowns"><thead><tr><th>${kind}</th>${jewels.map(j => html`<th>${crownNames[j]}</th>`)}<th class="num">Of three</th></tr></thead><tbody>${rows.slice(0, 60).map(h => html`<tr class="${h.own ? 'mine' : ''}"><td>${h.name}</td>${jewels.map(j => html`<td>${h.wins[j]?.length ? h.wins[j]!.join(', ') : html`<span class="quiet">–</span>`}</td>`)}<td class="num">${complete(h) === 3 ? html`<strong class="tag crown">All three</strong>` : complete(h)}</td></tr>`)}</tbody></table>` : html`<p class="empty">Nobody has won one of the three yet in this career.</p>`}
      ${world.history.crowns.length ? html`<section><h2>Every winner</h2><table><thead><tr><th>Season</th><th>Race</th><th>Drivers</th><th>Team</th><th>Make</th></tr></thead><tbody>${[...world.history.crowns].reverse().map(c => html`<tr><td>${c.year}</td><td>${crownNames[c.crown]}</td><td>${c.driverIds.map((id, i) => html`${i ? ', ' : ''}${personLink(world, id)}`)}</td><td>${teamLink(world, c.orgId)}</td><td>${data.makes.find(m => m.id === c.makeId)?.name}</td></tr>`)}</tbody></table></section>` : none}`,
  };
}
