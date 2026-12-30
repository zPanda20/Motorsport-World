// The dashboard: what is next, what waits for the player, how the teams are doing.
import { calendarView, headline, seriesViews, standingsOf } from '../../../universe/api.ts';
import type { StandingRow } from '../../../universe/types.ts';
import { dateText, link, money, personLink, teamLink, teamsOfPlayer } from '../format.ts';
import { html, none } from '../html.ts';
import type { Page } from '../page.ts';
import { eventLine } from './calendar.ts';
import { inbox } from './inbox.ts';
import { newsLine } from './news.ts';
import { placeOf } from './standings.ts';

export function home(page: Page) {
  const { world, data } = page;
  const events = calendarView(world, data);
  const now = events.filter(e => e.week === world.date.week && e.status !== 'done' && e.status !== 'cancelled' && e.year === world.date.year);
  const mineNow = now.filter(e => e.mine);
  const ahead = events.filter(e => e.status === 'ahead' && e.week > world.date.week);
  const next = (world.player.mode === 'owner' ? ahead.filter(e => e.mine) : ahead).slice(0, 6);
  const views = seriesViews(world, data);
  const teams = teamsOfPlayer(world);
  const news = world.news.slice(-60).reverse().filter(n => n.weight > 1).slice(0, 9);
  const leaders = views.filter(v => v.open && (v.def.kind === 'world' || v.def.kind === 'single'))
    .flatMap(v => v.classes.map(classId => ({ v, classId, table: standingsOf(world, v.def.id, classId) })));
  const first = (rows: StandingRow[] | undefined) => rows?.[0]?.points ? rows[0] : undefined;
  return {
    title: 'Dashboard',
    body: html`<div class="board">
      <div class="wide">
        ${mineNow.map(e => html`<section class="now"><h2>This week: ${e.name}</h2>
          <p>${e.series.name}, round ${e.round} at ${e.track.name}${e.crown ? '. A Triple Crown race' : ''}</p>
          <p><a class="go" href="#race/${e.id}">Go to the race weekend</a></p></section>`)}
        ${world.date.week < 9 && world.history.seasons.some(s => s.year === world.date.year - 1) ? html`<p>${link('season/' + (world.date.year - 1), 'Look back at the ' + (world.date.year - 1) + ' season: champions, promotions and moves')}</p>` : none}
        ${inbox(page)}
        ${teams.length ? html`<section><h2>Your teams</h2><table><thead><tr><th>Team</th><th>Series</th><th>Class</th><th class="num">Position</th><th class="num">Points</th><th class="num">Wins</th><th class="num">Money</th></tr></thead>
          <tbody>${teams.map(t => {
            const rows = views.flatMap(v => [...new Set(v.entries.filter(e => e.orgId === t.id).map(e => e.classId))].map(classId => ({ v, classId, ...placeOf(standingsOf(world, v.def.id, classId)?.teams, t.id) })));
            return (rows.length ? rows : [undefined]).map((r, i) => html`<tr><td>${i ? none : teamLink(world, t.id)}</td>${r ? html`<td>${link('standings/' + r.v.def.id + '/' + r.classId, r.v.def.name)}</td>
              <td>${data.classes.find(c => c.id === r.classId)?.name}</td><td class="num">${r.place ?? '–'}</td><td class="num">${r.row?.points ?? 0}</td><td class="num">${r.row?.wins ?? 0}</td>` : html`<td colspan="5" class="quiet">Not racing this season</td>`}<td class="num${t.money < 0 ? ' bad' : ''}">${i ? none : money(t.money)}</td></tr>`);
          })}</tbody></table></section>` : none}
        <section><h2>${world.player.mode === 'owner' ? 'Your next races' : 'Next races'}</h2>${next.length ? html`<table><tbody>${next.map(e => eventLine(e, events))}</tbody></table>`
          : html`<p class="empty">No more races this season.</p>`}</section>
        <section><h2>${world.phase === 'winter' ? 'How the championships ended' : 'Leading the championships'}</h2><table><thead><tr><th>Series</th><th>Class</th><th>Driver</th><th>Team</th></tr></thead><tbody>${leaders.map(({ v, classId, table }) =>
          html`<tr><td>${link('standings/' + v.def.id + '/' + classId, v.def.name)}</td><td>${data.classes.find(c => c.id === classId)?.name}</td>
          <td>${first(table?.drivers) ? personLink(world, first(table?.drivers)!.id) : html`<span class="quiet">Not started</span>`}</td><td>${first(table?.teams) ? teamLink(world, first(table?.teams)!.id) : none}</td></tr>`)}</tbody></table></section>
      </div>
      <aside><section><h2>${link('news', 'Headlines')}</h2>${news.length ? html`<ol class="news">${news.map(n => newsLine(n, headline(world, n)))}</ol>` : html`<p class="empty">Nothing yet. The season has just begun.</p>`}</section>
        <section><h2>Pass the time</h2><p class="stack">${page.advance('To the end of the season', { until: 'season-end' })} ${link('settings', 'Choose what stops a skip')}</p>
        <p class="quiet">It is ${dateText(world.date)}. ${teams.length ? 'Your staff run every race you skip.' : ''}</p></section></aside></div>`,
  };
}
