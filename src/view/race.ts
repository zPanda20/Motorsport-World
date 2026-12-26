import { TimelineBuffer, standingsAt, sampleChannel, sampleCar, leaderLap, TICK_RATE } from 'race-manager-3d-engine';
import { LiveDirector, PlaybackClock, REACH, buildCameraSpots, trackWorld, type Shot } from 'race-manager-3d-engine/director';
import { CameraRig, CarField, Effects } from 'race-manager-3d-engine/render';
import { setup, teams } from '../race/grid.ts';
import type { RaceSummary, WorkerReply, WorkerRequest } from '../race/protocol.ts';
import { circuit } from './circuit.ts';
import { loadField } from './factory.ts';
import './race.css';

document.body.innerHTML = `
<main>
  <canvas aria-label="Hockenheim race"></canvas>
  <aside>
    <strong>Hockenheim · C1 · Dry</strong>
    <output>Loading 12 cars and circuit…</output>
    <nav>
      <button id="play" disabled>Start race</button>
      <select aria-label="Playback speed">${[1, 3, 6, 12, 30].map(n => '<option value="'+n+'">'+n+'×</option>').join('')}</select>
      <button id="restart">Restart</button>
    </nav>
    <button id="tv">Auto TV</button> · Select a driver to follow
    <div id="focus"></div>
    <div id="rows"></div>
    <small id="proof"></small>
  </aside>
  <footer>Shape © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>
    (ODbL) via Protomaps · Heights <a href="https://www.lgl-bw.de/">LGL</a>
    (<a href="https://www.govdata.de/dl-de/by-2-0">dl-de/by-2-0</a>) via Mapterhorn</footer>
</main>`;
const status = document.querySelector('output')!;
const play = document.querySelector<HTMLButtonElement>('#play')!;
const speed = document.querySelector('select')!;
const focus = document.querySelector('#focus')!;
const clock = new PlaybackClock();
clock.paused = true;
let follow: number | null = null;
let dirty = true;

const rows = setup.entries.map(({ driver, model }, i) => {
  const button = document.createElement('button');
  button.title = teams[model].name;
  button.innerHTML = `<span></span><span>#${driver.number}</span><span>${driver.name}<small>${model}</small></span><span></span>`;
  button.onclick = () => { follow = i; dirty = true; };
  document.querySelector('#rows')!.append(button);
  return button;
});
document.querySelector<HTMLButtonElement>('#restart')!.onclick = () => location.reload();
document.querySelector<HTMLButtonElement>('#tv')!.onclick = () => { follow = null; dirty = true; };
speed.onchange = () => { clock.speed = Number(speed.value); };
play.onclick = () => {
  clock.paused = !clock.paused;
  play.textContent = clock.paused ? 'Resume' : 'Pause';
  dirty = true;
};

function time(s: number) {
  const ms = Math.round(s * 1000);
  return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0');
}

function timing(tl: TimelineBuffer, car: number, mode: string, result?: RaceSummary) {
  const state = result ? 'Results' : 'Lap ' + leaderLap(tl, clock.t) + ' / ' + setup.laps;
  status.textContent = state + ' · ' + time(clock.t);
  const driver = setup.entries[car].driver;
  const kph = Math.round(sampleCar(tl, clock.t, car).speed * 3.6);
  const condition = sampleChannel(tl, clock.t, car, 'off') > 0 ? ' · Grass'
    : sampleChannel(tl, clock.t, car, 'tow') >= 0.01 ? ' · Tow' : '';
  focus.textContent = `${mode} · #${driver.number} ${driver.code} · ${kph} km/h${condition}`;
  for (const r of result?.classification ?? standingsAt(tl, clock.t)) {
    const row = rows[r.car];
    row.style.order = String(r.position);
    row.setAttribute('aria-pressed', String(r.car === car));
    row.children[0].textContent = String(r.position);
    row.children[3].textContent = 'status' in r
      ? r.status === 'finished' ? time(r.totalTime!) : 'DNF'
      : r.retired ? 'DNF' : r.finished ? 'Finished' : r.position === 1 ? 'Leader'
      : r.gap === null || sampleCar(tl, clock.t, r.car).progress < 0 ? '—' : '+' + r.gap.toFixed(2);
  }
}

async function watch() {
  const canvas = document.querySelector('canvas')!;
  const worker = new Worker(new URL('../race/worker.ts', import.meta.url), { type: 'module' });
  let tl: TimelineBuffer | undefined;
  let result: RaceSummary | undefined;
  let pending = true;
  let failed = false;
  function fail(error: unknown) {
    worker.terminate();
    failed = true;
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
        for (const f of data.frames) tl!.addFrame(f.tick, f.frame);
        tl!.addEvents(data.events);
        if (data.result) {
          result = data.result;
          tl!.finish(result.classification);
          worker.terminate();
        }
      }
      pending = false;
    } catch (error) { fail(error); }
  };
  const { track, stage, solids, horizon } = circuit(canvas);
  stage.renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
  const spots = buildCameraSpots(track, trackWorld(track, solids));
  const effects = new Effects();
  stage.scene.add(effects.object);
  const field = new CarField(stage.scene, effects, track);
  const rig = new CameraRig(stage, track, spots, effects, { chase: 8, rear: 7 });
  try { field.setCars(await loadField()); } catch (error) { return fail(error); }
  let director: LiveDirector | undefined;
  let previous: Shot | undefined;
  let lostSpot = false;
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
      if (!pending && !result && tl.newest - clock.t < 2 + clock.speed / 2) {
        const tick = Math.ceil((clock.t + 4 + clock.speed) * TICK_RATE);
        worker.postMessage({ type: 'advance', tick } satisfies WorkerRequest);
        pending = true;
      }
      if (tl.newest === 0) return;
      if (!director) {
        director = new LiveDirector(tl, track, spots);
        play.disabled = false;
      }
      clock.end = tl.newest;
      const elapsed = clock.advance(dt);
      const final = result && clock.finished ? result : undefined;
      if (!dirty && !elapsed && !(final && !play.disabled)) return;
      stage.resize();
      const shot = director.update(clock.t, elapsed ? dt : 0);
      const car = follow ?? shot.car;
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
      // Fixed rigs interpolate at infinite rate. At dt=0 that would produce NaN.
      if (elapsed === 0 || elapsed > 0.18) rig.snap();
      field.update(tl, clock.t, elapsed);
      // The pole sitter and the other lane must both fit past the timing line.
      const start = follow === null && !lostSpot && shot.cam === 'start';
      stage.camera.zoom = Math.min(start ? 0.74 : 1, stage.camera.aspect / (start ? 2 : 1.15));
      rig.update(tl, clock.t, car, elapsed);
      if (!stage.camera.position.toArray().every(Number.isFinite) ||
          !stage.camera.quaternion.toArray().every(Number.isFinite)) throw Error('Invalid camera pose');
      horizon.position.x = stage.camera.position.x;
      horizon.position.z = stage.camera.position.z;
      stage.renderer.render(stage.scene, stage.camera);
      if (dirty || now - lastTiming >= 100 || final) {
        timing(tl, car, follow === null ? 'TV · ' + (lostSpot ? 'chase' : shot.cam) : 'Follow', final);
        lastTiming = now;
      }
      dirty = false;
      if (final && !play.disabled) {
        clock.paused = true;
        play.disabled = speed.disabled = true;
        play.textContent = 'Finished';
        document.querySelector('#proof')!.textContent = 'Seed ' + final.seed + ' · ' + final.checksum;
        console.info('M1 result ' + JSON.stringify(final));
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
