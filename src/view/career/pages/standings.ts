// The tables of every series, class and tier, now and in any past season.
import { calendarView, seriesViews, standingsOf, type SeriesView } from '../../../universe/api.ts';
import type { Id, StandingRow } from '../../../universe/types.ts';
import { link, personLink, plural, regionNames, teamLink } from '../format.ts';
import { html, none, type Html } from '../html.ts';
import { carPicture } from '../art.ts';
import type { Page, PageView } from '../page.ts';
import { seatOf } from '../stage.ts';

export function placeOf(rows: StandingRow[] | undefined, id: Id) {
  const i = rows?.findIndex(r => r.id === id) ?? -1;
  return { place: i < 0 ? undefined : i + 1, row: rows?.[i] };
}
const tables = [['drivers', 'Drivers'], ['teams', 'Teams'], ['makes', 'Makes']] as const;

export function standings(page: Page): PageView {
  const { world, data, args, ui } = page;
  const views = seriesViews(world, data);
  const played = views.find(v => v.entries.some(e => world.player.orgIds.includes(e.orgId)));
  const view = views.find(v => v.def.id === args[0]) ?? played ?? views.find(v => v.open) ?? views[0];
  if (!view) return { title: 'Standings', body: html`<p class="empty">No series yet.</p>` };
  const { def } = view;
  const past = world.history.seasons.filter(s => s.seriesId === def.id);
  const years = [...new Set([...(view.open ? [world.date.year] : []), ...past.map(s => s.year)])].sort((a, b) => b - a);
  const year = years.includes(Number(ui.year)) ? Number(ui.year) : years[0];
  const live = standingsOf(world, def.id);
  const old = past.filter(s => s.year === year);
  const useOld = old.length > 0 && !(live?.year === year && world.phase === 'season');
  const classes = useOld ? old.map(s => s.classId) : view.classes;
  const classId = classes.includes(args[1]) ? args[1] : classes[0];
  const table = useOld ? old.find(s => s.classId === classId) : standingsOf(world, def.id, classId);
  const kind = tables.some(([k]) => k === ui.table) ? ui.table as 'drivers' | 'teams' | 'makes' : 'drivers';
  const rows = table?.[kind] ?? [];
  const tiers = views.filter(v => v.def.family === def.family);
  const movement = kind === 'teams' && !def.promotionOff?.includes(classId);
  const down = movement && def.relegated ? rows.length - def.relegated : Infinity;
  const parent = views.find(v => v.def.feeders?.includes(def.id));
  const up = movement && parent?.open && !parent.def.promotionOff?.includes(classId);
  const name = (r: StandingRow) => kind === 'drivers' ? personLink(world, r.id) : kind === 'teams' ? teamLink(world, r.id) : data.makes.find(m => m.id === r.id)?.name ?? r.id;
  const mine = (r: StandingRow) => kind === 'teams' ? world.player.orgIds.includes(r.id) : kind === 'drivers'
    && Object.values(world.contracts).some(c => c.personId === r.id && !c.ended && world.player.orgIds.includes(c.orgId));
  const group = (list: SeriesView[]) => list.map(v => html`<li>${v.open ? html`<a href="#standings/${v.def.id}"${v === view ? html` aria-current="page"` : none}>${v.def.name}</a>`
    : html`<a href="#standings/${v.def.id}" class="quiet"${v === view ? html` aria-current="page"` : none}>${v.def.name}</a>`}</li>`);
  const events = calendarView(world, data).filter(e => e.seriesId === def.id);
  const top = table?.teams[0]?.points ? world.orgs[table.teams[0].id] : undefined;
  const best = table?.drivers[0]?.points ? table.drivers[0] : undefined;
  const face = top ?? view.entries.map(e => world.orgs[e.orgId]).sort((a, b) => b.reputation - a.reputation)[0];
  return {
    title: def.name,
    stage: face && {
      colours: face.colours, car: seatOf(world, face.id, def.id), logo: seatOf(world, face.id, def.id) ? top?.id : undefined,
      map: seatOf(world, face.id, def.id) ? undefined : events.find(e => e.week >= world.date.week)?.trackId ?? events[0]?.trackId,
      kicker: [year, classes.length > 1 ? data.classes.find(c => c.id === classId)?.name : '', !useOld && live ? 'after ' + plural(live.round, 'round') + ' of ' + view.cycle?.rounds : ''].filter(Boolean).join(', '),
      body: best && top ? html`<p>${useOld ? 'Champions' : 'Leading'}: ${personLink(world, best.id)} and ${teamLink(world, top.id)}</p>` : none,
    },
    body: html`<div class="with-list"><nav aria-label="Series">
        <h2>Championships</h2><ul>${group(views.filter(v => v.def.kind !== 'junior' && v.open))}</ul>
        ${views.some(v => v.def.kind === 'junior' && v.open) ? html`<h2>Junior series</h2><ul>${group(views.filter(v => v.def.kind === 'junior' && v.open))}</ul>` : none}
        ${views.some(v => !v.open && v.announced) ? html`<h2>Not open yet</h2><ul>${group(views.filter(v => !v.open && v.announced))}</ul>` : none}</nav><div>
      ${tiers.length > 1 ? html`<p class="tabs">${tiers.map(v => html`<a href="#standings/${v.def.id}/${classId ?? ''}"${v === view ? html` aria-current="page"` : none}>${v.def.kind === 'world' ? 'World championship' : v.def.region ? regionNames[v.def.region] : v.def.name}</a>`)}</p>` : none}
      ${classes.length > 1 ? html`<p class="tabs">${classes.map(c => html`<a href="#standings/${def.id}/${c}"${c === classId ? html` aria-current="page"` : none}>${data.classes.find(x => x.id === c)?.name ?? c}</a>`)}</p>` : none}
      <p class="tools"><span class="switch">${tables.map(([k, text]) => html`<button data-set="table=${k}" aria-pressed="${String(k === kind)}">${text}</button>`)}</span>
        ${years.length > 1 ? page.select('year', years.map(y => [String(y), String(y)] as const), 'Season') : none}</p>
      ${rows.length ? html`<table><thead><tr><th class="num">Pos.</th><th>${kind === 'drivers' ? 'Driver' : kind === 'teams' ? 'Team' : 'Make'}</th>${kind === 'drivers' ? html`<th>Team</th>` : kind === 'teams' ? html`<th></th>` : none}<th class="num">Points</th><th class="num">Wins</th><th class="num">Podiums</th><th class="num">Poles</th><th class="num">Best</th></tr></thead>
        <tbody>${rows.map((r, i) => html`<tr class="${[mine(r) ? 'mine' : '', i === 0 && up ? 'up' : '', i >= down ? 'down' : ''].join(' ')}"><td class="pos">${i + 1}</td><td>${name(r)}</td>${kind === 'drivers' ? html`<td>${teamsOf(page, view, r.id, year, classId)}</td>` : none}${kind === 'teams' ? html`<td class="ride">${carPicture(world, seatOf(world, r.id, def.id), 'side')}</td>` : none}
        <td class="num"><strong>${r.points}</strong></td><td class="num">${r.wins}</td><td class="num">${r.podiums}</td><td class="num">${r.poles}</td><td class="num">${r.best || ''}</td></tr>`)}</tbody></table>
        ${up ? html`<p class="key"><i class="up"></i>First to be offered a place in ${parent!.def.name}</p>` : none}${down < Infinity ? html`<p class="key"><i class="down"></i>Goes down to its home region</p>` : none}`
        : html`<p class="empty">${view.open ? 'No points yet.' : def.name + ' opens in ' + (view.announced ? view.state.opens : 'a later season') + '.'}</p>`}
      ${rules(view)}
      ${past.length ? html`<section><h2>Champions</h2><table><thead><tr><th>Season</th><th>Class</th><th>Best driver</th><th>Best team</th><th>Best make</th></tr></thead><tbody>${[...past].sort((a, b) => b.year - a.year).map(s => html`<tr><td>${s.year}</td><td>${data.classes.find(c => c.id === s.classId)?.name}</td>
        <td>${s.champion.driverId ? personLink(world, s.champion.driverId) : none}</td><td>${s.champion.orgId ? teamLink(world, s.champion.orgId) : none}</td><td>${data.makes.find(m => m.id === s.champion.makeId)?.name}</td></tr>`)}</tbody></table></section>` : none}
      </div></div>`,
  };
}
function teamsOf({ world }: Page, view: SeriesView, driverId: Id, year: number | undefined, classId: Id): Html[] | string {
  const record = world.history.seasons.find(s => s.seriesId === view.def.id && s.year === year && s.classId === classId);
  const ids = record ? record.seats.filter(s => s.driverIds.includes(driverId)).map(s => s.orgId)
    : Object.values(world.contracts).filter(c => c.personId === driverId && !c.ended && !c.guest && c.from <= world.date.year && c.until >= world.date.year && (c.entryId ? view.entries.some(e => e.id === c.entryId) : c.seriesId === view.def.id)).map(c => c.orgId);
  if (!ids.length && !record) for (const r of Object.values(world.races)) if (r.setup.seriesId === view.def.id)
    ids.push(...r.setup.entries.filter(e => e.driverIds.includes(driverId)).map(e => e.orgId));
  return ids.length ? [...new Set(ids)].map(id => teamLink(world, id)) : '';
}
function rules({ def, state, cycle }: SeriesView) {
  if (!cycle && !state.next) return none;
  const next = state.next && def.cycles.find(c => c.id === state.next!.cycleId);
  return html`<section><h2>Rules</h2><p>${cycle ? html`${cycle.name}: ${plural(cycle.rounds, 'round')} a season. ` : none}${def.factoryTeams ? 'Makers may run their own teams.' : 'Every team is independent, with more or less support from its make.'}</p>
    ${next ? html`<p><strong>${next.name}</strong> arrives in ${state.next!.year}.</p>` : none}${link('calendar', 'See the calendar')}</section>`;
}
