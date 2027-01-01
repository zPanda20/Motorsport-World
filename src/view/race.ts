import { TimelineBuffer, standingsAt, sampleChannel, sampleCar, leaderLap, TICK_RATE } from 'race-manager-3d-engine';
import { LiveDirector, PlaybackClock, REACH, buildCameraSpots, trackWorld, type Shot } from 'race-manager-3d-engine/director';
import { CameraRig, CarField, Effects } from 'race-manager-3d-engine/render';
import { nextClassPass } from '../race/cleanPasses.ts';
import { layouts } from '../race/catalogue.ts';
import { bankField } from './banking.ts';
import { stockTracks } from '../race/stockTracks.ts';
import { loadStockLayout } from '../race/stock.ts';
import { gtModels, mixedLayout, type GT } from '../race/multiclass.ts';
import { prototypeModels, type Prototype } from '../race/prototypes.ts';
import { gteCars, lmp1Cars } from '../race/lmp1.ts';
import { stages } from '../rules/lmp1.ts';
import { loadLayout, parseExhibition, exhibitionField } from '../race/trial.ts';
import { setup as trial, teams } from '../race/grid.ts';
import type { TrafficUpdate, RaceSummary, WorkerReply, WorkerRequest } from '../race/protocol.ts';
import { controlMode, flags } from '../rules/control.ts';
import { cautionFlags } from '../rules/caution.ts';
import { createSafetyCar } from './safetyCar.ts';
import { circuit } from './circuit.ts';
import { loadField } from './factory.ts';
import './race.css';
import { modes, type Model, type Order, type Telemetry } from '../race/strategy.ts';
import { strategyControls } from './strategy.ts';
import { battlesAt } from 'race-manager-3d-engine/director';
import { paceDistance, classOrder, mixedOrder, fight, interval } from './broadcast.ts';
import { SteadyCamera } from './steady.ts';
import { leadFirst } from './tv.ts';
import { worldViews } from './worldRace.ts';
import type { ViewerHandover } from './viewerScreen.ts';
import { KEY_ROWS, callsPanel, type CallsPanel } from './calls.ts';
import { createHud, hudMarkup, hudRow, type Hud, type HudOptions } from './hud.ts';
import type { RaceOrder, RaceResult } from '../universe/types.ts';

const params = new URLSearchParams(location.search);
const championship = params.has('watch') ? await (await import('./seasonRace.ts')).openRace(params) : undefined;
// A race of the alpha world, handed over by the career (viewerScreen.ts), or a trial of one from the address bar.
const handover = params.get('world') === 'race' ? (window.parent as { viewerHandover?: ViewerHandover }).viewerHandover : undefined;
if (params.get('world') === 'race' && !handover) throw Error('This race opens from a career');
const openTrial = params.get('open') === 'race' ? await import('../race/openTrial.ts') : undefined;
const worldSetup = handover?.ticket.setup ?? (openTrial && openTrial.trialSetup(openTrial.parseOpen(params)));
const worldRunner = handover ? handover.data.series.find(s => s.id === handover.ticket.setup.seriesId)?.runner
  : openTrial ? openTrial.parseOpen(params).cls : undefined;
const world = worldSetup && worldRunner ? worldViews[worldRunner]?.(worldSetup) : undefined;
if (worldSetup && !world) throw Error('The viewer cannot show this race');
type Told = ReturnType<typeof parseExhibition>;
const told = world ? world.trial as unknown as Told : params.get('stock') === 'race' || params.get('mixed') === 'race' || params.get('m6') === 'race' || params.get('lmp900') === 'race' || params.get('lmp1') === 'race' ? parseExhibition(params) : undefined;
const exhibition = told;
const open = !!world && world.trial.format === 'open';
const stock = exhibition?.format === 'stock';
// A race of the world in the rain: Parc Fermé's rules report it in 'weather' events.
const rainy = !!world && world.field.weather !== 'dry';
const endurance = exhibition?.format === 'lmp1';
const mixed = exhibition?.format === 'mixed' || endurance;
// A race of the world with more than one class has the timing by class, without the trial's traffic counters.
const worldClasses = world?.classes && world.classes.length > 1 ? world.classes : undefined;
const classIds = worldClasses ?? (endurance ? ['lmp1', 'gte'] : ['lmp900', 'gt1']);
const control = mixed ? controlMode(params) : 'off';
const yellows = exhibition?.format === 'stock' && !!exhibition.cautions;
const prototypes = exhibition?.format === 'lmp900';
async function loadRound() {
  const { openRound, parseRef } = await import('../storage/overlap.ts');
  return openRound(parseRef(params));
}
const overlap = params.has('overlap') ? await loadRound() : undefined;
const event = overlap?.event ?? championship?.event;
if ((exhibition && event) || (overlap && (championship || params.has('m2') || params.has('m1')))) throw Error('Choose one race');
const practiceGrid = world ? world.field as unknown as ReturnType<typeof exhibitionField> : exhibition && exhibitionField(exhibition);
const setup = event?.field ?? practiceGrid ?? trial;
const strategy = !event && !exhibition && !params.has('m1');
const trackId = exhibition?.track ?? event?.track ?? 'hockenheim';
const bumpEvent = trackId === 'bristol-oval' ? 'bump-run'
  : trackId === 'daytona-oval' || trackId === 'talladega-oval' ? 'bump-draft' : worldRunner === 'gt3' ? 'hip-check' : null;
const bumpName = bumpEvent === 'hip-check' ? 'hip check' : bumpEvent === 'bump-run' ? 'bump and run' : 'bump draft';
const credit = open ? world!.credit : stock ? (trackId === 'homestead-oval'
  ? 'Miami-Dade County via NOAA Digital Coast · USDA NAIP via Microsoft Planetary Computer · USGS' : 'USGS')
  : exhibition ? layouts[exhibition.track][1] : {
  hockenheim: '<a href="https://www.lgl-bw.de/">LGL</a> (<a href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</a>)',
  fuji: '<a href="https://www.gsi.go.jp/ENGLISH/">Geospatial Information Authority of Japan</a>',
  spa: 'Service public de Wallonie (<a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>)',
}[event?.track ?? 'hockenheim'];

const trackName = world ? world.trackName : stock ? stockTracks[exhibition.track] : layouts[exhibition?.track ?? event?.track ?? 'hockenheim'][0];
const back = new URLSearchParams(params);
back.set(stock ? 'stock' : endurance ? 'lmp1' : mixed ? 'mixed' : prototypes ? 'lmp900' : 'm6', 'setup');
// From a career the player's own cars; in a trial (`calls=1`) the first team's.
const callOrgs = handover ? (handover.ticket.mode === 'calls' ? handover.ticket.orgIds : []) : world && params.has('calls') ? [world.field.entries[0].org] : [];
const callCars = world?.calls ? world.field.entries.flatMap((e, index) => callOrgs.includes(e.org) ? [{ entryId: e.entryId, index, label: '#' + e.driver.number + ' ' + e.driver.code }] : []).slice(0, KEY_ROWS.length) : [];
const loading = `Loading ${setup.entries.length} cars and circuit…`;
const footer = credit === 'invented circuit' ? 'Invented circuit' : `Shape © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
    (ODbL) via Protomaps · Heights ${credit} via Mapterhorn`;
const classFilter = `<label>Timing <select id="classification">
      <option value="">Overall</option>${classIds.map(id => `<option value="${id}">${id.toUpperCase()}</option>`).join('')}
    </select></label>`;
const cautionLine = control !== 'off' || yellows ? '<div id="caution" role="status"></div><button id="follow-queue" hidden>Follow ' +
  (yellows ? 'the leader' : 'safety car queue') + '</button>' : '';
const cautionJumps = yellows ? '<button id="to-restart" hidden>Skip to the restart</button><button id="next-caution" disabled>Next caution</button>' : '';
const bumpJumps = (bumpEvent ? '<button id="bump" disabled>Next ' + bumpName + '</button>' : '') +
  (bumpEvent === 'bump-draft' ? '<button id="bad-bump" disabled>Next bad bump</button>' : '');
// A race of the world has the race screen of hud.ts; the trials and the first championship keep this plain one.
const hudOptions: HudOptions | undefined = world && {
  world, mine: callCars.map(c => c.index), people: handover?.world, leaves: !!handover,
  parts: { flags: cautionLine, jumps: cautionJumps + bumpJumps, filter: worldClasses ? classFilter : '', footer },
};
document.body.innerHTML = hudOptions ? hudMarkup(hudOptions, loading) : `
<main>
  <canvas aria-label="${trackName} race"></canvas>
  <aside aria-label="Race controls and timing">
    <strong>${trackName} · ${stock ? 'Gen 4' : endurance ? 'LMP1 + GTE · ' + stages[exhibition.stage] : mixed ? 'LMP900 + GT1' : prototypes ? 'LMP900' : 'C1'} · Dry</strong>
    ${championship ? '<div>' + (championship.replay ? 'Replay · ' : '') +
      ({ a: 'Heat A', b: 'Heat B', feature: 'Feature', practice: '', qualifying: '' })[championship.event.stage] +
      ' · <a href="' + ({ trial: '?m3', career: '?m4', years: './' }[championship.ref.slot]) + '">Championship</a></div>' : ''}
    ${overlap ? '<div>' + (overlap.replay ? 'Replay · ' : '') +
      (overlap.ref.series === 'cup' ? 'Cup' : 'Trophy') +
      ' · <a href="?overlap" id="both">Both competitions</a></div><div id="parallel"></div>' : ''}
    ${exhibition ? '<a id="setup">Change trial</a>' : ''}
    <output aria-live="off">${loading}</output>
    <nav aria-label="Playback">
      <button id="play" aria-keyshortcuts="Shift+Space" disabled>Start race</button>
      <select aria-label="Playback speed">${[1, 3, 6, 12, 30].map(n => '<option value="'+n+'">'+n+'×</option>').join('')}</select>
      <button id="restart">Restart</button>
    </nav>
    <div id="management"></div>
    <button id="tv" aria-keyshortcuts="Escape">Auto TV</button>
    <button id="gap" title="Switch between gap to leader and interval to car ahead">Gap to leader</button>
    <details id="keys"><summary>Race controls</summary>
      Shift + Space starts or pauses. Escape returns to Auto TV.
      In timing, use ↑ and ↓ to move by position, Home or End to jump, and Enter to follow.
      Select a battle to follow the chasing car. Select the gap button to switch timing.
      With reduced motion the race starts at 1× following a single car.
    </details>
    ${cautionLine}
    ${cautionJumps}
    <div id="focus"></div>
    <button id="battle" disabled>No close battle</button>
    ${bumpJumps}
    ${mixed ? `${classFilter}
    <div id="class-timing"></div>
    <button id="blue" hidden></button>
    ${setup.laps === 12 ? '<button id="jump" disabled>Jump to first blue flag</button>' : ''}
    <button id="class-pass" disabled>Next class pass</button>
    <small id="traffic"></small>` : ''}
    <div id="rows" role="group" aria-label="Select a driver to follow"></div>
    <small id="proof" role="status"></small>
  </aside>
  <footer>${footer}</footer>
</main>`;
if (exhibition && !world) document.querySelector<HTMLAnchorElement>('#setup')!.href = '?' + back;
// Leaving early hands the race back to the world, which finishes it in the background.
let worldResult: RaceResult | undefined;
const leave = document.querySelector<HTMLButtonElement>('#leave');
// The player's calls in a race of the world: waiting for the next packet, and those the race took so far.
const weatherLine = document.querySelector<HTMLElement>('#weather');
// How wet the road on screen is, for the cars' spray.
let wetNow: 'dry' | 'damp' | 'wet' = 'dry';
let skyNow = { rain: 0, water: 0 };
const calls: RaceOrder[] = [];
const made: RaceOrder[] = [];
// Leaving early hands back the calls made so far: the world finishes the race with them.
if (leave && handover) leave.onclick = () => handover.done(worldResult ? { result: worldResult, orders: worldResult.orders } : { orders: made });
const status = document.querySelector('output')!;
const play = document.querySelector<HTMLButtonElement>('#play')!;
const speed = document.querySelector<HTMLSelectElement>('nav select')!;
const focus = document.querySelector('#focus')!;
const gap = document.querySelector<HTMLButtonElement>('#gap')!;
const battle = document.querySelector<HTMLButtonElement>('#battle')!;
const tv = document.querySelector<HTMLButtonElement>('#tv')!;
const tower = document.querySelector<HTMLElement>('#rows')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
let intervals = false;
const clock = new PlaybackClock();
clock.paused = true;
if ((event || exhibition) && !reduced) {
  speed.value = '3';
  clock.speed = 3;
}
let follow: number | null = reduced ? 0 : null;
let dirty = true;
gap.onclick = () => {
  intervals = !intervals;
  gap.textContent = intervals ? 'Interval to car ahead' : 'Gap to leader';
  dirty = true;
};
let chase: number | null = null;
battle.onclick = () => {
  if (chase !== null) { follow = chase; dirty = true; }
};

const caution = document.querySelector<HTMLElement>('#caution');
const queue = document.querySelector<HTMLButtonElement>('#follow-queue');
const jump = document.querySelector<HTMLButtonElement>('#jump');
const stats = document.querySelector('#traffic');
const trafficLog: TrafficUpdate[] = [];
let firstFlag: TrafficUpdate | undefined;
const classPass = document.querySelector<HTMLButtonElement>('#class-pass');
const badBump = document.querySelector<HTMLButtonElement>('#bad-bump');
const bump = document.querySelector<HTMLButtonElement>('#bump');
const nextCaution = document.querySelector<HTMLButtonElement>('#next-caution');
const toRestart = document.querySelector<HTMLButtonElement>('#to-restart');
type Seek = 'blue' | 'pass' | 'bump' | 'crash' | 'caution' | 'restart';
let seeking: Seek | undefined;
let noCaution = false, noRestart = false;
let noTraffic = false;
let noBump = false, noCrash = false;
let exhausted: string | undefined;
function jumpControls() {
  if (nextCaution) {
    nextCaution.disabled = noCaution || (play.disabled && seeking !== 'caution');
    nextCaution.textContent = seeking === 'caution' ? 'Cancel jump' : noCaution ? 'No more cautions' : 'Next caution';
  }
  if (toRestart) {
    toRestart.disabled = noRestart || (play.disabled && seeking !== 'restart');
    toRestart.textContent = seeking === 'restart' ? 'Cancel jump' : noRestart ? 'Race ends under caution' : 'Skip to the restart';
  }
  if (badBump) {
    badBump.disabled = noCrash || (play.disabled && seeking !== 'crash');
    badBump.textContent = seeking === 'crash' ? 'Cancel jump' : noCrash ? 'No more bad bumps' : 'Next bad bump';
  }
  if (bump) {
    bump.disabled = noBump || (play.disabled && seeking !== 'bump');
    bump.textContent = seeking === 'bump' ? 'Cancel jump' : noBump ? 'No more ' + bumpName + 's' : 'Next ' + bumpName;
  }
  if (jump) {
    jump.disabled = noTraffic || (play.disabled && seeking !== 'blue');
    jump.textContent = seeking === 'blue' ? 'Cancel jump' : noTraffic ? 'No blue flag this race' : 'Jump to first blue flag';
  }
  if (classPass) {
    const done = exhausted === filter?.value;
    classPass.disabled = done || (play.disabled && seeking !== 'pass');
    classPass.textContent = seeking === 'pass' ? 'Cancel jump' : done ? 'No more class passes' : 'Next class pass';
  }
}
function toggleJump(kind: Seek) {
  seeking = seeking ? undefined : kind;
  clock.paused = true;
  started = true;
  play.disabled = speed.disabled = !!seeking;
  if (filter) filter.disabled = !!seeking;
  play.textContent = 'Resume';
  jumpControls();
  dirty = true;
}
if (jump) jump.onclick = () => toggleJump('blue');
if (classPass) classPass.onclick = () => toggleJump('pass');
if (badBump) badBump.onclick = () => toggleJump('crash');
if (bump) bump.onclick = () => toggleJump('bump');
if (nextCaution) nextCaution.onclick = () => toggleJump('caution');
if (toRestart) toRestart.onclick = () => toggleJump('restart');
const filter = document.querySelector<HTMLSelectElement>('#classification');
const blue = document.querySelector<HTMLButtonElement>('#blue');
if (filter) filter.onchange = () => { dirty = true; };
const modelLabel = (i: number) => {
  const { classId, model } = setup.entries[i];
  if (stock || open) return practiceGrid!.entries[i].make;
  if (exhibition?.format === 'lmp1') return (classId === 'gte' ? gteCars : lmp1Cars)[exhibition.stage][model].name;
  return classId === 'gt1' ? gtModels[model as GT] : classId === 'lmp900' ? prototypeModels[model as Prototype] : model;
};
const rows = setup.entries.map(({ driver, model }, i) => {
  const button = document.createElement('button');
  button.title = practiceGrid?.entries[i].teamName ?? event?.field.entries[i].teamName ?? teams[model as Model].name;
  button.innerHTML = `<span></span><span>#${driver.number}</span><span>${driver.name}<small>${modelLabel(i)}</small></span><span></span>`;
  button.onclick = () => { follow = i; dirty = true; };
  if (world) hudRow(button, world.field.entries[i], worldClasses);
  tower.append(button);
  return button;
});
tower.classList.toggle('compact', !world && rows.length > 12);
// The stock cars' engines (docs/SOUND.md). The other classes have no sound yet.
const sound = stock ? (await import('./sound.ts')).raceSound(setup.entries.map(() => 'v8')) : undefined;
if (sound) (document.querySelector('.sky #keys') ?? document.querySelector('#management')!).before(sound.control);
const hud: Hud | undefined = hudOptions && createHud(document.querySelector('main')!, hudOptions, car => { follow = car; dirty = true; });
const panel: CallsPanel | undefined = callCars.length ? callsPanel([...document.querySelectorAll<HTMLElement>('.card .keys')], document.querySelector('#called')!,
  callCars, world!.calls!, order => calls.push({ ...order, tick: 0 })) : undefined;
// Style order follows the race. DOM order remains stable for driver identity.
tower.onkeydown = e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const order = rows.filter(r => !r.hidden).sort((a, b) => Number(a.style.order) - Number(b.style.order));
  const i = order.indexOf(e.target as HTMLButtonElement);
  if (i < 0) return;
  const next = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 :
    e.key === 'Home' ? 0 : e.key === 'End' ? order.length - 1 : null;
  if (next === null) return;
  e.preventDefault();
  order[Math.max(0, Math.min(order.length - 1, next))].focus();
};
document.querySelector<HTMLButtonElement>('#restart')!.onclick = () => location.reload();
tv.onclick = () => { follow = null; dirty = true; };
document.addEventListener('keydown', e => {
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
      (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,[contenteditable]'))) return;
  const action = e.key === 'Escape' ? tv : e.key === ' ' && e.shiftKey ? play : null;
  if (!action) return;
  e.preventDefault();
  if (!e.repeat) action.click();
});
speed.onchange = () => { clock.speed = Number(speed.value); };
let team: Model | null = null;
let started = false;
const orders: Order[] = [];
const controls = strategy ? strategyControls(document.querySelector('#management')!, order => {
  // Several edits during pause are one pending choice per car and field.
  const pending = orders.find(o => o.entryId === order.entryId && ('pace' in o) === ('pace' in order));
  if (pending) Object.assign(pending, order);
  else orders.push(order);
  controls!.notice(clock.paused ? 'Order queued for resume' : 'Order pending');
}) : null;
let start: () => void;
play.onclick = () => {
  if (!started) {
    started = true;
    start();
  }
  clock.paused = !clock.paused;
  play.textContent = clock.paused ? 'Resume' : 'Pause';
  dirty = true;
};

function time(s: number) {
  const ms = Math.round(s * 1000);
  return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
}

const remote = document.querySelector('#parallel');
const updates: import('../race/protocol.ts').RemoteTiming[] = [];
let reports: import('../world/overlap.ts').Pair | undefined;

function timing(tl: TimelineBuffer, car: number, mode: string, result?: RaceSummary) {
  // Overtime adds laps. Never show them before the yellow that brought them.
  const extra = tl.events.filter(e => e.type === 'overtime' && e.t <= clock.t).at(-1)?.value;
  const state = result ? 'Results' + (extra ? ' · Overtime, ' + extra + ' laps' : '')
    : 'Lap ' + leaderLap(tl, clock.t) + ' / ' + (extra ?? setup.laps) + (extra ? ' · Overtime' : '');
  // The simple safety car that follows a huge crash in the classes without race control (src/rules/crashes.ts).
  const safety = !result && tl.channels.includes('safetyCar') ? Math.round(sampleChannel(tl, clock.t, 0, 'safetyCar')) : 0;
  status.textContent = world ? state + ' · ' + time(clock.t).slice(0, -4) : state + ' · ' + time(clock.t) + (safety ? ' · Safety car' : '');
  status.style.color = safety && !world ? '#ffdc4c' : '';
  if (caution && queue) {
    const signal = result ? 0 : Math.round(sampleChannel(tl, clock.t, car, 'caution'));
    caution.textContent = result ? 'Chequered flag' :
      (control === 'demo' ? 'Drill · ' : '') + (yellows ? cautionFlags : flags)[signal];
    if (yellows && signal) {
      // Never announce a free pass from a buffered future frame.
      const pass = tl.events.filter(e => e.t <= clock.t && (e.type === 'free-pass' || e.type === 'caution')).at(-1);
      if (pass?.type === 'free-pass') caution.textContent += ' · Free pass #' + setup.entries[pass.cars[0]].driver.number;
    }
    if (toRestart) toRestart.hidden = !signal || signal === 5;
    caution.dataset.signal = String(signal);
    caution.style.color = signal ? '#ffdc4c' : '';
    queue.hidden = yellows ? signal < 2 : signal !== 4 && signal !== 5;
    if (!queue.hidden) queue.onclick = () => {
      follow = sampleChannel(tl, clock.t, 0, 'paceLeader');
      dirty = true;
    };
  }
  if (remote && overlap) {
    const { field, track } = overlap.remote;
    // Never display a position from a buffered future frame.
    while (updates.length > 1 && (result || updates[1].tick <= clock.t * TICK_RATE)) updates.shift();
    const live = updates[0];
    const visible = live && (result || live.tick <= clock.t * TICK_RATE);
    const state = !visible ? 'Grid' : live.finished ? 'Finished' : 'Lap ' + live.lap + '/' + field.laps;
    const positions = visible ? live.order.flatMap((i, pos) => field.entries[i].model === 'mazda' ? ['P' + (pos + 1)] : []) : [];
    remote.textContent = 'Delegated · ' + layouts[track][0] + ' · ' + state +
      (visible ? ' · ' + field.entries[live.order[0]].driver.code + ' leads · Mazda ' + positions.join(' ') : '');
  }
  if (controls && started) {
    const telemetry: Telemetry[] = [];
    for (const [i, seat] of setup.entries.entries()) {
      if (team ? seat.model !== team : i !== car) continue;
      const read = (name: string) => sampleChannel(tl, clock.t, i, name);
      telemetry.push({
        car: i, pace: modes[read('mode')], stop: read('stop'), wear: read('wear'),
        queue: read('queue'), hold: read('hold'), lane: read('lane'), service: read('service'),
        stops: read('stops'), phase: read('phase'), lastLap: read('lastLap'),
        lockedThrough: read('closed'), finished: Boolean(read('done')),
      });
    }
    controls.update(telemetry, result);
  }
  if (rainy && weatherLine) {
    const told = tl.events.filter(e => e.type === 'weather' && e.t <= clock.t).at(-1)?.note;
    const now = told ? JSON.parse(told) as { rain: number; water: number } : { rain: 0, water: 0 };
    weatherLine.textContent = (now.rain > 0.02 ? 'Rain ' + Math.round(now.rain * 100) + '%' : 'No rain') + ' · Road ' +
      (now.water < 0.03 ? 'dry' : now.water < 0.12 ? 'drying' : Math.round(now.water * 100) + '% wet');
    skyNow = now;
    wetNow = now.water >= 0.45 ? 'wet' : now.water >= 0.12 ? 'damp' : 'dry';
  }
  if (panel) {
    panel.update((i, name) => sampleChannel(tl, clock.t, i, name));
    if (result) panel.end();
  }
  const driver = setup.entries[car].driver;
  const kph = Math.round(sampleCar(tl, clock.t, car).speed * 3.6);
  const condition = stock ? '' : open ? ' · Stops ' + Math.round(sampleChannel(tl, clock.t, car, 'stops')) : sampleChannel(tl, clock.t, car, 'off') > 0 ? ' · Off track'
    : sampleChannel(tl, clock.t, car, 'tow') >= 0.01 ? ' · Tow' : '';
  focus.textContent = `${mode} · #${driver.number} ${driver.code} · ${kph} km/h${condition}`;
  if (bumpEvent === 'hip-check') {
    if (result) noBump = true;
    jumpControls();
    const [hit] = tl.events.filter(e => e.type === 'hip-check' && e.t <= clock.t && clock.t - e.t < 2.5 && e.cars.includes(car)).slice(-1);
    if (hit) focus.textContent += hit.note === 'stands' ? ' · Side by side' : (hit.cars[0] === car) === (hit.note === 'works') ? ' · Hip check!' : ' · Pushed wide';
  }
  if (stock) {
    if (result) noBump = noCrash = noCaution = true;
    jumpControls();
    const draft = sampleChannel(tl, clock.t, car, 'draft');
    const pair = sampleChannel(tl, clock.t, car, 'pushPair');
    const best = result?.classification.find(r => r.car === car)?.bestLap;
    if (best) focus.textContent += ' · Best ' + time(best);
    else if (!result) {
      focus.textContent += ' · Draft ' + (100 * draft).toFixed(1) + '%';
      if (pair) focus.textContent += pair > 0 ? ' · Bump draft' : ' · Bump and run';
      else if (bumpEvent === 'bump-draft' && tl.events.some(e =>
        e.type === 'bad-bump' && e.t <= clock.t && clock.t - e.t < 2 && e.cars.includes(car))) {
        focus.textContent += ' · Misjudged bump';
      }
    }
  }
  if (exhibition?.format === 'pit' || exhibition?.format === 'feature') {
    const read = (channel: string) => sampleChannel(tl, clock.t, car, channel);
    focus.textContent += ' · Stops ' + Math.round(read('stops')) + ' · Queue ' + read('queue').toFixed(1) + ' s';
  }
  const order = result ? [] : standingsAt(tl, clock.t);
  const live = mixed || stock || worldClasses ? mixedOrder(order) : order;
  // At the flag the timeline's own order is the result's, so the panels can keep reading it.
  const hudOrder = result ? standingsAt(tl, clock.t) : live;
  const crossed = new Set(live.filter(r => sampleCar(tl, clock.t, r.car).progress >= 0).map(r => r.car));
  const included = (i: number) => !filter?.value || setup.entries[i].classId === filter.value;
  const visible = filter?.value ? classOrder(live, included) : live;
  const pair = result ? null : fight(battlesAt(tl, clock.t, 1, visible), visible, crossed, car);
  tv.setAttribute('aria-pressed', String(follow === null));
  chase = pair?.cars[1] ?? null;
  battle.disabled = !pair;
  battle.hidden = gap.hidden = !!result;
  battle.textContent = pair
    ? 'Battle P' + pair.position + ' · ' + pair.cars.map(i => '#' + setup.entries[i].driver.number).join(' vs ') +
      ' · ' + pair.gap.toFixed(2) + ' s'
    : 'No battle within 1 s';
  const finish = result?.classification.filter(r => included(r.car));
  if (mixed && blue && stats) {
    if (jump) {
      jump.hidden = !!result || !!firstFlag && clock.t >= firstFlag.tick / TICK_RATE;
    }
    if (classPass) classPass.hidden = !!result;
    jumpControls();
    // Worker batches can extend well beyond the playhead after cancelling a jump.
    while (trafficLog.length > 1 && trafficLog[1].tick / TICK_RATE <= clock.t) trafficLog.shift();
    const log = result?.traffic ?? (trafficLog[0]?.tick / TICK_RATE <= clock.t ? trafficLog[0] : undefined);
    stats.textContent = 'Seed ' + setup.seed + ' · ' + classIds[1].toUpperCase() + ' flagged ' + (log?.flagged ?? 0) +
      ' · Lapping passes ' + (log?.passes ?? 0) + '\nCross-class contacts ' + (log?.contacts ?? 0) +
      ' · Spins ' + (log?.spins ?? 0);
    if (control !== 'off') {
      // Both classes combined. Never include future incidents from a jump.
      let contacts = 0, spins = 0;
      for (const event of tl.events) {
        if (event.tick / TICK_RATE > clock.t && !result) continue;
        if (event.type === 'contact') contacts++;
        if (event.type === 'spin') spins++;
      }
      stats.textContent += '\nAll contacts ' + contacts + ' · Spins ' + spins;
    }
    const order = result?.classification ?? live;
    const lines = classIds.map(id => {
      const group = order.filter(r => setup.entries[r.car].classId === id);
      const best = Math.min(...group.map(r => ('status' in r ? r.bestLap :
        sampleChannel(tl, clock.t, r.car, 'bestLap')) || Infinity));
      const leader = group[0].car;
      return id.toUpperCase() + ' · #' + setup.entries[leader].driver.number +
        (result ? ' wins' : ' leads') + ' · Best ' + (isFinite(best) ? time(best) : '—');
    });
    document.querySelector('#class-timing')!.textContent = lines.join('\n');
    const last = result ? result.classification.find(r => r.car === car)?.lapTimes.at(-1)
      : sampleChannel(tl, clock.t, car, 'lastLap');
    const cls = setup.entries[car].classId;
    const position = order.filter(r => setup.entries[r.car].classId === cls).findIndex(r => r.car === car) + 1;
    focus.textContent += ' · ' + cls.toUpperCase() + ' P' + position + ' · ' + modelLabel(car) +
      (last ? ' · Last ' + time(last) : '');
    rows.forEach((row, i) => {
      row.hidden = !included(i);
      row.toggleAttribute('data-blue', !result && !!sampleChannel(tl, clock.t, i, 'blue'));
    });
    const traffic = rows.findIndex(row => row.hasAttribute('data-blue'));
    blue.hidden = !!result;
    blue.disabled = traffic < 0;
    blue.textContent = 'No blue flags';
    if (traffic >= 0) {
      const prototype = sampleChannel(tl, clock.t, traffic, 'blue') - 1;
      blue.textContent = 'Blue flag · Follow #' + setup.entries[prototype].driver.number +
        ' lapping #' + setup.entries[traffic].driver.number;
      blue.onclick = () => { follow = prototype; dirty = true; };
    }
  }
  if (worldClasses) {
    const order = result?.classification ?? live;
    document.querySelector('#class-timing')!.textContent = classIds.map(id => {
      const group = order.filter(r => setup.entries[r.car].classId === id);
      const best = Math.min(...group.map(r => ('status' in r ? r.bestLap : sampleChannel(tl, clock.t, r.car, 'bestLap')) || Infinity));
      return id.toUpperCase() + ' · #' + setup.entries[group[0].car].driver.number + (result ? ' wins' : ' leads') +
        ' · Best ' + (isFinite(best) ? time(best) : '—');
    }).join('\n');
    const cls = setup.entries[car].classId;
    focus.textContent += ' · ' + cls.toUpperCase() + ' P' + (order.filter(r => setup.entries[r.car].classId === cls).findIndex(r => r.car === car) + 1);
    rows.forEach((row, i) => { row.hidden = !included(i); });
  }
  for (const [index, r] of (finish ?? visible).entries()) {
    const position = index + 1;
    const down = 'status' in r ? r.lapsDown - (finish?.[0].lapsDown ?? 0) : 0;
    const row = rows[r.car];
    row.style.order = String(position);
    row.setAttribute('aria-pressed', String(r.car === car));
    row.children[0].textContent = String(position);
    const delta = 'status' in r ? null : intervals ? interval(visible, r, crossed) : r.gap;
    const value = 'status' in r
      ? r.status !== 'finished' ? 'DNF' : down ? '+' + down + (down === 1 ? ' lap' : ' laps') : time(r.totalTime!)
      : r.retired ? 'DNF' : r.finished ? 'Finished' : r.onBranch ? 'Pits' : r.position === 1 ? 'Leader'
      : delta === null || !crossed.has(r.car) ? '—' : (filter?.value ? '≈+' : '+') + delta.toFixed(2);
    row.children[3].textContent = value;
    const { driver, classId } = setup.entries[r.car];
    if (mixed || worldClasses) row.querySelector('small')!.textContent = (filter?.value ? '' : classId.toUpperCase() + ' · ') + modelLabel(r.car);
    row.setAttribute('aria-label', ['P' + position, '#' + driver.number, driver.name, row.title, classId, modelLabel(r.car), value].join(', '));
  }
  hud?.update({ tl, t: clock.t, car, order: hudOrder, crossed, result, safety: safety > 0 });
}

async function watch() {
  const canvas = document.querySelector('canvas')!;
  const worker = overlap ? new Worker(new URL('../race/overlapWorker.ts', import.meta.url), { type: 'module' })
    : new Worker(new URL('../race/worker.ts', import.meta.url), { type: 'module' });
  const post = (data: WorkerRequest) => worker.postMessage(data);
  post({ type: 'init', strategy, overlap: overlap?.ref, ref: championship?.ref, trial: exhibition && !world ? params.toString() : undefined,
    world: world && { runner: worldRunner!, setup: worldSetup! } });
  start = () => {
    if (!controls) return;
    const plan = controls.start();
    team = plan.team;
    orders.push(...plan.orders);
    post({ type: 'start', team });
  };
  let tl: TimelineBuffer | undefined;
  let result: RaceSummary | undefined;
  let pending = true;
  let failed = false;
  function fail(error: unknown) {
    worker.terminate();
    failed = true;
    if (jump) jump.disabled = true;
    if (classPass) classPass.disabled = true;
    if (bump) bump.disabled = true;
    if (nextCaution) nextCaution.disabled = true;
    if (toRestart) toRestart.disabled = true;
    if (badBump) badBump.disabled = true;
    play.disabled = true;
    status.textContent = 'Race failed · ' + String(error);
    console.error(error);
  }
  worker.onerror = e => fail(e.message);
  worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
    try {
      if (data.type === 'error') return fail(data.message);
      if (data.type === 'ready') {
        tl = new TimelineBuffer(data.info);
        tl.addFrame(0, data.frame);
      } else {
        const feedback: string[] = [];
        for (const r of data.receipts) {
          const seat = setup.entries.find(e => e.entryId === r.order.entryId)!;
          controls?.resolve(r.order, !r.rejection);
          if (r.rejection) feedback.push('#' + seat.driver.number + ' · ' + r.rejection);
        }
        if (data.receipts.length) controls?.notice(feedback.join(' · ') ||
          'Accepted at ' + time(data.receipts[0].tick / TICK_RATE));
        for (const f of data.frames) tl!.addFrame(f.tick, f.frame);
        tl!.addEvents(data.events);
        // The buffer caps the lap count and finds the last lap with this.
        for (const e of data.events) if (e.type === 'overtime') Object.assign(tl!, { laps: e.value });
        if (data.traffic) {
          trafficLog.push(...data.traffic);
          firstFlag ??= data.traffic.find(update => update.first !== undefined);
        }
        if (data.made) made.push(...data.made);
        if (data.refused?.length) panel?.notice(data.refused.map(r =>
          (callCars.find(c => c.entryId === r.entryId)?.label ?? '') + ' · ' + r.reason).join(' · '));
        if (data.updates) updates.push(...data.updates);
        if (data.pair) reports = data.pair;
        if (data.result) {
          result = data.result;
          tl!.finish(result.classification);
          worker.terminate();
        }
      }
      pending = false;
    } catch (error) { fail(error); }
  };
  const layout = world ? await world.layout() : stock ? await loadStockLayout(exhibition.track) : exhibition ? await loadLayout(exhibition.track) : undefined;
  const { track, stage, solids, horizon, cover, clouds } = (stock || open) && trackId.endsWith('-oval')
    ? (await import('./oval.ts')).ovalCircuit(canvas, trackId, layout!)
    : circuit(canvas, stock ? 'watkins-glen-short' : exhibition?.track ?? event?.track, mixed ? mixedLayout(layout!, exhibition.size) : layout);
  hud?.drawMap(track);
  stage.renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
  const look = rainy ? (await import('./rainLook.ts')).rainLook(stage.scene, horizon, clouds) : undefined;
  const spots = buildCameraSpots(track, trackWorld(track, solids));
  const effects = new Effects();
  stage.scene.add(effects.object);
  if (rainy) (await import('./rainLook.ts')).thinNearSpray(effects.object);
  const paceCar = caution ? createSafetyCar(stage.scene, track, yellows ? 'Pace car' : undefined) : undefined;
  const field = new CarField(stage.scene, effects, track);
  // `camera=plain` is the engine's own glide, to compare the steady camera with.
  const plain = new CameraRig(stage, track, spots, effects, { chase: 8, rear: 7 });
  const rig = params.get('camera') === 'plain' ? plain : new SteadyCamera(plain, stage.camera);
  try { field.setCars(world ? await world.cars() : await loadField(setup.entries)); } catch (error) { return fail(error); }
  let director: LiveDirector | undefined;
  // Fights for the overall lead and for each class lead come first on air.
  const tv = leadFirst(car => setup.entries[car].classId);
  let tvWatched = -Infinity;
  let previous: Shot | undefined;
  let lostSpot = false;
  let release: { car: number; at: number } | undefined;
  let last = performance.now();
  let lastTiming = -Infinity;
  let lastFollow: number | null = null;
  new ResizeObserver(() => { dirty = true; }).observe(canvas);

  function render(now: number) {
    if (failed) return;
    try {
      const dt = Math.max(0, Math.min(0.5, (now - last) / 1000));
      last = now;
      if (!tl) return;
      if (seeking) {
        if (pending) return;
        // Stop three seconds before contact behind the car making the move.
        // A second click while paused must skip this same impact.
        const bumper = seeking === 'bump' || seeking === 'crash';
        const impact = bumper && tl.events.find(e =>
          e.t - 3 > clock.t + 0.001 && e.type === (seeking === 'crash' ? 'bad-bump' : bumpEvent));
        const yellow = seeking === 'caution' && tl.events.flatMap(e => {
          if (e.type !== 'caution') return [];
          // Back to where it started, so the whole crash is on screen.
          const spin = tl!.events.find(s => s.type === 'spin' && s.t <= e.t && e.t - s.t < 20 && s.cars[0] === e.cars[0]);
          return [{ time: Math.max(0, (spin ?? e).t - 4), car: e.cars[0], until: e.t + 2 }];
        }).find(e => e.time > clock.t + 0.001);
        const restart = seeking === 'restart' && tl.events.find(e => e.type === 'restart' && e.t > clock.t);
        const destination = seeking === 'caution' ? yellow
          : seeking === 'restart' ? restart && { time: Math.max(clock.t, restart.t - 10), car: null }
          : seeking === 'blue'
          ? firstFlag && { time: firstFlag.tick / TICK_RATE, car: firstFlag.first! }
          : bumper ? impact && { time: impact.t - 3, car: impact.cars[0] }
          : practiceGrid && nextClassPass(tl.events, practiceGrid.entries,
            (i, t) => sampleCar(tl!, t, i).lap > 1, filter?.value ?? '', clock.t, result ? Infinity : tl.newest);
        if (!destination && !result) {
          post({ type: 'advance', tick: Math.ceil((tl.newest + 45) * TICK_RATE), orders: [] });
          pending = true;
          status.textContent = (seeking === 'caution' ? 'Looking for a caution' : seeking === 'restart' ? 'Running to the restart' : seeking === 'blue' ? 'Simulating traffic' :
            seeking === 'crash' ? 'Looking for a bad bump' : seeking === 'bump' ? 'Finding a ' + bumpName : 'Finding a class pass') + ' · ' + time(tl.newest);
          return;
        }
        // Leave the playhead in place if there is no matching move.
        if (destination) {
          clock.end = tl.newest;
          clock.seek(destination.time);
          clock.speed = 1;
          speed.value = '1';
          follow = destination.car;
          release = yellow ? { car: yellow.car, at: yellow.until } : undefined;
          effects.clear();
        } else if (seeking === 'blue') noTraffic = true;
        else if (seeking === 'caution') noCaution = true;
        else if (seeking === 'restart') noRestart = true;
        else if (seeking === 'crash') noCrash = true;
        else if (seeking === 'bump') noBump = true;
        else exhausted = filter?.value ?? '';
        seeking = undefined;
        if (filter) filter.disabled = false;
        play.disabled = speed.disabled = false;
        dirty = true;
      }
      // Keep the management window short. Orders go into the first unsimulated
      // tick. At high playback rates the worker may be up to 3 s ahead.
      const ahead = team || panel ? Math.max(0.4, clock.speed / 10) : 4 + clock.speed;
      if (!pending && !result && (!strategy || !clock.paused) &&
          (orders.length || calls.length || tl.newest - clock.t < ahead / 2)) {
        const tick = Math.ceil(Math.max(tl.newest + 0.04, clock.t + ahead) * TICK_RATE);
        post({ type: 'advance', tick, orders: orders.splice(0), calls: calls.splice(0) });
        pending = true;
      }
      if (!strategy && tl.newest === 0) return;
      if (!director) {
        director = new LiveDirector(tl, track, spots, tv.focus, tv.config);
        play.disabled = false;
      }
      clock.end = tl.newest;
      const elapsed = clock.advance(dt);
      const final = result && clock.finished ? result : undefined;
      if (!dirty && !elapsed && !(final && !play.disabled)) return;
      stage.resize();
      // Once the yellow is out there is more to see than the wreck.
      if (release && clock.t > release.at) {
        if (follow === release.car) follow = null;
        release = undefined;
      }
      if (Math.abs(clock.t - tvWatched) >= 0.5) {
        tv.watch(standingsAt(tl, clock.t));
        tvWatched = clock.t;
      }
      const shot = director.update(clock.t, elapsed ? dt : 0);
      const car = follow ?? shot.car;
      const cut = shot !== previous || follow !== lastFollow;
      if (follow !== null) {
        if (lastFollow !== follow) rig.setMode('chase');
      } else if (shot !== previous || lastFollow !== null) {
        lostSpot = false;
        rig.cutTo(shot.cam, shot.spot);
      }
      previous = shot;
      lastFollow = follow;
      // At accelerated speed a fixed shot can outlive the camera's reach.
      if (follow === null && shot.spot && !lostSpot) {
        const target = sampleCar(tl, clock.t, car);
        if (Math.hypot(shot.spot.x - target.x, shot.spot.z - target.z) > REACH) {
          lostSpot = true;
          rig.setMode('chase');
        }
      }
      // Alternating between damped and instant chase at 3x changes the
      // following distance by several metres as frames cross the 180 ms
      // threshold. Keep a fixed offset at accelerated speeds. At rest
      // snapping also prevents the fixed rigs from interpolating at dt=0.
      const chasing = follow !== null || lostSpot || shot.cam === 'chase';
      if (elapsed === 0 || elapsed > 0.18 || (chasing && clock.speed > 1)) rig.snap();
      if (rainy) field.wetness = wetNow;
      look?.set(skyNow.rain, skyNow.water, elapsed);
      field.update(tl, clock.t, elapsed);
      if ((stock || open) && trackId.endsWith('-oval')) bankField(field, track, tl, clock.t);
      let paceAt: { x: number; z: number } | undefined;
      if (paceCar) {
        const signal = Math.round(sampleChannel(tl, clock.t, car, 'caution'));
        if (yellows && !final && (signal === 1 || signal === 5)) {
          // It waits at the end of pit road for the leader, and leaves the track by the pit entry.
          const distance = paceDistance(tl, clock.t, 'pacePit') || undefined;
          paceCar.update(distance, clock.t, 'pit');
          if (distance) paceAt = track.paths.pit.sample(track.paths.pit.wrap(distance));
        } else {
          const distance = !final && (yellows ? signal > 1 : signal === 4 || signal === 5) ? paceDistance(tl, clock.t) : 0;
          paceCar.update(distance > 0 ? distance : undefined, clock.t);
          if (distance > 0) paceAt = track.paths.main.sample(track.paths.main.wrap(distance));
        }
      }
      // The result shot can remain on screen indefinitely. Do not freeze
      // transient smoke and sparks in front of the finishers.
      if (final) effects.clear();
      // The pole sitter and the other lane must both fit past the timing line.
      const start = follow === null && !lostSpot && shot.cam === 'start';
      stage.camera.zoom = Math.min(start ? 0.74 : 1, stage.camera.aspect / (start ? 2 : 1.15));
      const under = cover && sampleCar(tl, clock.t, car);
      if (under) cover.before(under, follow === null && !lostSpot && shot.cam === 'heli');
      rig.update(tl, clock.t, car, elapsed);
      if (under) cover.after(under, cut, elapsed);
      if (!stage.camera.position.toArray().every(Number.isFinite) ||
          !stage.camera.quaternion.toArray().every(Number.isFinite)) throw Error('Invalid camera pose');
      horizon.position.x = stage.camera.position.x;
      horizon.position.z = stage.camera.position.z;
      stage.renderer.render(stage.scene, stage.camera);
      sound?.update(tl, clock.t, elapsed, clock.speed, car, stage.camera);
      // A worker can be buffering for several animation callbacks between draws.
      if (mixed || stock) canvas.dataset.raceTime = String(clock.t);
      if (dirty || now - lastTiming >= 100 || final) {
        timing(tl, car, follow === null ? 'TV · ' + (lostSpot ? 'chase' : shot.cam) : 'Follow', final);
        lastTiming = now;
      }
      hud?.frame(tl, clock.t, stage.camera, field.cars, paceAt);
      dirty = false;
      if (final && !play.disabled) {
        clock.paused = true;
        play.disabled = speed.disabled = true;
        play.textContent = 'Finished';
        document.querySelector('#proof')!.textContent = 'Seed ' + final.seed + ' · ' + final.checksum;
        if (handover && final.world) {
          worldResult = final.world;
          leave!.textContent = 'Back to the career with the result';
        }
        hud?.finish(final);
        if (worldResult) leave!.focus();
        if (overlap || championship) {
          if (overlap && !reports) throw Error('Missing second result');
          status.textContent = 'Verifying result…';
          void (overlap ? overlap.finish(reports!) : championship!.finish(final)).then(message => {
            if (overlap) {
              params.set('rev', String(overlap.ref.revision));
              history.replaceState(null, '', '?' + params);
              document.querySelector('#restart')!.textContent = 'Replay';
            }
            status.textContent = message;
            console.info((overlap ? 'Paired result ' : 'M3 result ') + final.checksum);
            document.querySelector('#proof')!.setAttribute('data-verified', 'true');
          }).catch(fail);
        } else if (exhibition) {
          console.info((stock ? 'Gen 4 result ' : mixed ? trackName + ' result ' : prototypes ? 'LMP900 result ' : 'M6 result ') + JSON.stringify(final));
          document.querySelector('#proof')!.setAttribute('data-verified', 'true');
        } else console.info((strategy ? 'M2 result ' : 'M1 result ') + JSON.stringify(final));
      }
    } catch (error) { fail(error); }
    finally { if (!failed) requestAnimationFrame(render); }
  }
  requestAnimationFrame(render);
}
watch().catch(error => {
  status.textContent = 'Race failed · ' + String(error);
  console.error(error);
});
