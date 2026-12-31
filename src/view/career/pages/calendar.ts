// Every series on one calendar, with clashes marked.
import { calendarView, seriesViews, type EventView } from '../../../universe/api.ts';
import { dateText, link, plural } from '../format.ts';
import { html, none } from '../html.ts';
import type { Page } from '../page.ts';
import { trackMap } from '../art.ts';
import { watchDecision } from '../owner.ts';

export const crownNames = { 'le-mans': 'Le Mans', 'indy-500': 'Indy 500', monaco: 'Monaco' };

/** The square of a race: silver, gold for the Triple Crown, the team's colour for the player's own, with its track on top. */
const look = (e: EventView, page: Page) => [e.mine ? 'mine' : '', e.crown ? 'crown' : '', e.status === 'done' ? 'done' : '', chooses(page) && !e.watch && e.status !== 'done' ? 'left' : ''].join(' ');
/** A spectator picks the races to watch. The player's own races always wait for them. */
const chooses = ({ world }: Page) => world.player.mode === 'spectator';
const canPick = (e: EventView, page: Page) => !e.series.resultsOnly && !e.mine && (e.status === 'ahead' || e.status === 'open' && e.week >= page.world.date.week);

/** One race as a table row: when, what, where, and what it clashes with. */
export function eventLine(e: EventView, all: EventView[], page?: Page) {
  const clash = e.mine ? e.clashes.map(id => all.find(o => o.id === id)).filter(o => o?.mine) : [];
  return html`<tr class="${e.mine && all.some(o => !o.mine) && page?.ui.show && page.ui.show !== 'mine' ? 'mine' : ''}"><td class="when">${dateText({ year: e.year, week: e.week }, false)}</td>
    ${page ? html`<td class="spot"><a class="${look(e, page)}" href="#result/${e.id}" tabindex="-1" aria-hidden="true">${trackMap(e.trackId, { tight: true })}</a></td>` : none}<td>${link('result/' + e.id, e.name)}${e.crown ? html` <span class="tag crown">Triple Crown</span>` : none}</td>
    <td>${e.series.name}</td><td class="quiet">Round ${e.round}</td><td>${e.track.name === e.name ? '' : e.track.name}</td>
    <td>${clash.length ? html`<span class="tag warn">Clashes with ${clash.map(o => o!.series.short).join(', ')}</span>` : none}</td>
    ${page ? html`<td>${canPick(e, page) ? page.toggle('Watch', e.watch, watchDecision({ eventId: e.id, on: !e.watch }), { className: 'pick-race', title: e.watch ? 'Time stops here, so that you can watch' : 'Only the result' }) : none}</td><td class="end">${e.status === 'done' ? link('result/' + e.id, 'Result') : e.status === 'cancelled' ? 'Cancelled'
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
  const next = events.find(e => e.status === 'ahead' && (owner ? e.mine : e.watch));
  const chosen = events.filter(e => e.watch && canPick(e, page)).length;
  return {
    stage: { kicker: next ? html`Next up: ${link('result/' + next.id, next.name)} on ${dateText({ year: next.year, week: next.week }, false)}` : events.some(e => e.status === 'ahead') ? 'No race picked to watch' : 'The season is over', title: (events[0]?.year ?? world.date.year) + ' season' },
    title: 'Calendar ' + (events[0]?.year ?? world.date.year),
    body: html`${chooses(page) ? html`<p class="tools watching"><strong>${chosen ? 'You watch ' + plural(chosen, 'race') : 'You watch no races'}</strong>
        ${page.toggle('Every race', false, watchDecision({ all: 'every' }))} ${page.toggle('Triple Crown only', false, watchDecision({ all: 'crown' }))} ${page.toggle('None', false, watchDecision({ all: 'none' }))}
        <span class="quiet">Tap a square to pick a race or leave it out. Time stops only for the races you pick, and the others give you their results.</span></p>` : none}
      <section class="season-map" aria-label="The season at a glance"><div class="wider"><table><thead><tr><th></th>${months.map(([m, n]) => html`<th colspan="${n}">${m}</th>`)}</tr></thead><tbody>${families.flatMap(f => views.filter(v => v.def.family === f)).map(v => {
      const own = events.filter(e => e.seriesId === v.def.id);
      const open = own.filter(e => canPick(e, page)), all = open.every(e => e.watch);
      return html`<tr><th scope="row"><div>${chooses(page) && open.length ? page.toggle(html`<span class="hide">Watch all of ${v.def.name}</span>`, all, watchDecision({ seriesId: v.def.id, on: !all }), { className: 'box' + (!all && open.some(e => e.watch) ? ' some' : ''), title: all ? 'Leave out the whole series' : 'Watch the whole series' }) : none}<button class="link" data-set="show=${v.def.id}">${v.def.name}</button></div></th>${weeks.map(w => {
        const e = own.find(o => o.week === w);
        return html`<td class="${[w === world.date.week ? 'today' : '', e ? 'race' : ''].join(' ')}">${e ? square(e, own, dateText({ year: e.year, week: w }, false) + ': ' + e.name + (e.track.name === e.name ? '' : ', ' + e.track.name)) : none}</td>`;
      })}</tr>`;
    })}</tbody></table></div>
      <p class="key"><i class="race"></i>Race ${owner ? html`<i class="race mine"></i>You race ` : none}<i class="race crown"></i>Triple Crown <i class="race done"></i>Done ${chooses(page) ? html`<i class="race left"></i>Result only` : none}</p></section>
      <p class="tools">${page.select('show', [...(owner ? [['mine', 'My races'] as const] : []), ['all', 'Every series'], ...views.map(v => [v.def.id, v.def.name] as const)], 'Show')}
        <label class="tick"><input type="checkbox" data-ui="past"${ui.past ? html` checked` : none}> Include finished races</label>
        ${page.advance('To the end of the season', { until: 'season-end' })} ${link('settings', 'Choose what stops a skip')} ${link('single', 'Watch one race outside this career')}</p>
      ${past.length ? html`<table><thead><tr><th>Date</th><th></th><th>Race</th><th>Series</th><th></th><th>Track</th><th></th><th></th><th></th></tr></thead><tbody>${past.map(e => eventLine(e, events, page))}</tbody></table>`
        : html`<p class="empty">No races left here this season.</p>`}`,
  };
  function square(e: EventView, own: EventView[], title: string) {
    // A race with free weeks beside it gets a wider square, and so a bigger track.
    const wide = own.some(o => Math.abs(o.week - e.week) === 1) || e.week === 52 ? '' : ' wide';
    const inside = html`${trackMap(e.trackId, { tight: true })}<span class="hide">${e.name}</span>`;
    return chooses(page) && canPick(e, page) ? page.toggle(inside, e.watch, watchDecision({ eventId: e.id, on: !e.watch }), { className: 'square ' + look(e, page) + wide, title: title + (e.watch ? '. You watch it' : '. Result only') })
      : html`<a class="square ${look(e, page)}${wide}" href="#result/${e.id}" title="${title}">${inside}</a>`;
  }
}
