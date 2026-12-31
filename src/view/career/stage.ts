// The poster at the top of every page, and the smaller posters on them.
import type { CrownJewel, Entry, Id, World } from '../../universe/types.ts';
import { carPicture, ground, logo, posterStyle, trackMap, trophy, type Colours, type Seat } from './art.ts';
import { teamsOfPlayer } from './format.ts';
import { html, none, type Html } from './html.ts';

export type Stage = {
  /** The huge words. Without them, the page's title. */
  title?: string;
  /** The line above them, and what comes below. */
  kicker?: Html | string; body?: Html;
  colours?: readonly string[]; car?: Seat; map?: Id; logo?: Id; trophy?: CrownJewel;
  /** A tall poster, for a race. */
  big?: boolean;
  /** Stands where the car would. */
  hero?: Html;
  /** A person, standing in front of the car. */
  person?: Html;
  /** Smaller posters beside it. */
  side?: Html;
};
export const PLAIN: Colours = ['#15191d', '#ff3d7f'];

/** Huge words on one or two lines. The style sheet fits them to the poster by the longer line. */
export function huge(text: string, tag: 'h1' | 'h2' | 'h3' | 'strong' = 'h1') {
  const words = text.trim().split(/\s+/);
  let lines = [text.trim()];
  if (text.length > 11 && words.length > 1) {
    const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1).join(' '), words.slice(i + 1).join(' ')]);
    lines = splits.reduce((best, s) => Math.max(...s.map(x => x.length)) < Math.max(...best.map(x => x.length)) ? s : best);
  }
  const style = `--n:${Math.max(6, ...lines.map(l => l.length))};--lines:${lines.length}${/[\u0300-\u030c]/.test(lines[0]!.normalize('NFD')) ? ';--dots:.14em' : ''}`; // an Ü reaches into the line above
  const inside = lines.map((l, i) => html`${i ? ' ' : ''}<span>${l}</span>`);
  return tag === 'h1' ? html`<h1 class="huge" style="${style}">${inside}</h1>` : tag === 'h2' ? html`<h2 class="huge" style="${style}">${inside}</h2>`
    : tag === 'h3' ? html`<h3 class="huge" style="${style}">${inside}</h3>` : html`<strong class="huge" style="${style}">${inside}</strong>`;
}

export function drawStage(world: World, title: string, given: Stage = {}) {
  const org = teamsOfPlayer(world)[0] ?? leading(world);
  const s = { colours: org?.colours ?? PLAIN, car: given.colours ? undefined : org && seatOf(world, org.id), ...given };
  return html`<div class="stage${s.big ? ' big' : ''}${s.side ? ' sided' : ''}${s.person ? ' peopled' : ''}" style="${posterStyle(s.colours)}"><div class="scene">
    <div class="stripes"></div>${trackMap(s.map)}<div class="drive">${s.hero ?? carPicture(world, s.car, 'front')}</div>${s.person ? html`<div class="figure">${s.person}</div>` : none}${s.trophy ? trophy(s.trophy) : none}
    <div class="words">${s.kicker ? html`<p class="kicker">${s.kicker}</p>` : none}${huge(s.title ?? title)}${s.body ?? none}</div>
    ${logo(world, s.logo, ground(s.colours))}</div>${s.side ? html`<div class="side">${s.side}</div>` : none}</div>`;
}

/** A small poster that leads somewhere. */
export function poster(world: World, p: { href?: string; title: string; kicker?: Html | string; foot?: Html | string; colours: readonly string[]; car?: Seat; map?: Id; trophy?: CrownJewel; className?: string }) {
  const inside = html`<span class="stripes"></span>${trackMap(p.map)}
    ${p.kicker ? html`<span class="kicker">${p.kicker}</span>` : none}${huge(p.title, 'strong')}${p.foot ? html`<span class="foot">${p.foot}</span>` : none}${p.trophy ? trophy(p.trophy) : none}${carPicture(world, p.car, 'front')}`;
  return p.href ? html`<a class="poster ${p.className ?? ''}" href="#${p.href}" style="${posterStyle(p.colours)}">${inside}</a>` : html`<div class="poster ${p.className ?? ''}" style="${posterStyle(p.colours)}">${inside}</div>`;
}

/** Every team's entries, listed once for each state of the world, because a page asks for hundreds. */
const teams = new WeakMap<World, Map<Id, Entry[]>>();
/** The car a team is known by: one in its own paint first, and in a series that can be raced. */
export function seatOf(world: World, orgId: Id, seriesId?: Id): Seat | undefined {
  let all = teams.get(world);
  if (!all) {
    teams.set(world, all = new Map());
    for (const e of Object.values(world.entries).sort((a, b) => a.seriesId.localeCompare(b.seriesId) || a.car - b.car)) all.set(e.orgId, [...all.get(e.orgId) ?? [], e]);
  }
  const entries = (all.get(orgId) ?? []).filter(e => !seriesId || e.seriesId === seriesId);
  const drawn = entries.map(e => ({ e, text: carPicture(world, e, 'front').text })).filter(x => x.text);
  return (drawn.find(x => !x.text.includes('data-tint')) ?? drawn[0])?.e;
}
/** Without a team of one's own, the best known team of the world stands on the posters. */
function leading(world: World) {
  return Object.values(world.orgs).filter(o => !o.folded).sort((a, b) => b.reputation - a.reputation).slice(0, 8).find(o => seatOf(world, o.id));
}
