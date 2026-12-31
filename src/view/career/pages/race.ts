// A race weekend before it runs, and the result after it.
import { calendarView, driversOf, openRace, raceRows } from '../../../universe/api.ts';
import type { Id, RaceRecord, RaceSetup } from '../../../universe/types.ts';
import { qualifyingFormats, qualifyingOf } from '../../../universe/qualifying.ts';
import { canShow, skyOf, takesCalls } from '../../raceScreens.ts';
import { dateText, numberOf, chip, link, personLink, plural, raceTime, teamLink } from '../format.ts';
import { html, none, type Html } from '../html.ts';
import { carPicture } from '../art.ts';
import type { Page, PageView } from '../page.ts';

import { face, roundText } from './home.ts';
import { ordinal } from './team.ts';

const weather = { dry: 'Dry', damp: 'Damp', wet: 'Wet', changing: 'Changing weather' };

export function race(page: Page): PageView {
  const { world, data } = page;
  const events = calendarView(world, data);
  const e = events.find(x => x.id === page.args[0]);
  if (!e) return { title: 'Race', body: html`<p class="empty">This race is not on this season’s calendar.</p>` };
  if (e.status === 'done' || e.status === 'cancelled' || e.week !== world.date.week) return result(page);
  const { setup } = openRace(world, e.id, 'watch');
  const mine = setup.entries.filter(x => world.player.orgIds.includes(x.orgId));
  const show = canShow(e.series, e.track, setup, data), canWatch = show === true, calls = canWatch && mine.length > 0 && takesCalls(e.series);
  const others = events.filter(x => x.id !== e.id && x.mine && x.week === e.week && x.status !== 'done');
  const classes = [...new Set(setup.entries.map(x => x.classId))];
  const look = face(page, e);
  // GT3's success ballast, in kilos per car. Other series don't have it.
  const ballast = setup.rules.ballast as Record<Id, number> | undefined, weighed = Boolean(ballast) && !setup.rules.ballastFree, loads = Object.values(ballast ?? {});
  const length = setup.laps ? plural(setup.laps, 'lap') : setup.minutes ? setup.minutes + ' minutes' : '';
  return {
    title: e.name, ahead: setup,
    stage: {
      big: true, map: e.trackId, colours: look.colours, car: mine[0] ?? look.car,
      kicker: html`${link('standings/' + e.seriesId, roundText(page, e))}${e.track.name === e.name ? '' : ', at ' + e.track.name}${e.crown ? html` <span class="tag crown">Triple Crown</span>` : none}`,
      body: html`<dl class="facts"><div><dt>Distance</dt><dd>${length || 'Set by the series'}</dd></div><div><dt>Track</dt><dd>${e.track.lapKm.toFixed(2)} km ${e.track.kind}</dd></div>
        <div><dt>Weather</dt><dd>${weather[skyOf(e.series, setup)]}${setup.night ? ', into the night' : ''}</dd></div><div><dt>Cars</dt><dd>${setup.entries.length}</dd></div>${ballast ? html`<div><dt>Success ballast</dt><dd>${!weighed ? 'None at a crown jewel' : loads.length ? plural(loads.length, 'car') + ', up to ' + Math.max(...loads) + ' kg' : 'Nobody yet'}</dd></div>` : none}</dl>`,
    },
    body: html`<section class="choices">
        ${calls ? html`<div>${page.race('Make the calls', e.id, 'calls', { main: true })}<p>You decide when your cars stop and how hard they push. Your staff handle what you leave.</p></div>` : none}
        ${canWatch ? html`<div>${page.race('Watch', e.id, 'watch', { main: !calls })}<p>${mine.length ? 'Sit back as a spectator. Your staff make every call.' : 'See the race as it happens.'}</p></div>` : none}
        <div>${page.race(mine.length ? 'Let your staff run it' : 'See the result', e.id, 'staff', { main: !canWatch })}<p>Straight to the result.${canWatch ? '' : ' ' + show}</p></div>
      </section>
      ${others.length ? html`<p class="notice">You also race in ${others.map((o, i) => html`${i ? ' and ' : ''}${link('race/' + o.id, o.name)}`)} this week. You can watch one after the other.</p>` : none}
      ${qualifying(page, setup)}
      ${classes.map(c => html`<section><h2>${classes.length > 1 ? data.classes.find(x => x.id === c)?.name : 'Entries'}</h2><table><thead><tr><th class="num">No.</th><th>Team</th>${weighed ? html`<th class="num">Ballast</th>` : none}<th>${data.classes.find(x => x.id === c)!.driversPerCar > 1 ? 'Drivers' : 'Driver'}</th><th>Make</th><th></th></tr></thead>
        <tbody>${setup.entries.filter(x => x.classId === c).sort((a, b) => Number(b.player ?? 0) - Number(a.player ?? 0) || (ballast?.[b.entryId] ?? 0) - (ballast?.[a.entryId] ?? 0)).map(x => html`<tr class="${x.player ? 'mine' : ''}"><td class="pos">${x.number}</td><td>${teamLink(world, x.orgId)}</td>${weighed ? html`<td class="num">${ballast![x.entryId] ? ballast![x.entryId] + ' kg' : ''}</td>` : none}
        <td>${names(page, x.driverIds)}</td><td>${data.makes.find(m => m.id === x.makeId)?.name}</td><td class="ride">${carPicture(world, x, 'side')}</td></tr>`)}</tbody></table></section>`)}`,
  };
}
/** How the grid was set: every part of qualifying, the last one first and open. */
export function qualifying(page: Page, setup: RaceSetup, links = true): Html {
  const { world, data } = page, q = qualifyingOf(setup, data);
  if (!q) return none;
  const entry = (id: Id) => setup.entries.find(x => x.entryId === id)!;
  const many = q.classes.length > 1;
  return html`<section><h2>Qualifying</h2><p class="quiet">${qualifyingFormats[q.format]}.</p>
    ${q.classes.map(c => { const last = c.stages.length - 1; return [...c.stages].reverse().map((stage, n) => { const best = stage.rows[0]?.ms, at = last - n;
      // The grid place is only known from the last part, and from the laps of those who went no further.
      return html`<details${n === 0 ? html` open` : none}><summary>${many ? data.classes.find(x => x.id === c.classId)?.name + ': ' : ''}${stage.name}</summary>
      <table><thead><tr><th class="num">${stage.duels ? '' : 'Pos.'}</th><th class="num">No.</th><th>Driver</th><th>Team</th><th class="num">Lap</th><th class="num">${stage.duels ? '' : 'Gap'}</th><th>${at < last ? 'Goes on' : ''}</th></tr></thead>
      <tbody>${stage.rows.map((row, i) => { const x = entry(row.entryId); return html`<tr class="${x.player ? 'mine' : ''}"><td class="pos">${stage.duels ? '' : i + 1}</td><td class="num">${x.number}</td><td>${links ? names(page, x.driverIds.slice(0, 1)) : x.drivers[0]?.name}</td><td>${links && world.orgs[x.orgId] ? teamLink(world, x.orgId) : html`${chip(x.team.colours)}${x.team.name}`}</td>
        <td class="num">${row.ms === null ? html`<span class="quiet">No time</span>` : raceTime(row.ms)}</td><td class="num">${stage.duels || row.ms === null || best == null || i === 0 ? '' : '+' + ((row.ms - best) / 1000).toFixed(3)}</td><td>${row.through ? (stage.duels ? 'Won' : 'Yes') : ''}</td></tr>`; })}</tbody></table></details>`; }); })}
  </section>`;
}

const names = ({ world }: Page, ids: Id[]) => ids.length ? ids.map((id, i) => html`${i ? ', ' : ''}${personLink(world, id)}`) : html`<span class="quiet">No driver</span>`;

function recordOf({ world }: Page, eventId: Id): RaceRecord | undefined {
  const setups = [...Object.values(world.races), ...Object.values(world.history.races)].filter(r => r.setup.eventId === eventId);
  return setups.find(r => r.setup.session === 'race') ?? setups.at(-1);
}

export function result(page: Page): PageView {
  const { world, data, ui } = page;
  const events = calendarView(world, data);
  const id = page.args[0], e = events.find(x => x.id === id), record = recordOf(page, id);
  if (!record) return e ? {
    title: e.name,
    stage: { big: true, map: e.trackId, colours: face(page, e).colours, car: face(page, e).car,
      kicker: html`${dateText({ year: e.year, week: e.week }, false)}. ${link('standings/' + e.seriesId, roundText(page, e))}${e.track.name === e.name ? '' : ', at ' + e.track.name}` },
    body: html`${e.week === world.date.week && e.status !== 'cancelled' && e.year === world.date.year ? html`<p>${link('race/' + e.id, 'Go to the race weekend')}</p>` : e.status === 'cancelled' ? html`<p>Cancelled.</p>`
        : html`<p>${page.advance('Skip to this race', { until: 'date', date: { year: e.year, week: e.week } }, { main: true })}</p>
        <section><h2>Expected to race</h2><table><tbody>${Object.values(world.entries).filter(x => world.series[e.seriesId]?.entryIds.includes(x.id)).map(x => html`<tr><td class="num">${numberOf(page, x)}</td><td>${teamLink(world, x.orgId)}</td><td>${names(page, driversOf(world, x.id).map(p => p.id))}</td></tr>`)}</tbody></table></section>`}`,
  } : old(page, id);
  const { setup, result: r } = record;
  const def = data.series.find(s => s.id === setup.seriesId)!;
  const track = data.tracks.find(t => t.id === setup.trackId);
  const classes = [...new Set(setup.entries.map(x => x.classId))];
  const chosen = classes.includes(ui.class) ? ui.class : '';
  const rows = r.rows.filter(x => !chosen || x.classId === chosen);
  const winner = rows[0];
  const entry = (eid: Id) => setup.entries.find(x => x.entryId === eid)!;
  const won = entry(winner.entryId), ours = rows.filter(x => world.player.orgIds.includes(entry(x.entryId).orgId)).slice(0, 4);
  // A rallycross event is many short races, so laps and gaps only say something about the final.
  const rally = track?.kind === 'rallycross', final = rally ? 13 : Infinity;
  const gap = (row: typeof winner): Html | string => row.status === 'finished' && rows.indexOf(row) >= final ? '' : row.status === 'finished'
    ? row === winner && row.timeMs !== null ? raceTime(row.timeMs) : !rally && row.laps < winner.laps ? '+' + plural(winner.laps - row.laps, 'lap')
      : row.timeMs !== null && winner.timeMs !== null ? '+' + raceTime(row.timeMs - winner.timeMs) : ''
    : html`<span class="quiet">${{ retired: 'Out', dsq: 'Disqualified', dns: 'Did not start', dnq: 'Did not qualify' }[row.status]}${row.reason ? ': ' + row.reason : ''}</span>`;
  return {
    title: e?.name ?? track?.name ?? 'Result',
    stage: {
      big: true, ...(e?.crown ? { trophy: e.crown } : { map: setup.trackId }), colours: won.team.colours, car: won,
      title: winner.driverIds.length === 1 ? surname(world.people[winner.driverIds[0]]?.name ?? won.drivers[0]?.name ?? won.team.name) + ' wins' : won.team.name + ' win',
      kicker: html`${e?.name ?? track?.name}, ${setup.year}. ${link('standings/' + def.id, def.name)}${chosen ? ', ' + data.classes.find(c => c.id === chosen)?.name : ''}. ${{ quick: '', engine: '', watched: 'You watched this one.', played: 'You made the calls.' }[r.source]}`,
      body: html`<p>${winner.driverIds.length > 1 ? names(page, winner.driverIds) : teamLink(world, won.orgId)}</p>`,
    },
    body: html`${ours.length ? html`<section class="mine-tile"><h2>Your race</h2>${ours.map(row => { const x = entry(row.entryId), at = chosen || classes.length > 1 ? row.classPosition : row.position;
      return html`<article><span class="place">${row.status === 'finished' ? html`${at}<small>${ordinal(at).slice(String(at).length)}</small>` : 'Out'}</span><div>${names(page, row.driverIds)}<br><span class="quiet">No. ${x.number}${!rally && row.grid ? ', started ' + ordinal(row.grid) : ''}</span></div>${carPicture(world, x, 'side')}</article>`; })}</section>` : none}
      ${classes.length > 1 ? html`<p class="tools">${page.select('class', [['', 'Every class'], ...classes.map(c => [c, data.classes.find(x => x.id === c)?.name ?? c] as const)], 'Class')}</p>` : none}
      <div class="board"><div class="wide"><table><thead><tr><th class="num">Pos.</th><th class="num">No.</th><th></th><th>Drivers</th><th>Team</th><th>Make</th>${classes.length > 1 ? html`<th>Class</th>` : none}${rally ? none : html`<th class="num">Grid</th><th class="num">Laps</th><th class="num">Stops</th>`}<th class="num">${rally ? 'Final' : 'Time'}</th></tr></thead>
      <tbody>${rows.map(row => { const x = entry(row.entryId); return html`<tr class="${world.player.orgIds.includes(x.orgId) ? 'mine' : ''}"><td class="pos">${chosen ? row.classPosition : row.position}</td><td class="num">${x.number}</td><td class="ride">${carPicture(world, x, 'side')}</td><td>${names(page, row.driverIds)}</td>
        <td>${world.orgs[x.orgId] ? teamLink(world, x.orgId) : html`${chip(x.team.colours)}${x.team.name}`}</td><td>${data.makes.find(m => m.id === x.makeId)?.name}</td>${classes.length > 1 ? html`<td>${data.classes.find(c => c.id === row.classId)?.name} ${row.classPosition}</td>` : none}
        ${rally ? none : html`<td class="num">${row.grid ?? ''}</td><td class="num">${row.laps}</td><td class="num">${row.stops ?? ''}</td>`}<td class="num">${gap(row)}</td></tr>`; })}</tbody></table></div>
      <aside><section><h2>In short</h2><dl class="pairs">${r.pole ? html`<dt>Pole</dt><dd>${names(page, entry(r.pole).driverIds.slice(0, 1))}</dd>` : none}
        ${r.fastestLap ? html`<dt>Fastest lap</dt><dd>${personLink(world, r.fastestLap.driverId)}, ${raceTime(r.fastestLap.ms)}</dd>` : none}</dl></section>
        ${r.incidents.length ? html`<section><h2>What happened</h2><ol class="news">${[...r.incidents].sort((a, b) => (a.lap ?? 0) - (b.lap ?? 0)).map(i => html`<li>${i.lap ? 'Lap ' + i.lap + ': ' : ''}${{ crash: 'Crash', 'big-crash': 'Huge crash', injury: 'Injury', 'safety-car': 'Safety car', 'red-flag': 'Red flag', failure: 'Mechanical failure' }[i.kind]}${i.personId ? html`, ${personLink(world, i.personId)}` : i.entryIds.length ? html`, ${i.entryIds.slice(0, 4).map((x, n) => html`${n ? ', ' : ''}no. ${entry(x)?.number}`)}` : none}${i.weeksOut ? ', out for ' + plural(i.weeksOut, 'week') : ''}</li>`)}</ol></section>` : none}
        <p>${page.advance('Next event', { until: 'next-event' })}</p></aside></div>`,
  };
}

const surname = (name: string) => name.split(' ').slice(1).join(' ') || name;

/** Races of past seasons are kept as rows only. */
function old(page: Page, id: Id): PageView {
  const { world, data } = page;
  const rows = raceRows(world, id);
  if (!rows?.length) return { title: 'Result', body: html`<p class="empty">The details of this race were not kept. Its points are in the standings of that season.</p>` };
  const classes = new Set(rows.map(r => r.classId));
  return {
    title: 'Result',
    body: html`<p class="lead">From an earlier season, so only the order is kept.</p><table><thead><tr><th class="num">Pos.</th><th>Drivers</th><th>Team</th>${classes.size > 1 ? html`<th>Class</th>` : none}<th class="num">Laps</th></tr></thead><tbody>${rows.map(r => html`<tr><td class="num">${r.position}</td><td>${names(page, r.driverIds)}</td>
      <td>${teamLink(world, world.entries[r.entryId]?.orgId ?? r.entryId.split('/')[0])}</td>${classes.size > 1 ? html`<td>${data.classes.find(c => c.id === r.classId)?.name} ${r.classPosition}</td>` : none}<td class="num">${r.laps}</td></tr>`)}</tbody></table>`,
  };
}
