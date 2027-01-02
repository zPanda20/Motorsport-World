// The playlist's page and player. A strip on top, the race's own screen below it, and a sheet to draw on. The race
// screens know nothing of it: they are pages of this same address, so the player presses their own buttons.
import { data } from '../../universe/api.ts';
import { raceScreens } from '../raceScreens.ts';
import { html, none } from '../career/html.ts';
import { all, canListen, forget, keep, listen, pack, type Stamp, type Voice } from './notes.ts';
import { raceOf, races, type PlaylistRace } from './races.ts';
import './playlist.css';

const KEY = 'motorsport-world-playlist';
/** `next` is the place in the list to go on from, `speed` the chosen step of a race screen's speeds. */
type Progress = { next: number; speed: number; seen: Record<string, 'watched' | 'skipped'>; voice: boolean; write: boolean; share: boolean };
const progress: Progress = { next: 0, speed: 0, seen: {}, voice: true, write: true, share: true, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
const save = () => localStorage.setItem(KEY, JSON.stringify(progress));
const stateOf = (r: PlaylistRace): 'watched' | 'skipped' | 'not watched' => progress.seen[r.id] ?? 'not watched';
const time = (minutes: number) => minutes < 60 ? Math.round(minutes) + ' min' : Math.floor(minutes / 60) + ' h ' + Math.round(minutes % 60) + ' min';

export function playlistPage(root: HTMLElement) {
  let trouble = '', sure = false;
  const draw = () => {
    const left = races.filter(r => stateOf(r) === 'not watched'), next = races[progress.next];
    const tick = (name: 'voice' | 'write' | 'share', label: string, off = false) => html`<label><input type="checkbox" data-tick="${name}"${progress[name] && !off ? html` checked` : none}${off ? html` disabled` : none}> ${label}</label>`;
    root.innerHTML = String(html`<div class="content playlist-page"><h1>The playlist</h1>
      <p class="lead">${races.length} short races, one on every track, every class in turn. ${left.length ? left.length + ' to go, about ' + time(left.reduce((n, r) => n + r.minutes, 0)) + ' at normal speed.' : 'You have seen them all.'}</p>
      ${trouble ? html`<p class="bad" role="alert">${trouble}</p>` : none}
      <p><button class="main" data-race="${next ? next.n - 1 : 0}">${!next ? 'Start again' : progress.next ? 'Go on with race ' + next.n : 'Start'}</button></p>
      <p class="ticks">${tick('voice', 'Record my voice')}${tick('write', canListen ? 'Write down what I say, in English (Chrome sends the sound to Google for this)' : 'Write down what I say (only Chrome can do this)', !canListen)}
        ${tick('share', 'Share this tab, so that a drawing keeps the whole screen')}</p>
      <p class="quiet"><strong>D</strong> pauses the race so that you can draw on it. <strong>Page Down</strong> is the next race, <strong>Page Up</strong> the one before. Everything stays in this browser until you save it.</p>
      <p class="files"><button data-save>Save my notes</button> <button data-forget>${sure ? 'Yes, delete all notes and start over' : 'Start over'}</button> <span role="status"></span></p>
      <table class="list"><thead><tr><th class="num">No.</th><th>Track</th><th>Cars</th><th class="num">Laps</th><th></th><th></th></tr></thead><tbody>${races.map(r => html`<tr${r === next ? html` class="chosen"` : none}>
        <td class="pos">${r.n}</td><td>${r.track}</td><td>${r.cars}</td><td class="num">${r.laps}</td><td class="quiet">${({ watched: 'Watched', skipped: 'Skipped', 'not watched': '' })[stateOf(r)]}</td>
        <td class="end"><button data-race="${r.n - 1}">Watch</button></td></tr>`)}</tbody></table></div>`);
  };
  root.onchange = e => { const f = e.target as HTMLInputElement; if (f.dataset.tick) { progress[f.dataset.tick as 'voice'] = f.checked; save(); } };
  root.onclick = async e => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    const say = (text: string) => { const out = root.querySelector('.files [role=status]'); if (out) out.textContent = text; };
    if (b.dataset.race) { trouble = await play(Number(b.dataset.race)); draw(); }
    else if (b.dataset.save !== undefined) {
      say('One moment');
      try {
        const list = await all(), { notes, voice } = await pack(list, races.map(r => ({ ...r, state: stateOf(r) })));
        const day = new Date().toISOString().slice(0, 10);
        download(notes, `playlist-notes-${day}.zip`);
        if (voice) setTimeout(() => download(voice, `playlist-voice-${day}.zip`), 1500);
        const count = (kind: string) => list.filter(x => x.kind === kind).length;
        say(`Saved to your downloads: ${count('text')} spoken lines, ${count('picture')} drawings${voice ? ', and your voice in a second file' : ''}.`);
      } catch (error) { say('Not saved: ' + error); }
    } else if (b.dataset.forget !== undefined) {
      if (sure) { await forget(); Object.assign(progress, { next: 0, seen: {} }); save(); }
      sure = !sure;
      draw();
    }
  };
  draw();
}

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/** The race screen that is open, whichever of the three it is, through its own buttons. */
function screenOf(stage: HTMLElement) {
  const doc = stage.querySelector('iframe')?.contentDocument, view = doc?.defaultView;
  const button = doc?.querySelector<HTMLButtonElement>('#play, #pause');
  if (!doc || !view || !button) return;
  const text = (at: string) => doc.querySelector(at)?.textContent?.trim() ?? '';
  const viewer = button.id === 'play' && !!doc.querySelector('#tv'), rallyx = button.id === 'play' && !viewer;
  return {
    doc, view, button,
    ready: viewer ? !button.disabled : rallyx ? doc.body.dataset.ready === '1' : text('#clock') !== '',
    running: viewer ? button.textContent === 'Pause' : rallyx ? !button.textContent!.includes('▶') : button.textContent === 'Pause',
    over: viewer ? button.textContent === 'Finished' : !!doc.querySelector(rallyx ? '#results:not([hidden])' : '.results:not([hidden])'),
    failed: viewer && text('output').startsWith('Race failed'),
    clock: viewer ? text('output') : [text('#lap'), text('#clock')].filter(Boolean).join(' · '),
    speeds: [...doc.querySelectorAll<HTMLButtonElement>('[data-speed]')],
  };
}
const AFTER = 15;                                         // seconds between a result and the next race

/** Plays from this place in the list. Comes back when the player goes to the list, with what went wrong, if anything. */
async function play(from: number): Promise<string> {
  let shared: MediaStream | undefined, voice: Voice | undefined, trouble = '';
  const film = document.createElement('video');
  film.muted = true;
  // Both questions of the browser come first, while the click still counts. A no is fine: the races play all the same.
  if (progress.share) try {
    shared = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 5 }, audio: false, preferCurrentTab: true } as DisplayMediaStreamOptions);
    film.srcObject = shared;
    await film.play();
  } catch { shared = undefined; }

  const box = document.createElement('div');
  box.className = 'race-host playlist';
  box.innerHTML = String(html`<header><button data-do="list">List</button><button data-do="back">Back</button><button data-do="next">Next</button>
    <p><b></b><span></span></p><output></output><p class="mic"><i></i><span></span></p><button data-do="draw" class="hot" title="Pause and draw (D)">Pause and draw</button></header>
    <div class="stage"></div>
    <div class="poster"><small></small><strong></strong><span></span><p></p></div>
    <div class="sheet" hidden><canvas></canvas><div><button data-do="undo">Undo</button><button data-do="throw">Don’t keep</button><button data-do="keep" class="hot">Keep and go on (D)</button></div></div>`);
  document.body.append(box);
  const $ = <T extends Element = HTMLElement>(at: string) => box.querySelector<T>(at)!;
  const stage = $('.stage'), sheet = $('.sheet'), pad = $<HTMLCanvasElement>('.sheet canvas'), poster = $('.poster'), mic = $('.mic span');
  // Keep a laptop from going to sleep in the middle of a race.
  const awake = navigator.wakeLock?.request('screen').catch(() => undefined);

  let at = from, started = false, ended = 0, stay = false, asked = false, hooked: Window | undefined, run = 0;
  let sketch: { lines: [number, number][][]; shot?: CanvasImageSource & { width: number; height: number }; stamp: Stamp; was: boolean } | undefined;
  const race = () => races[at]!;
  const stamp = (): Stamp => ({ race: race().id, at: Date.now(), clock: ended ? 'after the finish' : started && screenOf(stage)?.clock || 'before the start' });
  let close: () => void;
  const closed = new Promise<void>(done => { close = done; });

  async function open(to: number) {
    const mine = ++run;
    if (sketch) await endSketch(true);
    if (mine !== run) return;
    if (to >= races.length) { progress.next = races.length; save(); return close(); }
    at = Math.max(0, to);
    progress.next = at;
    save();
    started = stay = asked = false;
    ended = 0;
    stage.replaceChildren();
    $('header p b').textContent = `${race().n}/${races.length} ${race().track}`;
    $('header p span').textContent = race().cars;
    $('.poster small').textContent = `Race ${race().n} of ${races.length}`;
    $('.poster strong').textContent = race().track;
    $('.poster span').textContent = `${race().cars}, ${race().laps} laps`;
    $('.poster p').textContent = '';
    poster.hidden = false;
    voice?.cut();
    await new Promise(r => setTimeout(r, 60));            // the poster first: making a world takes a second
    if (mine !== run) return;
    try {
      const made = raceOf(race());
      if (typeof made === 'string') {
        const frame = document.createElement('iframe');
        frame.allow = 'fullscreen';
        frame.src = new URL(made, document.baseURI).href;
        stage.append(frame);
        return;
      }
      const screen = await raceScreens[made.ticket.screen]!();
      if (mine !== run) return;
      await screen.open(made.ticket, stage, { data, world: made.world });
      if (mine === run) go(1);                            // left by the race screen's own button
    } catch (error) { if (mine === run) broken(error); }
  }
  const broken = (error: unknown) => { poster.hidden = false; $('.poster p').textContent = 'This race doesn’t open: ' + error + '. Go on with Next.'; console.error(error); };
  function go(by: 1 | -1) {
    if (by > 0) progress.seen[race().id] = ended ? 'watched' : progress.seen[race().id] ?? 'skipped';
    void open(at + by);
  }

  // ── a few times a second: start the race, see how it goes, go on after it ──
  const beat = setInterval(() => {
    const event = stage.querySelector('.rxe');
    if (event && !event.querySelector('iframe')) {        // RallyX's page around its races: only the first one is for us
      if (asked) return go(1);
      asked = true;
      return event.querySelector<HTMLButtonElement>('button.go')?.click();
    }
    const now = screenOf(stage);
    if (voice) $('.mic i').style.setProperty('--level', String(Math.min(1, voice.level() * 3)));
    if (!now) return;
    if (hooked !== now.view) { hooked = now.view; now.view.addEventListener('keydown', keys, true); }
    if (now.failed && poster.hidden) return broken(now.clock);
    if (!started) {
      if (!now.ready) return;
      started = true;
      poster.hidden = true;
      now.speeds[Math.min(progress.speed, now.speeds.length - 1)]?.click();
      if (!now.running) now.button.click();
      return;
    }
    const speed = now.speeds.findIndex(b => b.classList.contains('active') || b.getAttribute('aria-pressed') === 'true');
    if (speed >= 0 && speed !== progress.speed && !ended) { progress.speed = speed; save(); }
    if (now.over && !ended) { ended = Date.now(); progress.seen[race().id] = 'watched'; save(); }
    if (ended && !sketch && !stay) {
      const left = Math.ceil(AFTER - (Date.now() - ended) / 1000);
      $('output').innerHTML = String(html`Next race in ${Math.max(0, left)} <button data-do="stay">Stay</button>`);
      if (left <= 0) go(1);
    } else $('output').textContent = now.clock;
  }, 250);

  // ── drawing ──
  const nextFrame = (view: Window) => new Promise(r => view.requestAnimationFrame(r));
  /** What the race shows now. The shared tab has all of it; without it there is only the 3D picture, and only right after it is drawn. */
  async function photo(now: NonNullable<ReturnType<typeof screenOf>>) {
    const out = document.createElement('canvas'), area = stage.getBoundingClientRect(), ink = out.getContext('2d')!;
    if (shared?.active && film.videoWidth && shared.getVideoTracks()[0]!.getSettings().displaySurface === 'browser') {
      if (now.running) now.button.click();
      await new Promise(r => setTimeout(r, 450));         // until the shared picture has caught up
      const k = film.videoWidth / innerWidth;
      [out.width, out.height] = [area.width * k, area.height * k];
      ink.drawImage(film, area.left * k, area.top * k, out.width, out.height, 0, 0, out.width, out.height);
      return out;
    }
    const picture = [...now.doc.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!picture) return;
    if (!now.running && !now.button.disabled) now.button.click();
    await nextFrame(now.view);
    await nextFrame(now.view);
    [out.width, out.height] = [picture.width, picture.height];
    ink.drawImage(picture, 0, 0);
    if (!now.button.disabled) now.button.click();
    return out;
  }
  const strokes = (ink: CanvasRenderingContext2D, w: number, h: number) => {
    ink.lineCap = ink.lineJoin = 'round';
    for (const [colour, width] of [['#14060c', 9], ['#ff3d7f', 5]] as const) for (const line of sketch!.lines) {
      ink.strokeStyle = colour;
      ink.lineWidth = width * w / 1400;
      ink.beginPath();
      for (const [x, y] of line.length > 1 ? line : [line[0]!, line[0]!]) ink.lineTo(x * w, y * h);
      ink.stroke();
    }
  };
  const show = () => { const ink = pad.getContext('2d')!; ink.clearRect(0, 0, pad.width, pad.height); strokes(ink, pad.width, pad.height); };
  let snapping = false;
  async function beginSketch() {
    const now = screenOf(stage);
    if (!now || !started || snapping) return;
    snapping = true;
    try {
      const was = now.running && !now.over, when = stamp(), shot = await photo(now);
      if (!screenOf(stage)) return;
      sketch = { lines: [], shot, stamp: when, was };
      sheet.hidden = false;
      [pad.width, pad.height] = [pad.clientWidth * devicePixelRatio, pad.clientHeight * devicePixelRatio];
      focus();
    } finally { snapping = false; }
  }
  async function endSketch(kept: boolean) {
    const now = screenOf(stage), { lines, shot, stamp: when, was } = sketch!;
    if (kept && lines.length) {
      const out = document.createElement('canvas'), w = out.width = shot?.width ?? pad.width, h = shot?.height ?? pad.height, foot = Math.round(w / 40), ink = out.getContext('2d')!;
      out.height = h + foot;
      ink.fillStyle = '#15191d';
      ink.fillRect(0, 0, w, out.height);
      if (shot) ink.drawImage(shot, 0, 0);
      strokes(ink, w, h);
      ink.fillStyle = '#fff';
      ink.font = `600 ${Math.round(foot * 0.55)}px sans-serif`;
      ink.fillText(`${race().n}. ${race().track} · ${race().cars} · ${when.clock}`, foot * 0.5, h + foot * 0.7);
      const blob = await new Promise<Blob | null>(done => out.toBlob(done, 'image/jpeg', 0.88));
      if (blob) await keep({ ...when, kind: 'picture', blob }).catch(error => { mic.textContent = 'Drawing not saved: ' + error; });
    }
    sketch = undefined;
    sheet.hidden = true;
    if (ended) ended = Date.now();
    if (was && now && !now.running && !now.button.disabled) now.button.click();
    stage.querySelector('iframe')?.contentWindow?.focus();
  }
  const spot = (e: PointerEvent): [number, number] => { const r = pad.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  pad.onpointerdown = e => { pad.setPointerCapture(e.pointerId); sketch?.lines.push([spot(e)]); if (sketch) show(); };
  pad.onpointermove = e => { if (!sketch || !pad.hasPointerCapture(e.pointerId)) return; for (const p of e.getCoalescedEvents?.() ?? [e]) sketch.lines.at(-1)?.push(spot(p)); show(); };

  // ── keys and buttons ──
  const act: Record<string, () => void> = {
    list: () => close(), back: () => go(-1), next: () => go(1), stay: () => { stay = true; },
    draw: () => void (sketch ? endSketch(true) : beginSketch()), keep: () => void endSketch(true), throw: () => void endSketch(false),
    undo: () => { sketch?.lines.pop(); if (sketch) show(); },
  };
  function keys(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const to = { d: 'draw', D: 'draw', PageDown: 'next', PageUp: 'back', ...(sketch ? { Escape: 'throw', Enter: 'keep' } : {}) }[e.key];
    if (!to) return;
    e.preventDefault();
    e.stopPropagation();
    act[to]!();
  }
  addEventListener('keydown', keys, true);
  box.onclick = e => { const name = (e.target as HTMLElement).closest<HTMLElement>('[data-do]')?.dataset.do; if (name) act[name]!(); };
  addEventListener('hashchange', () => close(), { once: true });

  if (progress.voice) try {
    voice = await listen({ write: progress.write, stamp, heard: text => { mic.textContent = text.slice(-60); mic.classList.remove('off'); }, trouble: text => { mic.textContent = text; mic.classList.add('off'); } });
    mic.textContent = 'Recording';
  } catch (error) { mic.textContent = 'No microphone: your voice isn’t recorded'; mic.classList.add('off'); console.warn(error); }
  else mic.textContent = 'Your voice isn’t recorded';
  void navigator.storage?.persist?.();
  void open(from);

  await closed;
  run++;
  if (sketch) await endSketch(true).catch(error => { trouble = String(error); });
  clearInterval(beat);
  removeEventListener('keydown', keys, true);
  voice?.stop();
  shared?.getTracks().forEach(t => t.stop());
  void awake?.then(lock => lock?.release());
  box.remove();
  return trouble;
}
