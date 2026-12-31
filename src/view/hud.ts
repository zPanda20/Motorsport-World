// The race screen of a race of the alpha world: what lies over the picture. The layout is the one Luke is used to
// from other racing managers (timing on the left, the track on the right, a panel for each of the team's cars at the
// bottom), in the career's race poster look. It only reads the timeline and never touches the race.
// src/view/race.ts owns the clock, the camera and every button with an id; docs/RACE-SCREEN.md says what is where.
import { Vector3, type Camera, type Object3D } from 'three';
import { TICK_RATE, sampleCar, sampleChannel, type RaceEvent, type Standing, type TimelineBuffer, type Track } from 'race-manager-3d-engine';
import type { World } from '../universe/types.ts';
import type { RaceSummary } from '../race/protocol.ts';
import { interval } from './broadcast.ts';
import { posterStyle, safe } from './career/art.ts';
import type { CarState, ViewEntry, WorldView } from './worldRace.ts';
import '@fontsource/anton/latin.css';
import '@fontsource/anton/latin-ext.css';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource/silkscreen/latin-400.css';
import './hud.css';

const escape = (s: string) => s.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
/** The family name in capitals, as on television. */
export const surname = (name: string) => (name.split(' ').slice(1).join(' ') || name).toUpperCase();
const lapTime = (s: number) => Math.floor(s / 60) + ':' + (s % 60).toFixed(3).padStart(6, '0');
const TYRES = [['S', 'Soft', '#ff4b4b'], ['M', 'Medium', '#ffd23c'], ['H', 'Hard', '#f4f5f6'], ['I', 'Inter', '#43c96b'], ['W', 'Wet', '#4aa3ff']] as const;
/** A class wears the same colour in the timing, on the map and on the tags. Quickest first. */
const CLASS_COLOURS = ['#5ad1ff', '#ffb02e', '#8be36b'];

export const SPEEDS = [1, 3, 6, 12, 30];

export type HudOptions = {
  world: WorldView;
  /** The cars the player makes calls for, as they stand in the field. Empty: watching only. */
  mine: number[];
  /** The career's own world, for the drivers' faces. */
  people?: World;
  leaves: boolean;
  /** The parts only some races have, written by race.ts. */
  parts: { flags: string; jumps: string; filter: string; footer: string };
};

export function hudMarkup({ world, mine, leaves, parts }: HudOptions, loading: string) {
  const { title, trackName, field } = world;
  const cards = mine.length ? mine : [-1];
  return `<main class="hud${mine.length ? '' : ' watching'}" data-cards="${cards.length}">
  <canvas aria-label="${escape(trackName)} race"></canvas>
  <div class="tags" aria-hidden="true"></div>
  <header>
    ${leaves ? '<button id="leave"><span aria-hidden="true">‹</span> Back to the career</button>' : ''}
    <h1>${escape(trackName)}</h1>
    <p>${escape(title)}</p>
  </header>
  <section class="tower" aria-label="Timing">
    <div class="tools">${parts.filter}<button id="gap" title="Switch between gap to leader and interval to car ahead">Gap to leader</button></div>
    <div id="class-timing"></div>
    <div id="rows" role="group" aria-label="Select a driver to follow"></div>
  </section>
  <div class="news"><div class="flags">${parts.flags}<div id="safety" role="status" hidden>Safety car</div></div><ol aria-label="Race news"></ol></div>
  <section class="track" aria-label="Track">
    <div class="sky"><span id="weather" role="status">${field.weather === 'dry' ? 'Dry' : ''}</span>
      <details id="keys"><summary aria-label="Help">?</summary><div>
        <p><kbd>Shift</kbd> <kbd>Space</kbd> starts or pauses. <kbd>Esc</kbd> returns to the TV cameras.</p>
        ${mine.length ? '<p>The letter on a call is its key: Q to P for the first car, A to ; for the second, Z to / for a third.</p>' : ''}
        <p>Pick a driver in the timing to follow them. There, ↑ and ↓ move by position, Home and End jump, Enter follows.</p>
        <p>With reduced motion the race starts at 1× following a single car.</p>
        <button id="restart">Restart the race</button> <small id="proof" role="status"></small>
      </div></details></div>
    <svg class="map" aria-hidden="true"></svg>
  </section>
  <section class="deck" id="calls" aria-label="Race controls">
    ${cards.map((_, i) => `<article class="card" data-card="${i}"></article>`).join('')}
    <div class="centre">
      <div class="shots"><button id="tv" aria-keyshortcuts="Escape">Auto TV</button><button id="battle" disabled>No close battle</button>${parts.jumps}</div>
      <div id="focus"></div>
      <output aria-live="off">${loading}</output>
      <nav aria-label="Playback">
        <button id="play" aria-keyshortcuts="Shift+Space" disabled>Start race</button>
        <span role="group" aria-label="Playback speed">${SPEEDS.map(n => `<button data-speed="${n}">${n}×</button>`).join('')}</span>
        <select hidden>${SPEEDS.map(n => `<option value="${n}">${n}×</option>`).join('')}</select>
      </nav>
      <small id="called" role="status"></small>
    </div>
  </section>
  <section class="over" hidden></section>
  <footer>${parts.footer}</footer>
</main>`;
}

/** The cells a row of the timing has here beside race.ts's own four: position, number, name and gap. */
export function hudRow(row: HTMLElement, entry: ViewEntry, classes: string[] | undefined) {
  row.children[2].innerHTML = `<b>${escape(surname(entry.driver.name))}</b><small></small>`;
  const [a, b] = safe(entry.colours);
  const at = classes?.indexOf(entry.classId) ?? -1;
  row.insertAdjacentHTML('beforeend', `<i class="paint" style="background:linear-gradient(${a} 55%, ${b} 55%)"></i><i class="move"></i><i class="tyre"></i>` +
    (at < 0 ? '' : `<i class="cls" style="--cls:${CLASS_COLOURS[at % 3]}">${escape(entry.classId.toUpperCase())}</i>`));
}

type Now = { tl: TimelineBuffer; t: number; car: number; order: Standing[]; crossed: ReadonlySet<number>; result?: RaceSummary; safety: boolean };

export function createHud(root: HTMLElement, options: HudOptions, follow: (car: number) => void) {
  const { world, mine, people } = options;
  const entries = world.field.entries;
  const own = new Set(mine);
  const $ = <T extends Element>(selector: string) => root.querySelector<T>(selector)!;
  const classes = world.classes && world.classes.length > 1 ? world.classes : undefined;
  const classColour = (car: number) => classes ? CLASS_COLOURS[classes.indexOf(entries[car].classId) % 3] : '';
  const laps = world.field.laps;
  root.classList.toggle('classes', !!classes);

  // ── speed: buttons over race.ts's own list ──
  const speed = $<HTMLSelectElement>('nav select');
  const speeds = [...root.querySelectorAll<HTMLButtonElement>('[data-speed]')];
  for (const b of speeds) b.onclick = () => { speed.value = b.dataset.speed!; speed.dispatchEvent(new Event('change')); showSpeed(); };
  function showSpeed() {
    for (const b of speeds) { b.setAttribute('aria-pressed', String(b.dataset.speed === speed.value)); b.disabled = speed.disabled; }
  }
  showSpeed();

  // ── the drivers' faces, drawn once each ──
  const faces = new Map<number, string>();
  let draw: ((car: number) => string) | undefined;
  if (people) void Promise.all([import('./career/portraits/faces.ts'), import('./career/portraits/draw.ts')]).then(([{ portraitOf }, { drawPortrait }]) => {
    draw = car => {
      const p = people.people[entries[car].driver.id];
      return p ? 'data:image/svg+xml,' + encodeURIComponent(drawPortrait(portraitOf(people, p, entries[car].org), 'head')) : '';
    };
    for (const card of cards) if (card.car >= 0) face(card);
  });
  function face(card: Card) {
    if (!draw) return;
    if (!faces.has(card.car)) faces.set(card.car, draw(card.car));
    const src = faces.get(card.car)!;
    card.face.hidden = !src;
    if (src) card.face.src = src;
  }

  // ── a panel for each of the player's cars; watching, one for the car on air ──
  type Card = { root: HTMLElement; car: number; face: HTMLImageElement; put(name: string, text: string): void; ring: HTMLElement; bar: HTMLElement };
  const cards = [...root.querySelectorAll<HTMLElement>('.card')].map((el, i): Card => {
    el.innerHTML = `<button class="who" title="Follow this car"><strong data-f="place"></strong><img class="face" alt="" hidden><span><b data-f="name"></b><small data-f="team"></small></span></button>
      <p class="near"><span><small>Ahead</small> <b data-f="ahead"></b></span><span><small>Behind</small> <b data-f="behind"></b></span></p>
      <dl><div class="tyres"><dt class="ring"><i data-f="tyre"></i></dt><dd><b data-f="life"></b><small data-f="tyreName"></small></dd></div>
        <div class="fuel"><dt class="tank"><i></i></dt><dd><b data-f="fuel"></b><small data-f="fuelName"></small></dd></div>
        <div><dd><b data-f="last"></b><small>Last lap</small></dd></div>
        <div><dd><b data-f="stops"></b><small data-f="plan"></small></dd></div></dl>
      <div class="keys"></div>`;
    const fields = new Map([...el.querySelectorAll<HTMLElement>('[data-f]')].map(f => [f.dataset.f!, f]));
    const card: Card = {
      root: el, car: -1, face: el.querySelector('.face')!, ring: el.querySelector('.ring')!, bar: el.querySelector('.tank')!,
      put(name, text) { const f = fields.get(name)!; if (f.textContent !== text) f.textContent = text; },
    };
    el.querySelector<HTMLElement>('.who')!.onclick = () => { if (card.car >= 0) follow(card.car); };
    if (mine.length) seat(card, mine[i]);
    return card;
  });
  function seat(card: Card, car: number) {
    if (card.car === car) return;
    card.car = car;
    const e = entries[car];
    card.root.style.cssText = posterStyle(e.colours);
    card.root.setAttribute('aria-label', e.driver.name);
    card.put('name', surname(e.driver.name));
    card.put('team', '#' + e.driver.number + ' · ' + e.teamName);
    face(card);
  }

  function showCard(card: Card, now: Now) {
    const { tl, t, order, crossed, result } = now;
    const read = (channel: string) => tl.channels.includes(channel) ? sampleChannel(tl, t, card.car, channel) : 0;
    // The place among all cars, and in a race of several classes the place in the car's own.
    const group = classes ? order.filter(r => entries[r.car].classId === entries[card.car].classId) : order;
    const at = group.findIndex(r => r.car === card.car);
    const row = group[at];
    if (!row) return;
    const before = card.root.querySelector<HTMLElement>('[data-f=place]')!;
    if (before.textContent && before.textContent !== String(at + 1)) {
      before.classList.remove('flip');
      void before.offsetWidth;
      before.classList.add('flip');
    }
    card.put('place', String(at + 1));
    card.root.classList.toggle('out', row.retired);
    card.root.classList.toggle('onair', now.car === card.car);
    const all = order.findIndex(r => r.car === card.car);
    const gapTo = (other: Standing | undefined, behind: boolean) => {
      if (!other || result) return other ? '#' + entries[other.car].driver.number + ' ' + entries[other.car].driver.code : '—';
      const [first, second] = behind ? [row, other] : [other, row];
      const known = first.gap !== null || first.position === 1;
      const gap = second.position === first.position + 1 ? interval(order, second, crossed)
        : known && second.gap !== null && !first.retired && !second.retired ? second.gap - (first.gap ?? 0) : null;
      return entries[other.car].driver.code + (gap === null || second.retired ? '' : ' ' + (behind ? '+' : '−') + gap.toFixed(gap < 1 ? 2 : 1));
    };
    card.put('ahead', gapTo(group[at - 1], false));
    card.put('behind', gapTo(group[at + 1], true));
    const s: CarState = world.state(read);
    const tyre = s.tyre === undefined ? undefined : TYRES[s.tyre];
    const life = Math.max(0, Math.min(1, 1 - s.wear));
    card.put('tyre', tyre?.[0] ?? '');
    card.put('life', Math.round(life * 100) + '%');
    card.put('tyreName', tyre ? tyre[1] + ' tyres' : 'Tyres');
    card.ring.style.setProperty('--left', String(life));
    card.ring.style.setProperty('--tyre', tyre?.[2] ?? '#f4f5f6');
    card.ring.classList.toggle('low', life < 0.3);
    if (s.fuel) {
      // Fuel in laps is measured against the laps still to go, a tank against a full one.
      const togo = Math.max(1, laps - row.lap + 1);
      card.put('fuel', s.fuel.laps !== undefined ? s.fuel.laps.toFixed(1) + (card.root.offsetWidth > 380 ? ' laps' : '') : Math.round(s.fuel.tank! * 100) + '%');
      card.bar.style.setProperty('--left', String(Math.max(0, Math.min(1, s.fuel.tank ?? s.fuel.laps! / togo))));
    } else card.put('fuel', '—');
    card.put('fuelName', s.note ?? 'Fuel');
    card.root.classList.toggle('lifting', !!s.note);
    const last = read('lastLap');
    card.put('last', last > 0 ? lapTime(last) : '—');
    card.put('stops', row.onBranch && !result ? 'In the pits' : s.stops === 1 ? '1 stop' : s.stops + ' stops');
    card.put('plan', row.retired ? 'Out of the race' : s.plan ?? (all >= 0 && classes ? 'P' + (all + 1) + ' overall' : 'No stop planned'));
  }

  // ── the track from above ──
  const map = $<SVGSVGElement>('.map');
  let dots: SVGGElement[] = [], pace: SVGGElement | undefined, unit = 1;
  const SVG = 'http://www.w3.org/2000/svg';
  function drawMap(track: Track) {
    const { xs, zs, count } = track.paths.main, step = Math.max(1, Math.round(count / 500));
    const line = [];
    for (let i = 0; i < count; i += step) line.push(xs[i].toFixed(0) + ' ' + zs[i].toFixed(0));
    const [x0, x1] = [Math.min(...xs.slice(0, count)), Math.max(...xs.slice(0, count))], [z0, z1] = [Math.min(...zs.slice(0, count)), Math.max(...zs.slice(0, count))];
    // One unit is a pixel of the usual box, 250 by 190.
    unit = Math.max((x1 - x0) / 220, (z1 - z0) / 160);
    const pad = 13 * unit;
    map.setAttribute('viewBox', [x0 - pad, z0 - pad, x1 - x0 + 2 * pad, z1 - z0 + 2 * pad].map(v => v.toFixed(0)).join(' '));
    const [x, z] = [xs[0], zs[0]], next = Math.min(4, count - 1), long = Math.hypot(xs[next] - x, zs[next] - z) || 1;
    const [nx, nz] = [-(zs[next] - z) / long * 7 * unit, (xs[next] - x) / long * 7 * unit];
    map.innerHTML = `<path class="edge" d="M${line.join('L')}Z"/><path class="road" d="M${line.join('L')}Z"/><path class="line" d="M${x - nx} ${z - nz}L${x + nx} ${z + nz}"/>`;
    // The leader is drawn over the others, the player's own cars over everybody.
    dots = entries.map((e, i) => {
      const g = document.createElementNS(SVG, 'g');
      g.classList.toggle('mine', own.has(i));
      const [a, b] = safe(e.colours);
      g.innerHTML = `<circle r="${(own.has(i) ? 8 : 4.6) * unit}" fill="${classes && !own.has(i) ? classColour(i) : a}" stroke="${own.has(i) ? '#fff' : classes ? '#0d1013' : b}" stroke-width="${(own.has(i) ? 2 : 1.4) * unit}"/><text dy=".36em" font-size="${10 * unit}"></text>`;
      return g;
    });
    for (const [i, g] of dots.entries()) if (!own.has(i)) map.append(g);
    for (const i of mine) map.append(dots[i]);
    pace = document.createElementNS(SVG, 'g');
    pace.innerHTML = `<rect x="${-6 * unit}" y="${-4 * unit}" width="${12 * unit}" height="${8 * unit}" fill="#ffdc4c" stroke="#0d1013" stroke-width="${unit}"/>`;
    pace.setAttribute('visibility', 'hidden');
    map.append(pace);
  }

  // ── tags over the cars: the player's, the one on air and its neighbours ──
  const tags = $<HTMLElement>('.tags');
  const pool = new Map<number, HTMLElement>();
  const point = new Vector3();
  let wanted: { car: number; place: number; full: boolean }[] = [];
  function tagOf(car: number) {
    let el = pool.get(car);
    if (!el) {
      const e = entries[car], [a, b] = safe(e.colours);
      el = document.createElement('div');
      el.className = 'tag' + (own.has(car) ? ' mine' : '');
      el.innerHTML = `<b></b><i style="background:linear-gradient(${a} 55%, ${b} 55%)"></i><span></span>`;
      tags.append(el);
      pool.set(car, el);
    }
    return el;
  }
  function placeTags(camera: Camera, objects: readonly { object: Object3D }[]) {
    const { clientWidth: w, clientHeight: h } = tags;
    const used: [number, number, number][] = [];
    const shown = new Set<number>();
    for (const { car, place, full } of wanted) {
      const object = objects[car]?.object;
      if (!object?.visible) continue;
      point.copy(object.position);
      const far = point.distanceTo(camera.position);
      if (far > (own.has(car) ? 700 : 320)) continue;
      point.y += 1.5;
      point.project(camera);
      if (point.z > 1 || Math.abs(point.x) > 0.98 || Math.abs(point.y) > 0.98) continue;
      const x = (point.x + 1) / 2 * w, foot = (1 - point.y) / 2 * h;
      const wide = full ? 74 : 34;
      // Tags of cars close together stand above each other, and the least important one gives way.
      let y = foot - 26, tries = 0;
      while (tries < 4 && used.some(([ux, uy, uw]) => Math.abs(ux - x) < uw + wide && Math.abs(uy - y) < 26)) { y -= 27; tries++; }
      if (tries === 4 || y < 70) continue;
      used.push([x, y, wide]);
      shown.add(car);
      const el = tagOf(car);
      el.classList.toggle('full', full);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.setProperty('--stem', (foot - y - 12).toFixed(0) + 'px');
      const [b, , span] = el.children;
      const label = full ? surname(entries[car].driver.name) : entries[car].driver.code;
      if (b.textContent !== String(place)) b.textContent = String(place);
      if (span.textContent !== label) span.textContent = label;
      el.hidden = false;
    }
    for (const [car, el] of pool) if (!shown.has(car)) el.hidden = true;
  }

  // ── what just happened ──
  const news = $<HTMLElement>('.news ol');
  let told = 0;
  const name = (car: number) => surname(entries[car].driver.name);
  function story(e: RaceEvent, order: Standing[]): string | undefined {
    const [a, b] = e.cars, near = own.has(a) || own.has(b);
    if (e.type === 'fastest-lap') return name(a) + (e.value ? ' sets the fastest lap · ' + lapTime(e.value) : ' sets the fastest lap');
    if (e.type === 'failure') return name(a) + (e.note === 'crash' ? ' crashes out' : e.note === 'retired' ? ' is out of the race' : ' has a problem');
    if (e.type === 'spin') return near || order.slice(0, 10).some(r => r.car === a) ? name(a) + ' spins' : undefined;
    if (e.type === 'overtake') return e.value === 1 ? name(a) + ' takes the lead' : own.has(a) ? name(a) + ' passes ' + name(b) : own.has(b) ? name(b) + ' loses a place to ' + name(a) : undefined;
    if (e.type === 'pit-in') return near || order[0]?.car === a ? name(a) + ' comes in' : undefined;
    if (e.type === 'penalty') return name(a) + ' gets a penalty';
    return undefined;
  }
  function tell({ tl, t, order }: Now) {
    // Events carry the tick they came out of: those between the last look and now are new. A jump tells nothing.
    if (t > told && t - told < 30) for (const e of tl.events) {
      const at = e.tick / TICK_RATE;
      if (at <= told || at > t) continue;
      const text = story(e, order);
      if (!text) continue;
      // In a pack the lead changes every other second: one line for it, with the latest name.
      const lead = e.type === 'overtake' && e.value === 1 ? 'lead' : '';
      for (const old of [...news.children] as HTMLElement[]) if (old.textContent === text || lead && old.dataset.about === lead) old.remove();
      const li = document.createElement('li');
      li.textContent = text;
      li.dataset.about = lead;
      if (e.cars.some(c => own.has(c))) li.className = 'mine';
      news.prepend(li);
      setTimeout(() => li.remove(), 6000);
      while (news.children.length > 3) news.lastElementChild!.remove();
    }
    told = t;
  }

  const rows = [...root.querySelectorAll<HTMLElement>('#rows > button')];
  let ended = false;
  return {
    drawMap,
    /** Every picture: the dots on the map and the tags over the cars. */
    frame(tl: TimelineBuffer, t: number, camera: Camera, objects: readonly { object: Object3D }[], safetyCar?: { x: number; z: number }) {
      for (const [i, g] of dots.entries()) {
        const s = sampleCar(tl, t, i);
        g.setAttribute('transform', `translate(${s.x.toFixed(1)} ${s.z.toFixed(1)})`);
      }
      pace?.setAttribute('visibility', safetyCar ? 'visible' : 'hidden');
      if (safetyCar) pace!.setAttribute('transform', `translate(${safetyCar.x.toFixed(1)} ${safetyCar.z.toFixed(1)})`);
      placeTags(camera, objects);
    },
    /** Ten times a second: everything that is written. `order` is the running order of all cars. */
    update(now: Now) {
      const { tl, t, car, order, result } = now;
      showSpeed();
      if (!mine.length) seat(cards[0], car);
      for (const card of cards) showCard(card, now);
      const place = new Map(order.map((r, i) => [r.car, i]));
      wanted = [];
      const want = (c: number | undefined, full: boolean) => {
        if (c !== undefined && !wanted.some(x => x.car === c)) wanted.push({ car: c, place: place.get(c)! + 1, full });
      };
      if (!result) {
        want(car, true);
        for (const c of mine) want(c, true);
        const at = place.get(car)!;
        for (const d of [-1, 1, -2, 2]) want(order[at + d]?.car, false);
      }
      // The timing's extra cells. Places won or lost count from the grid, in the car's own class.
      const seen = new Map<string, number>(), start = new Map<string, number>(), from = entries.map(e => {
        const n = (start.get(e.classId) ?? 0) + 1;
        start.set(e.classId, n);
        return n;
      });
      let pinned = 0, kinds = false;
      const pins = order.filter(r => own.has(r.car) && !rows[r.car].hidden).length;
      for (const r of order) {
        const row = rows[r.car], cls = entries[r.car].classId, at = (seen.get(cls) ?? 0) + 1;
        seen.set(cls, at);
        const [, move, tyre] = row.querySelectorAll('i');
        const won = from[r.car] - at;
        move.textContent = r.retired || !won ? '' : (won > 0 ? '▲' : '▼') + Math.abs(won);
        move.className = won > 0 ? 'move up' : 'move';
        const s = world.state(channel => tl.channels.includes(channel) ? sampleChannel(tl, t, r.car, channel) : 0);
        const kind = s.tyre === undefined ? undefined : TYRES[s.tyre];
        tyre.textContent = kind?.[0] ?? '';
        kinds ||= !!kind;
        (tyre as HTMLElement).style.setProperty('--tyre', kind?.[2] ?? 'transparent');
        row.classList.toggle('out', r.retired);
        row.classList.toggle('pits', r.onBranch);
        // The player's cars never leave the list: they stick to its edge.
        if (own.has(r.car) && !row.hidden) {
          row.classList.add('mine');
          row.style.setProperty('--above', String(pinned));
          row.style.setProperty('--below', String(pins - 1 - pinned));
          pinned++;
        }
      }
      root.classList.toggle('slicks', !kinds);
      for (const [i, g] of dots.entries()) {
        g.classList.toggle('onair', i === car);
        g.classList.toggle('out', !!order[place.get(i)!]?.retired);
        if (own.has(i)) g.querySelector('text')!.textContent = String(place.get(i)! + 1);
      }
      if (dots[car] && !own.has(car) && dots[car].nextElementSibling && !dots[car].nextElementSibling!.classList.contains('mine')) map.insertBefore(dots[car], mine.length ? dots[mine[0]] : pace!);
      $<HTMLElement>('#safety').hidden = !now.safety;
      if (!result) tell(now);
    },
    /** The flag is out: a poster of the winner, with the way back on it. */
    finish(result: RaceSummary) {
      if (ended) return;
      ended = true;
      wanted = [];
      const over = $<HTMLElement>('.over'), order = result.classification, winner = entries[order[0].car];
      const line = (car: number, i: number) => `<li${own.has(car) ? ' class="mine"' : ''}><b>${i + 1}</b><span>${escape(entries[car].driver.name)}<small>${escape(entries[car].teamName)}</small></span></li>`;
      const top = order.slice(0, 3).map((r, i) => line(r.car, i));
      const others = order.flatMap((r, i) => i > 2 && own.has(r.car) ? [line(r.car, i)] : []);
      over.style.cssText = posterStyle(winner.colours);
      over.innerHTML = `<div class="stripes"></div><div class="won"><p>${escape(world.trackName)} · ${escape(world.title)}</p>
        <h2 style="--n:${surname(winner.driver.name).length}">${escape(surname(winner.driver.name))}</h2><p>wins for ${escape(winner.teamName)}</p></div><ol>${top.join('')}${others.join('')}</ol>`;
      const back = root.querySelector('#leave') ?? root.querySelector('#restart');
      if (back) over.append(back);
      over.hidden = false;
      root.classList.add('ended');
    },
  };
}
export type Hud = ReturnType<typeof createHud>;
