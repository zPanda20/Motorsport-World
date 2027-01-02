// The saves, and the form for a new career.
import { data, newWorld, seriesViews } from '../../../universe/api.ts';
import type { NewCareer } from '../../../universe/api.ts';
import { firstSeries, teamsForSale } from '../../../universe/owner/views.ts';
import type { Id, World } from '../../../universe/types.ts';
import type { SaveStore } from '../../../storage/careers.ts';
import { chip, dateText, money, regionNames } from '../format.ts';
import { html, none } from '../html.ts';
import { offline, version } from './offline.ts';
import { tint } from '../art.ts';
import { drawStage, PLAIN, poster, seatOf } from '../stage.ts';
import type { Ui } from '../page.ts';

type Start = { host: HTMLElement; store: SaveStore; ui: Ui; open(id: string, world: World): Promise<void>; fail(error: unknown): void };
const YEARS = [2000, 2015];                               // 2015 is the first in which RallyX and VoltX have always opened
let preview: { key: string; world: World } | undefined;

/** The world as it is on day one, so the teams on offer are the real ones of this save. */
function peek(seed: number, start: number) {
  const key = seed + '/' + start;
  if (preview?.key !== key) preview = { key, world: newWorld({ seed, name: '', mode: 'owner', start }) };
  return preview.world;
}

export async function startPage({ host, store, ui, open, fail }: Start) {
  const saves = (await store.list()).sort((a, b) => b.saved.localeCompare(a.saved));
  ui.seed ??= String(Math.floor(Math.random() * 1e6));
  ui.mode ??= 'buy';
  ui.start ??= String(YEARS[0]);
  let drawing = false;                                    // a field that is taken away fires one last change
  const draw = () => {
    if (drawing) return;
    drawing = true;
    try { paint(); } finally { drawing = false; }
  };
  const paint = () => {
    if (['#single', '#playlist'].includes(location.hash)) return;                // the player went on while the saves were read
    const seed = Number(ui.seed) || 0;
    const world = peek(seed, Number(ui.start));
    const views = seriesViews(world, data).filter(v => v.open && v.def.ownable);
    const teams = [...new Set(views.flatMap(v => v.entries.map(e => e.orgId)))].map(id => world.orgs[id])
      .filter(o => o.kind === 'team').sort((a, b) => a.name.localeCompare(b.name));
    const sale = new Map(teamsForSale(world, data).map(t => [t.orgId, t]));
    const where = (id: Id) => views.filter(v => v.entries.some(e => e.orgId === id));
    const series = ui.series ? views.find(v => v.def.id === ui.series) : undefined;
    const shown = teams.filter(t => (!sale.size || sale.has(t.id)) && (!series || where(t.id).includes(series)));
    if (!shown.some(t => t.id === ui.team)) ui.team = shown[0]?.id ?? '';
    const radio = (value: string, name: string, text: string) => html`<label class="choice"><input type="radio" name="mode" data-start="mode" value="${value}"${ui.mode === value ? html` checked` : none}>
      <strong>${name}</strong><span>${text}</span></label>`;
    // The team that is picked stands on the poster.
    const pick = ui.mode === 'buy' ? world.orgs[ui.team] : undefined;
    const fresh = [ui['colour-1'] ?? '#1d4f91', ui['colour-2'] ?? '#f2c230'] as [string, string];
    const face = pick ?? teams.filter(t => seatOf(world, t.id)).sort((a, b) => b.reputation - a.reputation)[0];
    const car = face && seatOf(world, face.id, pick && series?.def.id) || face && seatOf(world, face.id);
    const scrolled = host.querySelector('.scroll')?.scrollTop ?? 0;
    host.style.cssText = '';
    host.innerHTML = String(html`${drawStage(world, 'Motorsport World', { big: true, title: pick ? pick.name : 'Motorsport World', colours: pick?.colours ?? (ui.mode === 'found' ? fresh : PLAIN), logo: pick?.id,
        car: car && ui.mode === 'found' ? { ...car, orgId: '', team: { name: '', colours: fresh } } : car,
        kicker: pick ? 'Motorsport World. You take over' : 'You start in ' + world.start,
        body: pick ? html`<dl class="facts"><div><dt>Money</dt><dd>${money(pick.money)}</dd></div><div><dt>Races in</dt><dd>${where(pick.id).map(v => v.def.short).join(', ')}</dd></div><div><dt>Difficulty</dt><dd>${({ easy: 'Easy', medium: 'Medium', hard: 'Hard', '': '–' })[sale.get(pick.id)?.difficulty ?? '']}</dd></div></dl>` : none })}<div class="content start">${version}
      ${saves.length ? html`<section><h2>Your careers</h2><table class="list"><tbody>${saves.map(s => html`<tr>
        <td><button class="link" data-open="${s.id}">${s.name}</button></td><td>${dateText(s)}</td>
        <td class="quiet">Saved ${new Date(s.saved).toLocaleString()}</td>
        <td class="end"><button data-export="${s.id}">Export</button> <button data-remove="${s.id}">${ui.remove === s.id ? 'Delete for good' : 'Delete'}</button></td></tr>`)}</tbody></table></section>` : none}
      <section class="tile alone"><h2>Watch one race</h2><p>Any series, its cars of any era, any track, in the weather you like. No career needed.</p><p><a class="go" href="#single">Set up a race</a></p></section>
      <section class="tile alone"><h2>The playlist</h2><p>A short race on every track, every class in turn. Talk and draw while you watch, and keep your notes.</p><p><a class="go" href="#playlist">Open the playlist</a></p></section>
      ${offline}
      <section><h2>New career</h2><form>
        <div class="fields"><label>Your name <input data-start="name" value="${ui.name ?? ''}" maxlength="40" required autocomplete="off"></label>
        <label>Difficulty <select data-start="difficulty">${(['easy', 'medium', 'hard'] as const).map(d => html`<option value="${d}"${(ui.difficulty ?? 'medium') === d ? html` selected` : none}>${d[0].toUpperCase() + d.slice(1)}</option>`)}</select></label>
        <label>First season <select data-start="start">${YEARS.map(y => html`<option value="${y}"${ui.start === String(y) ? html` selected` : none}>${y}</option>`)}</select></label>
        <label>World number <input data-start="seed" value="${ui.seed}" inputmode="numeric" pattern="[0-9]+" required title="The same number gives the same world"></label></div>
        <p class="quiet">GP1, R500, stock car, GT3, RallyX and VoltX races can be watched. The last three are running in 2015. In a career from 2000 they open between 2010 and 2014.</p>
        <fieldset><legend>You start in ${world.start} as</legend>
          ${radio('buy', 'Owner of a team that exists', 'Take over its cars, people and contracts.')}
          ${radio('found', 'Owner of a new team', 'Pick the name, colours and first series.')}
          ${radio('watch', 'Spectator', 'Nothing to run. The world goes on by itself.')}</fieldset>
        ${ui.mode === 'buy' ? html`<div class="fields"><label>Show teams from <select data-start="series"><option value="">Every series</option>${views.map(v =>
          html`<option value="${v.def.id}"${v.def.id === ui.series ? html` selected` : none}>${v.def.name}</option>`)}</select></label></div>
          <div class="board"><div class="scroll"><table class="list pickable"><thead><tr><th>Team</th><th>Home</th><th>Races in</th><th class="num">Cars</th><th class="num">Money</th><th>Difficulty</th><th></th></tr></thead><tbody>${shown.map(t => html`<tr${t.id === ui.team ? html` class="chosen"` : none}>
          <td><label><input type="radio" name="team" data-start="team" value="${t.id}"${t.id === ui.team ? html` checked` : none}> ${chip(t.colours)}${t.name}</label></td><td>${regionNames[t.region]}</td>
          <td>${where(t.id).map(v => v.def.name).join(', ')}</td><td class="num">${where(t.id).flatMap(v => v.entries).filter(e => e.orgId === t.id).length}</td>
          <td class="num">${money(t.money)}</td><td>${({ easy: 'Easy', medium: 'Medium', hard: 'Hard', '': '' })[sale.get(t.id)?.difficulty ?? '']}</td><td class="quiet">${sale.get(t.id)?.blocked ?? sale.get(t.id)?.why ?? ''}</td></tr>`)}</tbody></table></div>${pick ? poster(world, { title: pick.name, className: 'pick-poster', colours: pick.colours, car, kicker: sale.get(pick.id)?.why ?? where(pick.id).map(v => v.def.name).join(', '), foot: money(pick.money) + ' in the bank' }) : none}</div>` : none}
        ${ui.mode === 'found' ? html`<div class="fields"><label>Team name <input data-start="team-name" value="${ui['team-name'] ?? ''}" maxlength="40" required autocomplete="off"></label>
          <label>Short name <input data-start="short" value="${ui.short ?? ''}" maxlength="12" required autocomplete="off"></label>
          <label>First colour <input type="color" data-start="colour-1" value="${ui['colour-1'] ?? '#1d4f91'}"></label>
          <label>Second colour <input type="color" data-start="colour-2" value="${ui['colour-2'] ?? '#f2c230'}"></label>
          <label>Home <select data-start="region">${Object.entries(regionNames).map(([id, name]) => html`<option value="${id}"${id === (ui.region ?? 'europe') ? html` selected` : none}>${name}</option>`)}</select></label>
          <label>First series <select data-start="first">${firstSeries(world, data, (ui.region ?? 'europe') as 'europe').map(def => html`<option value="${def.id}"${def.id === ui.first ? html` selected` : none}>${def.name}</option>`)}</select></label></div>` : none}
        <p class="launch"><button class="main" type="submit">Start career</button> <label class="file">Import a save <input type="file" accept=".json,application/json" data-import></label></p>
        <p class="problem" role="alert"></p></form></section></div>`);
    tint(host);
    const list = host.querySelector('.scroll');
    if (list) list.scrollTop = scrolled;
  };
  const problem = (error: unknown) => { host.querySelector('.problem')!.textContent = error instanceof Error ? error.message : String(error); console.error(error); };
  draw();
  host.oninput = e => {
    const f = e.target as HTMLInputElement;
    const key = f.dataset?.start;
    if (!key) return;
    ui[key] = f.value;
    if (key === 'mode' || key === 'start' || key === 'series' || key === 'team' || key === 'region') draw();

  };
  host.onchange = e => {
    const f = e.target as HTMLInputElement;
    if (f.type === 'color') draw();
    if (f.dataset?.start === 'seed') setTimeout(() => host.contains(f) && draw(), 200);   // after the click that left the field
    if (f.dataset?.import !== undefined && f.files?.[0]) void f.files[0].text()
      .then(text => store.importFile(JSON.parse(text))).then(async info => open(info.id, await store.load(info.id))).catch(problem);
  };
  const again = () => startPage({ host, store, ui, open, fail });
  host.onclick = e => {
    const { open: id, remove, export: out } = (e.target as HTMLElement).dataset ?? {};
    if (id) void store.load(id).then(world => leave() ?? open(id, world)).catch(problem);
    if (remove) {
      if (ui.remove !== remove) { ui.remove = remove; draw(); }
      else void store.remove(remove).then(again).catch(problem);
    }
    if (out) void store.exportFile(out).then(save => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(save)], { type: 'application/json' }));
      a.download = save.name.replace(/[^\w -]/g, '') + '.json';
      a.click();
      URL.revokeObjectURL(a.href);
    }).catch(problem);
  };
  const leave = () => { host.oninput = host.onchange = host.onclick = host.onsubmit = null; preview = undefined; };
  host.onsubmit = e => {
    e.preventDefault();
    try {
      const name = (ui.name ?? '').trim();
      const options: NewCareer = {
        seed: Number(ui.seed) || 0, start: Number(ui.start), name, mode: ui.mode === 'watch' ? 'spectator' : 'owner',
        difficulty: (ui.difficulty ?? 'medium') as NewCareer['difficulty'],
      };
      if (ui.mode === 'buy') options.buy = ui.team;
      if (ui.mode === 'found') {
        const first = host.querySelector<HTMLSelectElement>('[data-start=first]')!.value;
        options.found = {
          name: ui['team-name'].trim(), short: ui.short.trim(), colours: [ui['colour-1'] ?? '#1d4f91', ui['colour-2'] ?? '#f2c230'],
          region: (ui.region ?? 'europe') as 'europe', seriesId: first,
        };
      }
      const world = newWorld(options);
      const label = name + (options.buy ? ', ' + world.orgs[options.buy].name : options.found ? ', ' + options.found.name : '');
      void store.create(label, world).then(info => { leave(); return open(info.id, world); }).catch(problem);
    } catch (error) { problem(error); }
  };
}
