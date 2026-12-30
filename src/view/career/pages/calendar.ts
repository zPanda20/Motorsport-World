// Every series on one calendar, with clashes marked.
import { calendarView, seriesViews, type EventView } from '../../../universe/api.ts';
import { dateText, link } from '../format.ts';
import { html, none } from '../html.ts';
import type { Page } from '../page.ts';

export const crownNames = { 'le-mans': 'Le Mans', 'indy-500': 'Indy 500', monaco: 'Monaco' };

/** One race as a table row: when, what, where, and what it clashes with. */
export function eventLine(e: EventView, all: EventView[], page?: Page) {
  const clash = e.mine ? e.clashes.map(id => all.find(o => o.id === id)).filter(o => o?.mine) : [];
  return html`<tr class="${e.mine && all.some(o => !o.mine) && page?.ui.show && page.ui.show !== 'mine' ? 'mine' : ''}"><td class="when">${dateText({ year: e.year, week: e.week }, false)}</td>
    <td>${link('result/' + e.id, e.name)}${e.crown ? html` <span class="tag crown">Triple Crown</span>` : none}</td>
    <td>${e.series.name}</td><td class="quiet">Round ${e.round}</td><td>${e.track.name === e.name ? '' : e.track.name}</td>
    <td>${clash.length ? html`<span class="tag warn">Clashes with ${clash.map(o => o!.series.short).join(', ')}</span>` : none}</td>
    ${page ? html`<td class="end">${e.status === 'done' ? link('result/' + e.id, 'Result') : e.status === 'cancelled' ? 'Cancelled'
      : e.week > page.world.date.week ? page.advance('Skip to here', { until: 'date', date: { year: e.year, week: e.week } }) : link('race/' + e.id, 'This week')}</td>` : none}</tr>`;
}

export function calendar(page: Page) {
  const { world, data, ui } = page;
  const events = calendarView(world, data);
  const views = seriesViews(world, data).filter(v => events.some(e => e.seriesId === v.def.id));
  const families = [...new Set(views.map(v => v.def.family))];
  const owner = world.player.orgIds.length > 0;
  const show = ui.show ?? (owner ? 'mine' : 'all');
  const shown = events.filter(e => show === 'all' || (show === 'mine' ? e.mine : e.seriesId === show));
  const past = ui.past ? shown : shown.filter(e => e.week >= world.date.week);
  const weeks = Array.from({ length: 52 }, (_, i) => i + 1);
  const months = weeks.map(w => dateText({ year: 2001, week: w }, false).split(' ')[1]).reduce<[string, number][]>((all, m) => { if (all.at(-1)?.[0] === m) all.at(-1)![1]++; else all.push([m, 1]); return all; }, []);
  const next = events.find(e => e.status === 'ahead' && (!owner || e.mine));
  return {
    stage: { kicker: next ? html`Next up: ${link('result/' + next.id, next.name)} on ${dateText({ year: next.year, week: next.week }, false)}` : 'The season is over', title: (events[0]?.year ?? world.date.year) + ' season', map: next?.trackId },
    title: 'Calendar ' + (events[0]?.year ?? world.date.year),
    body: html`<section class="season-map" aria-label="The season at a glance"><table><thead><tr><th></th>${months.map(([m, n]) => html`<th colspan="${n}">${m}</th>`)}</tr></thead><tbody>${families.flatMap(f => views.filter(v => v.def.family === f)).map(v => {
      const own = events.filter(e => e.seriesId === v.def.id);
      return html`<tr><th scope="row"><button class="link" data-set="show=${v.def.id}">${v.def.name}</button></th>${weeks.map(w => {
        const e = own.find(o => o.week === w);
        return html`<td class="${[w === world.date.week ? 'today' : '', e ? 'race' : '', e?.mine ? 'mine' : '', e?.crown ? 'crown' : '', e?.status === 'done' ? 'done' : ''].join(' ')}">${e ? html`<a href="#result/${e.id}" title="${dateText({ year: e.year, week: w }, false)}: ${e.name}, ${e.track.name}"><span class="hide">${e.name}</span></a>` : none}</td>`;
      })}</tr>`;
    })}</tbody></table>
      <p class="key"><i class="race"></i>Race <i class="race mine"></i>You race <i class="race crown"></i>Triple Crown <i class="race done"></i>Done</p></section>
      <p class="tools">${page.select('show', [...(owner ? [['mine', 'My races'] as const] : []), ['all', 'Every series'], ...views.map(v => [v.def.id, v.def.name] as const)], 'Show')}
        <label class="tick"><input type="checkbox" data-ui="past"${ui.past ? html` checked` : none}> Include finished races</label>
        ${page.advance('To the end of the season', { until: 'season-end' })} ${link('settings', 'Choose what stops a skip')}</p>
      ${past.length ? html`<table><thead><tr><th>Date</th><th>Race</th><th>Series</th><th></th><th>Track</th><th></th><th></th></tr></thead><tbody>${past.map(e => eventLine(e, events, page))}</tbody></table>`
        : html`<p class="empty">No races left here this season.</p>`}`,
  };
}
