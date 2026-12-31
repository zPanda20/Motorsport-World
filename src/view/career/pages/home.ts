// The dashboard: what is next, what waits for the player, how the teams are doing.
import { calendarView, headline, seriesViews, standingsOf, teamView, type EventView } from '../../../universe/api.ts';
import type { Id, StandingRow } from '../../../universe/types.ts';
import { carPicture } from '../art.ts';
import { dateText, link, money, personLink, plural, teamLink, teamsOfPlayer } from '../format.ts';
import { html, none, type Html } from '../html.ts';
import type { Page, PageView } from '../page.ts';
import { PLAIN, poster, seatOf } from '../stage.ts';
import { faceOf } from '../portraits/faces.ts';
import { inbox } from './inbox.ts';
import { newsLine } from './news.ts';
import { placeOf } from './standings.ts';
import { ordinal } from './team.ts';

/** Whose colours and car a race wears: the player's team in it, else the team that leads its series. */
export function face(page: Page, e: EventView) {
  const { world } = page;
  const own = teamsOfPlayer(world).find(t => seatOf(world, t.id, e.seriesId) || Object.values(world.entries).some(x => x.orgId === t.id && x.seriesId === e.seriesId));
  const lead = standingsOf(world, e.seriesId)?.teams.slice(0, 6).map(r => world.orgs[r.id]).find(o => o && seatOf(world, o.id, e.seriesId))
    ?? Object.values(world.entries).filter(x => x.seriesId === e.seriesId).map(x => world.orgs[x.orgId]).sort((a, b) => b.reputation - a.reputation).find(o => seatOf(world, o.id, e.seriesId));
  const org = own ?? lead;
  return { org, colours: org?.colours ?? PLAIN, car: org && seatOf(world, org.id, e.seriesId) };
}
export const roundText = (page: Page, e: EventView) => {
  const rounds = seriesViews(page.world, page.data).find(v => v.def.id === e.seriesId)?.cycle?.rounds;
  return e.series.name + ', round ' + e.round + (rounds ? ' of ' + rounds : '');
};
/** The other colour first, so that two posters of one team side by side differ. */
export const flip = ([a, b]: readonly string[]) => [b, a];

export function home(page: Page): PageView {
  const { world, data } = page;
  const events = calendarView(world, data);
  const owner = world.player.mode === 'owner' && world.player.orgIds.length > 0;
  const thisWeek = events.filter(e => e.week === world.date.week && e.status !== 'done' && e.status !== 'cancelled' && e.year === world.date.year);
  // A spectator is shown the races they picked on the calendar.
  const now = owner ? thisWeek.filter(e => e.mine) : thisWeek.filter(e => e.watch);
  const ahead = events.filter(e => e.status === 'ahead' && e.week > world.date.week && (owner ? e.mine : e.watch));
  const [next, ...later] = [...now, ...ahead];
  const beside = later.filter(e => e.week === next?.week).slice(0, 2);
  const rest = later.filter(e => !beside.includes(e)).slice(0, 5);
  const when = (e: EventView) => now.includes(e) ? 'This weekend' : dateText({ year: e.year, week: e.week }, false);
  const views = seriesViews(world, data);
  const teams = teamsOfPlayer(world);
  const news = world.news.filter(n => n.weight > 1).slice(-7).reverse();
  const leaders = views.filter(v => v.open && (v.def.kind === 'world' || v.def.kind === 'single'))
    .flatMap(v => v.classes.map(classId => ({ v, classId, table: standingsOf(world, v.def.id, classId) })));
  const first = (rows: StandingRow[] | undefined) => rows?.[0]?.points ? rows[0] : undefined;
  const look = next && face(page, next);
  const looks = (e: EventView, i: number) => { const f = face(page, e); return { ...f, colours: i % 2 ? f.colours : flip(f.colours) }; };
  const back = world.date.week < 9 && world.history.seasons.some(s => s.year === world.date.year - 1);
  return {
    title: 'Dashboard',
    stage: next && look ? {
      big: true, title: next.name, colours: look.colours, car: look.car, map: next.trackId,
      kicker: html`${when(next)}. ${roundText(page, next)}${next.crown ? '. A Triple Crown race' : ''}`,
      body: now.includes(next) ? html`<p><a class="go" href="#race/${next.id}">Go to the race weekend</a></p>` : none,
      side: beside.length ? html`${beside.map((e, i) => { const f = looks(e, i); return poster(world, { href: (now.includes(e) ? 'race/' : 'result/') + e.id, title: e.name, kicker: roundText(page, e), foot: 'The same weekend', colours: f.colours, car: f.car, map: f.car ? undefined : e.trackId }); })}` : undefined,
    } : { kicker: world.phase === 'winter' ? 'Off-season' : events.some(e => e.status === 'ahead') ? html`${link('calendar', 'Pick races to watch on the calendar')}` : 'No more races this season', title: String(world.date.year), big: true },
    body: html`${back ? html`<p class="lead">${link('season/' + (world.date.year - 1), 'Look back at the ' + (world.date.year - 1) + ' season: champions, promotions and moves')}</p>` : none}
      ${inbox(page)}
      <div class="desk-grid">${owner ? html`${table(page, next ? face(page, next).org?.id ?? teams[0].id : teams[0].id, next?.seriesId)}<div class="column">${drivers(page)}${strip()}</div>` : html`<section class="tile"><h2>Pass the time</h2><p class="stack">${page.advance('To the end of the season', { until: 'season-end' })} ${link('calendar', 'Choose the races you watch')} ${link('single', 'Watch one race outside this career')}</p></section><div class="column">${strip()}</div>`}
        <section class="tile"><h2>${link('news', 'Headlines')}</h2>${news.length ? html`<ol class="news">${news.map(n => newsLine(n, headline(world, n)))}</ol>` : html`<p class="empty">Nothing yet. The season has just begun.</p>`}</section></div>
      ${teams.length ? html`<section><h2>Your teams</h2><table><thead><tr><th>Team</th><th>Series</th><th>Class</th><th></th><th class="num">Position</th><th class="num">Points</th><th class="num">Wins</th><th class="num">Money</th></tr></thead>
          <tbody>${teams.map(t => {
            const rows = views.flatMap(v => [...new Set(v.entries.filter(e => e.orgId === t.id).map(e => e.classId))].map(classId => ({ v, classId, ...placeOf(standingsOf(world, v.def.id, classId)?.teams, t.id) })));
            return (rows.length ? rows : [undefined]).map((r, i) => html`<tr><td>${i ? none : teamLink(world, t.id)}</td>${r ? html`<td>${link('standings/' + r.v.def.id + '/' + r.classId, r.v.def.name)}</td>
              <td>${data.classes.find(c => c.id === r.classId)?.name}</td><td class="ride">${carPicture(world, seatOf(world, t.id, r.v.def.id), 'side')}</td><td class="num big-num">${r.place ?? '–'}</td><td class="num">${r.row?.points ?? 0}</td><td class="num">${r.row?.wins ?? 0}</td>` : html`<td colspan="6" class="quiet">Not racing this season</td>`}<td class="num${t.money < 0 ? ' bad' : ''}">${i ? none : money(t.money)}</td></tr>`);
          })}</tbody></table></section>` : none}
      <section><h2>${world.phase === 'winter' ? 'How the championships ended' : 'Leading the championships'}</h2><table><thead><tr><th>Series</th><th>Class</th><th>Best driver</th><th>Best team</th><th></th></tr></thead><tbody>${leaders.map(({ v, classId, table }) =>
          html`<tr><td>${link('standings/' + v.def.id + '/' + classId, v.def.name)}</td><td>${data.classes.find(c => c.id === classId)?.name}</td>
          <td>${first(table?.drivers) ? personLink(world, first(table?.drivers)!.id) : html`<span class="quiet">Not started</span>`}</td><td>${first(table?.teams) ? teamLink(world, first(table?.teams)!.id) : none}</td><td class="ride">${first(table?.teams) ? carPicture(world, seatOf(world, first(table?.teams)!.id, v.def.id), 'side') : none}</td></tr>`)}</tbody></table></section>
      ${owner ? html`<p class="tools">${page.advance('To the end of the season', { until: 'season-end' })} ${link('settings', 'Choose what stops a skip')}</p>` : none}`,
  };
  function strip() {
    return rest.length ? html`<div class="strip">${rest.map((e, i) => poster(world, { href: 'result/' + e.id, title: e.name, kicker: when(e), foot: e.series.short, map: e.trackId, colours: looks(e, owner && looks(e, 0).org?.owner === 'player' ? (e.seriesId === next?.seriesId ? 1 : 0) : 1).colours }))}</div>`
      : html`<section class="tile"><p class="empty">No more races after this one.</p></section>`;
  }
}

/** The team table of the player's first series, cut to the places round the player. */
function table(page: Page, orgId: Id, seriesId?: Id): Html {
  const { world, data } = page;
  const own = Object.values(world.entries).filter(x => x.orgId === orgId), entry = own.find(x => x.seriesId === seriesId) ?? own[0];
  const def = data.series.find(s => s.id === entry?.seriesId);
  if (!entry || !def) return html`<section class="tile"><h2>Not racing</h2><p>${link('cars/' + orgId, 'Pick a series')}</p></section>`;
  // Before the first race there are no places yet, so it lists who races, the best known first.
  const table = standingsOf(world, entry.seriesId, entry.classId)?.teams ?? [];
  const rows: { id: Id; points?: number }[] = table.length ? table : [...new Set((world.series[def.id]?.entryIds ?? []).map(id => world.entries[id]).filter(x => x?.classId === entry.classId).map(x => x.orgId))]
    .sort((a, b) => world.orgs[b].reputation - world.orgs[a].reputation).map(id => ({ id }));
  const at = rows.findIndex(r => r.id === orgId), from = Math.max(0, Math.min(at - 5, rows.length - 9));
  const shown = rows.slice(from, from + 9);
  return html`<section class="tile"><h2>${link('standings/' + def.id + '/' + entry.classId, def.short + ' teams')}</h2><table><tbody>${shown.map((r, i) => html`<tr class="${world.player.orgIds.includes(r.id) ? 'mine' : ''}"><td class="pos">${table.length ? from + i + 1 : ''}</td><td>${teamLink(world, r.id)}</td><td class="num big-num">${r.points ?? ''}</td></tr>`)}</tbody></table></section>`;
}
/** The player's drivers, each with a place in the championship. */
function drivers(page: Page): Html {
  const { world, data } = page;
  const list = teamsOfPlayer(world).flatMap(t => teamView(world, t.id).entries.map(e => ({ e, rows: standingsOf(world, e.seriesId, e.classId)?.drivers })));
  const shown = list.flatMap(({ e, rows }) => e.drivers.slice(0, 1).map(d => ({ e, d, others: e.drivers.length - 1, ...placeOf(rows, d.id) }))).slice(0, 4);
  return html`<section class="tile"><h2>Your drivers</h2>${shown.length ? html`<div class="drivers">${shown.map(({ e, d, place, row, others }) => {
    const ends = Object.values(world.contracts).some(c => c.personId === d.id && !c.ended && c.entryId === e.id && c.until === world.date.year);
    return html`<article>${faceOf(world, d.id, e.orgId)}<span class="place">${place && row?.points ? html`${place}<small>${ordinal(place).slice(String(place).length)}</small>` : '–'}</span><div>${personLink(world, d.id)}<br><span class="quiet">${data.series.find(s => s.id === e.seriesId)?.short}, ${plural(row?.points ?? 0, 'point')}${others > 0 ? ', shares the car' : ''}</span>${d.injury ? html`<br><span class="bad">Injured</span>` : ends ? html`<br><span class="bad">Contract ends this year</span>` : none}</div>${carPicture(world, e, 'side')}</article>`;
  })}</div>` : html`<p class="empty">No drivers yet. ${link('market', 'Hire one')}</p>`}</section>`;
}

