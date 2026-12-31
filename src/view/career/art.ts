// The pictures of the career: cars in their own paint, team logos and track maps, and the colours a page takes from a team.
// The files are in public/career. docs/CAREER-SCREENS.md says where they come from.
import type { CrownJewel, Id, World } from '../../universe/types.ts';
import art from './art.json' with { type: 'json' };
import outlines from './outlines.json' with { type: 'json' };
import { html, none, type Html } from './html.ts';

export type Colours = [string, string];
const cars = art.cars as Record<string, Record<string, Record<string, string[]>>>;
const eras: Record<string, string> = { '00': 'early-2000s', '05': 'late-2000s', '10': 'early-2010s' };
/** Names that differ between the garage and the world. */
const also: Record<string, string> = { 'Marc VDS': 'Marc VDS Racing Team', 'Dragon Racing/voltx': 'Faraday Future Dragon Racing' };

/** Which car of the garage a model of the world is: its folder and its name there. */
function garageCar(modelId: Id): [folder: string, model: string] | undefined {
  const [classId, model] = modelId.split('/');
  const [family, era] = classId.split('-');
  if (family === 'gp1') return ['single-seater', eras[era]];
  if (classId === 'gp2') return ['single-seater', 'late-2000s'];
  if (family === 'r500') return ['r500', eras[era] + '-road'];
  if (family === 'stock') return ['stock-car', model];
  if (classId === 'gt3') return ['gt3', ({ 'lamborghini-gallardo': 'lamborghini-gallardo-gt3', 'audi-r8': 'audi-r8-gt3', 'mclaren-12c': 'mclaren-12c-gt3', 'nissan-gt-r': 'nissan-gtr-gt3', 'aston-martin-v12': 'aston-martin-v12-gt3' } as Record<string, string>)[model] ?? model];
  if (classId === 'voltx') return ['voltx', ({ jaguar: 'bruiser', nio: 'bruiser', dragon: 'bruiser', audi: 'delta', bmw: 'delta' } as Record<string, string>)[model] ?? 'arrow'];
  return ['lmp900', 'gt1', 'lmp1', 'gte'].includes(classId) ? [classId, model] : undefined;
}

export type Seat = { orgId: Id; modelId: Id; car: number; liveryId?: Id; oneOff?: Id; team?: { name: string; colours: Colours } };
/** A car in its team's own livery. A team without one gets the same car in its two colours (see `tint`). */
export function carPicture(world: World, seat: Seat | undefined, view: 'front' | 'side'): Html {
  const where = seat && garageCar(seat.modelId);
  const team = seat && (world.orgs[seat.orgId] ?? seat.team);
  if (!where || !team) return none;
  const [folder, model] = where;
  // A special comes out for one race, and that race's pages show it.
  const special = seat.oneOff ?? seat.liveryId;
  if (special && art.specials.includes(special)) return html`<img class="car" alt="" src="career/cars/${folder}/${special}-${view}.webp">`;
  const teams = cars[folder]?.[model];
  const own = teams?.[team.name] ?? teams?.[also[team.name] ?? ''] ?? teams?.[also[team.name + '/' + folder] ?? ''];
  if (own) return html`<img class="car" alt="" src="career/cars/${folder}/${own[(seat.car - 1) % own.length]}-${view}.webp">`;
  if (!art.blank.includes(folder + '/' + model)) return none;
  return html`<img class="car" alt="" data-tint="career/cars/blank/${folder}/${model}-${view}.webp" data-colours="${safe(team.colours).join(' ')}">`;
}

/** The blank cars are red where the first colour goes and green where the second goes. This paints them, once for each pair. */
const painted = new Map<string, Promise<string>>();
export function tint(root: HTMLElement) {
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-tint]')) {
    const key = img.dataset.tint + ' ' + img.dataset.colours;
    if (!painted.has(key)) painted.set(key, paint(img.dataset.tint!, img.dataset.colours!.split(' ')));
    void painted.get(key)!.then(url => { img.src = url; }, () => { painted.delete(key); });
  }
}
async function paint(src: string, colours: string[]) {
  const picture = new Image();
  picture.src = src;
  await picture.decode();
  const canvas = Object.assign(document.createElement('canvas'), { width: picture.naturalWidth, height: picture.naturalHeight });
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(picture, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height), d = image.data;
  const [a, b] = colours.map(rgb);
  for (let i = 0; i < d.length; i += 4) {
    const grey = Math.min(d[i], d[i + 1], d[i + 2]), first = (d[i] - grey) / 150, second = (d[i + 1] - grey) / 150;
    if (first < 0.06 && second < 0.06) continue;
    for (let c = 0; c < 3; c++) d[i + c] = grey + first * a[c] + second * b[c];
  }
  ctx.putImageData(image, 0, 0);
  return new Promise<string>((done, fail) => canvas.toBlob(blob => blob ? done(URL.createObjectURL(blob)) : fail(Error('No picture')), 'image/webp', 0.9));
}

/** A team's logo, else the badge of the maker whose factory team it is. `on` is the ground it stands on. */
export function logo(world: World, orgId: Id | undefined, on: 'dark' | 'light'): Html {
  const org = orgId ? world.orgs[orgId] : undefined;
  if (!org) return none;
  if (art.logos.includes(org.id)) return html`<img class="logo" alt="" src="career/logos/${org.id}-on-${on}.webp">`;
  const make = org.kind === 'factory' ? Object.values(world.entries).find(e => e.orgId === org.id)?.makeId : undefined;
  const badge = make === 'dodge' ? 'dodge-viper' : make;
  return badge && art.badges.includes(badge) ? html`<img class="logo badge" alt="" src="career/badges/${badge}.webp">` : none;
}

/** One of the three trophies, cut out. */
export const trophy = (jewel: CrownJewel): Html => html`<img class="trophy" alt="" src="career/trophies/${jewel}.webp">`;

/** The emblem of the Triple Crown, for whoever has won all three races, and its small version, which stands beside a name. */
export const crownEmblem = html`<img class="emblem" alt="Triple Crown winner" src="career/triple-crown.svg">`;
export const crownMini = html`<img class="crown-mini" alt="Triple Crown winner" title="Won the Triple Crown" src="career/triple-crown-mini.svg">`;

/** The track from above, as one line. */
export function trackMap(trackId: Id | undefined, { tight = false } = {}): Html {
  const points = (outlines as Record<string, string>)[trackId ?? ''];
  if (!points) return none;
  // The track's own middle is the middle of the picture. A tight picture ends where the track does.
  const all = points.split(' ').map(Number), [x, y] = [0, 1].map(k => {
    const along = all.filter((_, i) => i % 2 === k), from = Math.min(...along), to = Math.max(...along);
    return { middle: (from + to) / 2, size: tight ? to - from + 16 : 216 };
  });
  return html`<svg class="map" viewBox="${[x.middle - x.size / 2, y.middle - y.size / 2, x.size, y.size].join(' ')}" aria-hidden="true"><polygon points="${points}"/></svg>`;
}

// ── colours ──
const rgb = (hex: string) => {
  const h = hex.slice(1), long = h.length < 6 ? [...h.slice(0, 3)].map(c => c + c).join('') : h;
  return [0, 2, 4].map(i => parseInt(long.slice(i, i + 2), 16));
};
const mix = (a: string, b: string, share: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return '#' + x.map((v, i) => Math.round(v * (1 - share) + y[i] * share).toString(16).padStart(2, '0')).join('');
};
const light = (c: string) => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
export const safe = (colours: readonly string[]) => colours.map(c => /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c : '#888888') as Colours;
const INK = '#0c1012', PAPER = '#f6f3ea';
/** Which of these can be read on a ground: the first that is good enough. */
const readable = (on: string, ...tries: string[]) => [...tries, PAPER, INK].find(c => contrast(on, c) >= 4.5) ?? (light(on) > 0.18 ? INK : PAPER);
/** The logo to use on a poster in this colour. */
export const ground = (colours: readonly string[]) => light(safe(colours)[0]) < 0.3 ? 'dark' : 'light';

/** The CSS variables of a poster in these colours. */
export function posterStyle(colours: readonly string[]) {
  const [a, b] = safe(colours);
  const third = light(a) > 0.4 ? mix(a, INK, 0.82) : light(a) < 0.02 ? mix(a, '#ffffff', 0.16) : mix(a, INK, 0.45);
  return `--a:${a};--b:${b};--c:${third};--on-a:${readable(a, b)};--on-b:${readable(b, a)}`;
}
/** The CSS variables of the whole career: `own` marks what belongs to the player, in the team colour that shows on white. */
export function pageStyle(colours: readonly string[]) {
  const [a, b] = safe(colours);
  const own = [a, b].find(c => contrast(c, '#ffffff') >= 2.5) ?? INK;
  return `--own:${own};--on-own:${readable(own, own === a ? b : a)};${posterStyle([a, b])}`;
}
