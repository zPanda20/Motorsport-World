// The end of a season: champions, who goes up and down, who leaves, and what changes next.
import { seasonSummary } from '../../../universe/api.ts';
import type { Movement } from '../../../universe/types.ts';
import { link, personLink, teamLink } from '../format.ts';
import { html, none } from '../html.ts';
import { seatOf } from '../stage.ts';
import type { Page, PageView } from '../page.ts';
import { crownNames } from './calendar.ts';
import { moveText } from './people.ts';

export function season(page: Page): PageView {
  const { world, data } = page;
  const years = [...new Set(world.history.seasons.map(s => s.year))].sort((a, b) => b - a);
  const year = years.includes(Number(page.args[0])) ? Number(page.args[0]) : years[0];
  if (!year) return { title: 'Season review', body: html`<p class="empty">The first season isn’t over yet.</p>` };
  const s = seasonSummary(world, year);
  const series = (id: string) => data.series.find(x => x.id === id)?.name ?? id;
  const kinds: [Movement['kind'], string][] = [['promoted', 'Going up'], ['relegated', 'Going down'], ['entered', 'New in a series'], ['left', 'Leaving a series'], ['folded', 'Closing down'], ['refused', 'Turned down promotion']];
  const winter = world.date.year === year;
  // The player's own team in full; elsewhere only new signings in the main series.
  const own = (t: (typeof s.transfers)[number]) => [t.fromOrgId, t.toOrgId].some(id => id && world.player.orgIds.includes(id));
  const moves = s.transfers.filter(t => own(t) || ['signed', 'bought-out'].includes(t.kind) && t.role === 'driver' && t.fromOrgId !== t.toOrgId && !data.series.find(x => x.id === t.seriesId)?.resultsOnly);
  const hero = s.champions.find(c => world.player.orgIds.includes(c.orgId ?? '')) ?? s.champions[0], champion = world.orgs[hero?.orgId ?? ''];
  return {
    title: 'The ' + year + ' season',
    stage: champion && { colours: champion.colours, car: seatOf(world, champion.id, hero.seriesId), logo: champion.id, kicker: 'Season review',
      body: html`<p>${hero.driverId ? html`${personLink(world, hero.driverId)} and ` : none}${teamLink(world, champion.id)} won ${series(hero.seriesId)}</p>` },
    body: html`${years.length > 1 ? html`<p class="tabs">${years.map(y => html`<a href="#season/${y}"${y === year ? html` aria-current="page"` : none}>${y}</a>`)}</p>` : none}
      ${winter ? html`<p class="notice">The winter has just begun. Promotions, moves, retirements and new faces are added here until the new year. ${page.advance('To the new season', { until: 'date', date: { year: year + 1, week: 1 } })}</p>` : none}
      <section><h2>Champions</h2><table><thead><tr><th>Series</th><th>Class</th><th>Drivers’ champion</th><th>Teams’ champion</th><th>Makes’ champion</th></tr></thead><tbody>${s.champions.map(c => html`<tr class="${world.player.orgIds.includes(c.orgId ?? '') ? 'mine' : ''}"><td>${link('standings/' + c.seriesId + '/' + c.classId, series(c.seriesId))}</td><td>${data.classes.find(x => x.id === c.classId)?.name}</td>
        <td>${c.driverId ? personLink(world, c.driverId) : none}</td><td>${c.orgId ? teamLink(world, c.orgId) : none}</td><td>${data.makes.find(m => m.id === c.makeId)?.name}</td></tr>`)}</tbody></table></section>
      ${s.crowns.length ? html`<section><h2>Triple Crown races</h2><table><tbody>${s.crowns.map(c => html`<tr><td>${crownNames[c.crown]}</td><td>${c.driverIds.map((id, i) => html`${i ? ', ' : ''}${personLink(world, id)}`)}</td><td>${teamLink(world, c.orgId)}</td><td>${data.makes.find(m => m.id === c.makeId)?.name}</td></tr>`)}</tbody></table></section>` : none}
      ${s.movements.length ? html`<section><h2>Promotions and changes</h2>${kinds.map(([kind, name]) => { const list = s.movements.filter(m => m.kind === kind); return list.length ? html`<h3>${name}</h3><table><tbody>${list.map(m => html`<tr class="${world.player.orgIds.includes(m.orgId) ? 'mine' : ''}"><td>${teamLink(world, m.orgId)}</td><td>${data.classes.find(c => c.id === m.classId)?.name}</td><td>${m.from && m.from !== m.to ? series(m.from) : ''}</td><td>${m.to ? (m.from && m.from !== m.to ? 'to ' : '') + series(m.to) : ''}</td></tr>`)}</tbody></table>` : none; })}</section>` : none}
      ${s.rules.length ? html`<section><h2>New rules</h2><ul class="news">${s.rules.map(r => html`<li><span>${link('standings/' + r.seriesId, series(r.seriesId))}: ${data.series.find(x => x.id === r.seriesId)?.cycles.find(c => c.id === r.cycleId)?.name} ${{ rumour: 'is rumoured for', announced: 'is announced for', starts: 'starts in', opens: 'opens in' }[r.kind]} ${r.year}</span></li>`)}</ul></section>` : none}
      <div class="halves"><section><h2>Goodbyes</h2>${s.retirements.length ? html`<p>${s.retirements.map((id, i) => html`${i ? ', ' : ''}${personLink(world, id)}`)}</p>` : html`<p class="empty">Nobody retired.</p>`}</section>
        <section><h2>New faces</h2>${s.rookies.length ? html`<p>${s.rookies.map((id, i) => html`${i ? ', ' : ''}${personLink(world, id)}`)}</p>` : html`<p class="empty">No newcomers.</p>`}</section></div>
      ${moves.length ? html`<section><h2>Moves</h2><ol class="news">${moves.slice(-60).reverse().map(t => html`<li><span>${personLink(world, t.personId)}: ${moveText(page, t)}</span></li>`)}</ol></section>` : none}
      <p>${page.advance('On to the next event', { until: 'next-event' }, { main: true })}</p>`,
  };
}
