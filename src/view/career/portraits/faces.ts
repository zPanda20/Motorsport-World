// Who looks like what: turns a person of the world into a portrait. Nothing of it is saved. A face follows from the
// person's id, country and gender, so it stays the same for a whole career, in old saves too. Age and team come from the world.
import { ownsTeam, storyOf } from '../../../universe/api.ts';
import type { Contract, Id, Person, World } from '../../../universe/types.ts';
import { ground, safe } from '../art.ts';
import art from '../art.json' with { type: 'json' };
import { html, Html } from '../html.ts';
import { drawPortrait, lum, rngOf, type Look, type Portrait, type Suit } from './draw.ts';

/** People Luke has described. Their look is fixed here; age and team still come from the world. */
const known: Record<Id, { look: Look; wear?: Portrait['wear'] }> = {
  // "An old dark skinned black man with long straight white beard and short hair." Approved on 31 December 2026.
  'papa-fox': { wear: 'suit', look: { head: 'oval', noseShape: 'straight', eyeShape: 'deep', feel: 'calm', glasses: false, skin: 1, style: 'buzz', beard: 'long', tight: true, fw: 1, jaw: 1, chin: 1, nose: 1.05, noseL: 1, eye: 1, lip: 1, lid: 0.2, brow: 1.25, browA: 0, greyAt: 30, bald: 0, ear: 1 } },
};

// ── looks by country ──
type Hair = NonNullable<Look['hair']>;
type Group = { skin: number[]; hair: Hair[]; iris: string[]; tight?: boolean; eyes?: string[] };
const BROWN = '#3a1b0c', HAZEL = '#5a3820', GREEN = '#54764b', BLUE = '#3f6f8c';
const groups = {
  africa: { skin: [0, 0, 1, 1, 1, 2], hair: ['black'], iris: [BROWN], tight: true },
  north: { skin: [5, 6, 6, 6], hair: ['blond', 'blond', 'brown', 'brown', 'chestnut', 'red', 'black'], iris: [BLUE, BLUE, GREEN, HAZEL] },
  south: { skin: [4, 5, 5, 5, 6], hair: ['black', 'black', 'brown', 'brown', 'chestnut'], iris: [BROWN, BROWN, HAZEL, GREEN] },
  arab: { skin: [3, 4, 4, 5], hair: ['black', 'black', 'brown'], iris: [BROWN, BROWN, HAZEL] },
  india: { skin: [2, 2, 3, 3, 4], hair: ['black'], iris: [BROWN] },
  east: { skin: [4, 5, 5, 5, 6, 6], hair: ['black', 'black', 'black', 'brown'], iris: [BROWN], eyes: ['mono', 'mono', 'hooded', 'narrow', 'almond'] },
  tropics: { skin: [3, 3, 4, 4], hair: ['black'], iris: [BROWN], eyes: ['mono', 'almond', 'almond', 'hooded'] },
  latin: { skin: [3, 4, 4, 5, 5], hair: ['black', 'black', 'brown', 'brown'], iris: [BROWN, BROWN, HAZEL] },
} satisfies Record<string, Group>;
type Mix = Partial<Record<keyof typeof groups, number>>;
const mixes: [string, Mix][] = [
  ['SWE FIN NOR DEN ISL EST LAT LTU POL IRL UKR SVK SLO CZE HUN LIE LUX', { north: 19, africa: 1 }],
  ['GBR GER NED BEL AUT SUI', { north: 14, south: 3, africa: 2, india: 1 }], ['FRA', { north: 6, south: 9, africa: 3, arab: 2 }],
  ['ITA ESP POR GRE CYP MLT SMR MON CRO SRB BUL ROU GEO', { south: 17, north: 3 }],
  ['USA CAN', { north: 9, south: 4, africa: 4, latin: 2, east: 1 }], ['AUS NZL', { north: 13, south: 4, tropics: 2, east: 1 }],
  ['BRA', { latin: 7, south: 7, africa: 5, east: 1 }], ['ARG URU CHI PAR', { south: 14, latin: 5, north: 1 }],
  ['MEX COL PER ECU BOL VEN GUA CRC PAN', { latin: 16, south: 3, africa: 1 }],
  ['JPN KOR CHN MAC MGL', { east: 1 }], ['SGP MAS', { east: 5, tropics: 3, india: 2 }], ['THA VIE PHI INA SAM FIJ', { tropics: 4, east: 1 }],
  ['IND PAK SRI BAN NEP BHU MRI', { india: 1 }], ['UAE KSA JOR LBN EGY MAR ALG TUN TUR', { arab: 1 }], ['KAZ UZB', { east: 3, south: 2 }], ['GRL', { east: 2, north: 2 }],
  ['RSA NAM', { africa: 11, north: 6, india: 3 }], ['DOM SUR', { africa: 3, latin: 2 }],
  ['ANG BAR BOT CPV COD ETH GHA HAI JAM KEN MOZ NGR SEN TTO ZAM ZIM', { africa: 1 }],
];
const mixOf = new Map(mixes.flatMap(([codes, mix]) => codes.split(' ').map(c => [c, mix] as const)));

function lookOf(p: Person): Look {
  const r = rngOf(p.id + '/look'), from = <T>(list: readonly T[]) => list[Math.floor(r() * list.length)];
  const mix = Object.entries(mixOf.get(p.country) ?? { south: 2, latin: 1, north: 1 }) as [keyof typeof groups, number][];
  let at = r() * mix.reduce((sum, [, n]) => sum + n, 0);
  const group: Group = groups[(mix.find(([, n]) => (at -= n) < 0) ?? mix[0])[0]];
  const skin = from(group.skin), hair = from(group.hair), iris = from(group.iris), eyes = from(group.eyes ?? ['']);
  return { skin, hair, iris, tight: Boolean(group.tight), ...eyes ? { eyeShape: eyes } : {} };
}

// ── suits by team ──
/** Cuts chosen by hand for the portraits Luke saw: 0 stripe over the chest, 1 yoke, 2 sash, 3 braces. Every other team gets one by its id. */
const cuts: Record<Id, [cut: number, trim: string]> = {
  'palanca-negra-racing': [0, '#f2b325'], 'sugar-rush-racing': [1, '#17171b'], 'kingswood-motorsport': [0, '#c9a24b'], 'dragon-racing': [2, '#17171b'], 'hornet-sports': [3, '#ffffff'],
  'artemis-racing': [1, '#ffffff'], 'phantom-talon': [2, '#c9a24b'], chaparral: [2, '#4cc3ea'], 'al-saqr-racing': [0, '#17171b'], 'red-lantern-racing': [3, '#d7e34a'], 'trident-racing': [0, '#ffffff'],
};
const six = (c: string) => c.length === 4 ? '#' + [...c.slice(1)].map(x => x + x).join('') : c.toLowerCase();
function suitOf(world: World, orgId: Id | undefined): Suit {
  const org = world.orgs[orgId ?? ''];
  if (!org) return { id: 'free', short: '', colours: ['#59636c', '#8d979f'], cut: 1, trim: '#c3cad0' };
  const [a, b] = safe(org.colours).map(six), far = Math.abs(lum(a) - lum(b));
  const [cut, trim] = cuts[org.id] ?? [Math.floor(rngOf(org.id + '/suit')() * 4), far > 0.35 && (lum(a) < 0.12 || lum(b) < 0.12) ? '#f4f1e8' : lum(a) > 0.75 || lum(b) > 0.75 ? '#17171b' : '#f4f1e8'];
  return { id: org.id, short: org.short, colours: [a, b], cut, trim, logo: art.logos.includes(org.id) ? `career/logos/${org.id}-on-${ground(org.colours)}.webp` : undefined };
}

// ── a person in the world ──
/** Everyone's running contracts, listed once for each state of the world, because a page asks for hundreds. */
const listed = new WeakMap<World, Map<Id, Contract[]>>();
function jobsOf(world: World, id: Id) {
  let all = listed.get(world);
  if (!all) {
    listed.set(world, all = new Map());
    for (const c of Object.values(world.contracts)) if (!c.ended && c.from <= world.date.year && c.until >= world.date.year) all.set(c.personId, [...all.get(c.personId) ?? [], c]);
  }
  return all.get(id) ?? [];
}
/** What the portrait of a person is drawn from. `orgId` asks for the suit of one of their teams. */
export function portraitOf(world: World, p: Person, orgId?: Id): Portrait {
  const jobs = jobsOf(world, p.id), job = jobs.find(c => c.orgId === orgId) ?? jobs.find(c => !c.guest) ?? jobs[0];
  const team = p.retired ? undefined : job?.orgId ?? ownsTeam(world, p.id)?.id;
  const drives = job ? job.role === 'driver' : p.roles.includes('driver') && !p.retired;
  const told = storyOf(world, p.id) ?? '', own = known[told];
  return {
    id: own ? told : p.id, gender: p.gender, age: Math.max(16, world.date.year - p.born), look: own?.look ?? lookOf(p), suit: suitOf(world, team),
    wear: own?.wear ?? (drives ? 'suit' : 'jacket'), headset: job?.role === 'engineer',
  };
}

/** The person as a large figure, to stand on a poster. One on a page. */
export function figure(world: World, id: Id | undefined, orgId?: Id): Html | undefined {
  const p = world.people[id ?? ''];
  return p && new Html(drawPortrait(portraitOf(world, p, orgId), 'figure'));
}
/** A small picture of the face. The page only names it; `showFaces` draws it once it comes into sight. */
export const faceOf = (world: World, id: Id | undefined, orgId?: Id): Html =>
  world.people[id ?? ''] ? html`<img class="face" alt="" data-face="${id}" data-team="${orgId ?? ''}">` : html`<i class="face"></i>`;

const drawn = new Map<string, string>();
let watch: IntersectionObserver | undefined;
export function showFaces(root: HTMLElement, world: World) {
  watch?.disconnect();
  const keys = new Map<Element, { key: string; portrait: Portrait }>();
  const show = (img: HTMLImageElement) => {
    const { key, portrait } = keys.get(img)!;
    if (!drawn.has(key)) {
      if (drawn.size > 600) drawn.clear();
      drawn.set(key, 'data:image/svg+xml,' + encodeURIComponent(drawPortrait(portrait, 'head')));
    }
    img.src = drawn.get(key)!;
  };
  const eye = watch = new IntersectionObserver(seen => { for (const x of seen) if (x.isIntersecting) { eye.unobserve(x.target); show(x.target as HTMLImageElement); } }, { rootMargin: '300px' });
  for (const img of root.querySelectorAll<HTMLImageElement>('img[data-face]')) {
    const p = world.people[img.dataset.face!];
    if (!p) continue;
    const portrait = portraitOf(world, p, img.dataset.team || undefined);
    const key = [p.id, portrait.age, portrait.suit.id, portrait.suit.colours, portrait.wear, portrait.headset].join(' ');
    keys.set(img, { key, portrait });
    if (drawn.has(key)) show(img); else watch.observe(img);
  }
}
