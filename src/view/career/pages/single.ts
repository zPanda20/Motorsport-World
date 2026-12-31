// One race outside a career (#single): pick a series, its cars, a track and the weather, and watch it.
import { data, singleRace } from '../../../universe/api.ts';
import type { RaceSetup, RaceTicket, World } from '../../../universe/types.ts';
import { isFormat, qualifyingFormats } from '../../../universe/qualifying.ts';
import { canShow, skyOf } from '../../raceScreens.ts';
import { carPicture } from '../art.ts';
import { chip, regionNames } from '../format.ts';
import { Html, html, none } from '../html.ts';
import type { Page, PageView, Ui } from '../page.ts';
import { seatOf } from '../stage.ts';
import { qualifying, result } from './race.ts';

export type Single = { world: World; ticket: RaceTicket };
type Options = (readonly [value: string, label: string])[];
const skies: Record<RaceSetup['weather'], string> = { dry: 'Dry', damp: 'Damp', wet: 'Wet', changing: 'Changing' };
const lengths: Options = [['1', 'As in a season'], ['0.5', 'Half as long'], ['2', 'Twice as long']];
const series = data.series.filter(s => !s.resultsOnly && !s.qualifies);

let last: { key: string; made: Single } | undefined;
function make(...given: Parameters<typeof singleRace>) {
  const key = JSON.stringify(given[0]);
  if (last?.key !== key) last = { key, made: singleRace(...given) };
  return last.made;
}

/** What the fields say, each one kept to what the ones before it allow. */
export function setUp(ui: Ui) {
  ui.world ??= String(Math.floor(Math.random() * 1e6));
  const fit = (name: string, options: Options) => { if (!options.some(([v]) => v === ui[name])) ui[name] = options[0][0]; return options; };
  fit('series', series.map(s => [s.id, s.name] as const));
  const def = series.find(s => s.id === ui.series)!;
  const cars = fit('cars', def.cycles.map(c => [c.id, c.name] as const));
  const base = { seed: Number(ui.world), seriesId: def.id, cycleId: ui.cars };
  // Every track the series' race screen can show, not only those of its calendar.
  const own = def.screen !== 'viewer' && def.screen !== 'stock';
  const sample = make({ ...base, trackId: def.pool[0] }).ticket.setup;
  const at = (trackId: string, weather: RaceSetup['weather']) => ({ ...sample, trackId, weather });
  const tracks = data.tracks.filter(t => (!own || t.source?.catalogue === def.screen) && canShow(def, t, at(t.id, 'dry'), data) === true);
  const jewels = (def.jewels ?? []).filter(j => tracks.some(t => t.id === j.trackId) && j.name !== tracks.find(t => t.id === j.trackId)!.name);
  const places = fit('track', [...jewels.map(j => ['*' + j.trackId, j.name] as const), ...tracks.map(t => [t.id, t.name] as const).sort((a, b) => a[1].localeCompare(b[1]))]);
  const jewel = ui.track.startsWith('*'), trackId = ui.track.replace('*', ''), track = tracks.find(t => t.id === trackId)!;
  const sky = fit('weather', (Object.keys(skies) as RaceSetup['weather'][]).filter(w => canShow(def, track, at(trackId, w), data) === true && skyOf(def, at(trackId, w)) === w).map(w => [w, skies[w]] as const));
  const distance = own ? [] : fit('length', lengths);
  // Series that set their own grid (VoltX, RallyX) have no choice of format.
  const formats = sample.rules.qualifying ? fit('qualifying', [['', 'As the series does it'], ...Object.entries(qualifyingFormats)]) : [];
  const made = make({ ...base, trackId, jewel, weather: ui.weather as RaceSetup['weather'], ...(own ? {} : { length: Number(ui.length) }), ...(formats.length && isFormat(ui.qualifying) ? { qualifying: ui.qualifying } : {}) });
  return { def, track, tracks, jewels, cars, places, sky, distance, formats, made };
}

export function single(page: Page, ui: Ui, watch: (label: string, made: Single) => Html, done?: Single): PageView {
  if (done) return after(page, ui, watch);
  const { def, track, jewels, tracks, cars, sky, distance, formats, made } = setUp(ui);
  const { world, ticket: { setup } } = made, event = world.calendar[0];
  const field = (name: string, label: string, options: Options | Html) => html`<label>${label} <select data-ui="${name}">${Array.isArray(options) ? options.map(o => option(name, o)) : options}</select></label>`;
  const option = (name: string, [value, label]: Options[number]) => html`<option value="${value}"${ui[name] === value ? html` selected` : none}>${label}</option>`;
  const best = Object.values(world.entries).filter(e => e.seriesId === def.id).map(e => world.orgs[e.orgId]).sort((a, b) => b.reputation - a.reputation).find(o => seatOf(world, o.id, def.id));
  const classes = [...new Set(setup.entries.map(x => x.classId))];
  return {
    title: 'One race',
    stage: {
      big: true, title: event.name, map: track.id, ...(best ? { colours: best.colours, car: seatOf(world, best.id, def.id) } : {}),
      kicker: html`One race. ${def.name}, ${setup.year}${track.name === event.name ? '' : ', at ' + track.name}`,
      body: html`<div class="do">${watch('Watch the race', made)}</div>`,
    },
    body: html`<section class="setup"><h2>Your race</h2><div class="fields">${field('series', 'Series', series.map(s => [s.id, s.name] as const))}
        ${cars.length > 1 ? field('cars', 'Cars', cars) : none}
        ${field('track', 'Track', html`${jewels.length ? html`<optgroup label="Big races">${jewels.map(j => option('track', ['*' + j.trackId, j.name]))}</optgroup>` : none}${(Object.keys(regionNames) as (keyof typeof regionNames)[]).map(r => { const here = tracks.filter(t => t.region === r).sort((a, b) => a.name.localeCompare(b.name)); return here.length ? html`<optgroup label="${regionNames[r]}">${here.map(t => option('track', [t.id, t.name]))}</optgroup>` : none; })}`)}
        ${field('weather', 'Weather', sky)}${distance.length ? field('length', 'Distance', distance) : none}${formats.length ? field('qualifying', 'Qualifying', formats) : none}</div>
        <p class="quiet">${sky.length === 1 ? 'This race waits for a dry track. ' : ''}You only watch, and nothing is saved.</p></section>
      ${qualifying({ ...page, world }, setup, false)}
      ${classes.map(c => html`<section><h2>${classes.length > 1 ? data.classes.find(x => x.id === c)?.name : 'Who races'}</h2><table><thead><tr><th class="num">No.</th><th>Team</th><th>Drivers</th><th>Make</th><th></th></tr></thead>
        <tbody>${setup.entries.filter(x => x.classId === c).map(x => html`<tr><td class="pos">${x.number}</td><td>${chip(x.team.colours)}${x.team.name}</td><td>${x.drivers.map(d => d.name).join(', ')}</td><td>${data.makes.find(m => m.id === x.makeId)?.name}</td><td class="ride">${carPicture(world, x, 'side')}</td></tr>`)}</tbody></table></section>`)}`,
  };
}

/** The result, as in a career, but its names lead nowhere: this world has no other pages. */
function after(page: Page, ui: Ui, watch: (label: string, made: Single) => Html): PageView {
  const view = result({ ...page, args: [page.world.calendar[0].id], ui, advance: () => none, race: () => none });
  const plain = (h: Html | string | undefined) => h instanceof Html ? new Html(h.text.replace(/<a\b[^>]*>|<\/a>/g, '')) : h;
  return { ...view, stage: { ...view.stage, kicker: plain(view.stage?.kicker), body: html`${plain(view.stage?.body) ?? none}<div class="do">${watch('Race again', setUp(ui).made)} <button data-set="done=">Another race</button></div>` }, body: plain(view.body) as Html };
}
