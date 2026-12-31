// Draws a person as a flat, outlined portrait out of data only: the same data always gives the same face.
// The look is Luke's pick of 31 December 2026: soft shading, big heads on short necks, ink outlines.
// Every face starts from one drawing. Head shapes, noses, eyes and moods bend its points; age, hair, beard and suit are added on top.
export type Point = [number, number];
type Curve = [Point, Point, Point, Point];
type Warp = (x: number, y: number) => Point;
type Skin = [string, string, string, string, string, string];
export type Suit = { id: string; short: string; colours: readonly [string, string]; /** V stripe, yoke, sash or braces. */ cut: number; trim: string; logo?: string };
export type Look = {
  skin: number;
  hair?: keyof typeof HAIR;
  iris?: string;
  tight?: boolean;
  style?: string;
  beard?: string;
  glasses?: string | false;
  head?: string;
  noseShape?: string;
  eyeShape?: string;
  feel?: string;
  build?: number;
  /** 0 to 1: a finer jaw, nose and neck, fuller lips, gentler shade. */
  soft?: number;
  /** 0 to 1: longer lashes and thin, high brows. */
  lash?: number;
  /** 1 light, 2 for the cameras. */
  makeup?: number;
  /** 1 eyeliner, 2 winged. */
  liner?: number;
  earring?: 'stud' | 'hoop';
  fw?: number;
  jaw?: number;
  chin?: number;
  nose?: number;
  noseL?: number;
  eye?: number;
  lid?: number;
  lip?: number;
  brow?: number;
  browA?: number;
  greyAt?: number;
  bald?: number;
  ear?: number;
};
export type Portrait = { id: string; gender: 'f' | 'm'; age: number; look: Look; suit: Suit; wear: 'suit' | 'jacket'; headset?: boolean };

export function rngOf(s: string) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mixc = (a: string, b: string, t: number) => {
  const A = hex(a),
    B = hex(b);
  return (
    '#' +
    A.map((v, i) =>
      Math.round(v + (B[i] - v) * t)
        .toString(16)
        .padStart(2, '0'),
    ).join('')
  );
};
export const lum = (h: string) => {
  const [r, g, b] = hex(h);
  return (0.3 * r + 0.59 * g + 0.11 * b) / 255;
};
//          dark      shade     middle    light     highlight  lip
/** From dark to pale. */
const SKIN: Skin[] = [
  ['#150d0b', '#26160f', '#432719', '#643d29', '#8f5a3b', '#6b3a33'],
  ['#1d110d', '#321d15', '#52301f', '#7d4a30', '#b06c45', '#7a3b33'],
  ['#2b1710', '#55301f', '#83502f', '#a96d42', '#cf9562', '#94493c'],
  ['#3a1f14', '#7d4a2e', '#b07346', '#cf9461', '#e8b988', '#a85747'],
  ['#45261a', '#9a6140', '#c98d5f', '#e2ae80', '#f4cfa6', '#b5604f'],
  ['#4c2a20', '#b57658', '#dfa27e', '#f0c09d', '#fbdcc0', '#c06a5c'],
  ['#54302a', '#c08a74', '#e9b79c', '#f6d1ba', '#fde8d8', '#c9716a'],
];
const HAIR = {
  black: ['#0c0b0d', '#1b1a1e', '#2e2c33', '#4a4750'],
  brown: ['#1e110b', '#35200f', '#533318', '#7a4f28'],
  chestnut: ['#2c130b', '#4f2413', '#7a3a1e', '#a65a30'],
  blond: ['#6b4a1e', '#9c7431', '#cba04c', '#ecca7c'],
  red: ['#4a1a0b', '#7e3012', '#b24d1c', '#db7c3a'],
  white: ['#8f8a86', '#aaa49b', '#cfc8bc', '#f6f1e4'],
};
// Luke's pick (2026-12-31): soft faces (B), bigger heads on shorter necks (C), ink outlines (D)
const INK = '#0d0b10',
  SOFT = ([D, S, M, L, , p]: Skin): Skin => [mixc(D, S, 0.35), mixc(S, M, 0.45), M, mixc(M, L, 0.55), mixc(M, L, 0.95), p];
const STYLE = `<defs><filter id="ink" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="4.6" result="d"/><feFlood flood-color="${INK}"/><feComposite in2="d" operator="in"/><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`;
const UP = 'transform="translate(320 585) scale(1.16) translate(-320 -508)"',
  LAYER: Record<string, string> = {
    back: UP + ' filter="url(#ink)"',
    neck: 'transform="translate(0 40)" filter="url(#ink)"',
    suit: 'transform="translate(320 960) scale(.94 .9) translate(-320 -978)" filter="url(#ink)"',
    head: UP + ' filter="url(#ink)"',
    hair: UP + ' filter="url(#ink)"',
    brow: UP,
    stub: UP,
    beard: UP + ' filter="url(#ink)"',
    front: UP,
  };
function layers(o: Portrait) {
  const r = rngOf(o.id),
    R = (a: number, b: number) => a + (b - a) * r();
  const f = o.gender === 'f',
    age = o.age,
    L = o.look,
    old = Math.max(0, Math.min(1, (age - 38) / 35));
  // always draw the same numbers in the same order, so that a person stays the same when they age or move
  const g = {
    fw: R(0.95, 1.05),
    jaw: f ? R(0.86, 0.97) : R(0.94, 1.08),
    chin: f ? R(0.9, 1) : R(0.94, 1.07),
    nose: R(0.92, 1.1),
    noseL: R(0.95, 1.06),
    eye: (f ? 1.1 : 1) * R(0.86, 1.14),
    lid: R(0, 1),
    lip: (f ? 1.15 : 1) * R(0.6, 1.4),
    brow: (f ? 0.6 : 1) * R(0.55, 1.4),
    browA: R(-8, 8),
    greyAt: R(36, 56),
    bald: f ? 0 : R(-0.6, 1),
    vol: R(0.96, 1.1),
    ear: R(0.9, 1.12),
    s1: r(),
    s2: r(),
    s3: r(),
    s4: r(),
    tilt: R(-5, 5),
    open: R(0.78, 1.15),
    gaze: r() < 0.4 ? 7 : 0,
    cheek: r(),
    mouthY: R(-6, 7),
    clef: r(),
  };
  const later = r(),
    change = R(34, 62),
    beardAt = R(25, 42);
  // what makes a face its own: a head shape, a nose, a pair of eyes, a mouth and a usual expression
  const HEAD: Record<string, number[]> = {
    oval: [1, 1, 1, 1, 0, 0],
    long: [0.95, 0.93, 0.93, 1.17, 4, 4],
    round: [1.03, 1.09, 1.05, 0.88, -2, 8],
    square: [1.03, 1.03, 1.17, 1.0, 6, 0],
    heart: [1.07, 1.03, 0.8, 0.97, 2, 9],
    wedge: [0.97, 1.0, 0.86, 1.09, 13, 10],
    broad: [1.02, 1.1, 1.16, 1.04, 8, 6],
  };
  const NOSE: Record<string, number[]> = {
    straight: [1, 1, 1, 0, 0],
    broad: [1.08, 1.27, 0.96, -2, 2],
    hawk: [1.06, 1.02, 1.12, -13, 9],
    button: [0.92, 1.0, 0.84, 5, -9],
    long: [0.86, 0.88, 1.17, -3, 5],
    boxer: [1.26, 1.14, 1.0, -6, 3],
    slim: [0.76, 0.78, 1.0, 0, -2],
  };
  const EYES: Record<string, number[]> = {
    almond: [1, 1, 0, 1],
    round: [0.98, 1.3, 0, 1],
    narrow: [1.03, 0.82, -1, 0],
    hooded: [1.02, 1.02, 4, 0],
    up: [1.05, 0.92, -7, 1],
    mono: [1.08, 0.86, -5, 0],
    deep: [0.92, 0.9, 2, 1],
  };
  const FEEL = ['calm', 'calm', 'smile', 'grin', 'stern', 'smirk', 'proud'];
  const by = (o: Record<string, number[]>, k: number) => {
    const n = Object.keys(o),
      i = Math.floor(k * n.length);
    return o[n[i]];
  };
  const kh = r(),
    kn = r(),
    ke = r(),
    kf = r(),
    kb = r(),
    kx = r(),
    kl = r(),
    kd = r(),
    kg = r();
  const H = HEAD[L.head ?? ''] || (f ? by({ a: HEAD.oval, b: HEAD.long, c: HEAD.round, d: HEAD.heart, e: HEAD.wedge, f: HEAD.square }, kh) : by(HEAD, kh)),
    NO = NOSE[L.noseShape ?? ''] || by(NOSE, kn),
    EY = EYES[L.eyeShape ?? ''] || by(EYES, ke),
    feel = L.feel || FEEL[Math.floor(kf * 7)];
  // growing up: a boy's or girl's jaw, nose and brow are not finished at 20
  const teen = Math.max(0, Math.min(1, (29 - age) / 9)),
    mid = Math.max(0, Math.min(1, (age - 28) / 10));
  g.jaw *= 1 - 0.09 * teen + 0.05 * old;
  g.chin *= 1 - 0.09 * teen;
  g.nose *= 1 - 0.08 * teen + 0.07 * old;
  g.eye *= 1 + 0.09 * teen;
  g.brow *= 1 - 0.2 * teen;
  g.lip *= 1 + 0.1 * teen - 0.3 * old;
  g.ear *= 1 + 0.1 * old;
  g.eye *= 1.15;
  g.nose *= 1.05;
  g.brow *= 1.1;
  for (const k of Object.keys(g) as (keyof typeof g)[]) {
    const own = (L as Record<string, unknown>)[k];
    if (typeof own === 'number') g[k] = own;
  }
  // How soft a woman's face is, her lashes and her makeup: mostly B, C and D of the sheet Luke chose from, a few E, and a
  // few faces as before (A). They have random numbers of their own, so everything else about her stays.
  const rf = rngOf(o.id + '/soft'),
    [kv, ks, kj, kh2, ke2] = [rf(), rf(), rf(), rf(), rf()],
    kind = kv < 0.07 ? 0 : kv < 0.33 ? 1 : kv < 0.61 ? 2 : kv < 0.88 ? 3 : 4;
  const so = f ? (L.soft ?? (kind ? 0.75 + 0.25 * ks : 0)) : 0,
    la = f ? (L.lash ?? (kind > 1 ? 1 : 0)) : 0,
    mk = f ? (L.makeup ?? (age < 18 ? 0 : Math.max(0, kind - 2))) : 0,
    // eyeliner: on most who wear makeup, more often winged on those with full makeup, and on some who wear nothing else
    ln = f ? (L.liner ?? (age < 18 || !kind ? 0 : kind < 3 ? (ke2 < 0.22 ? 1 : ke2 < 0.32 ? 2 : 0) : ke2 < (kind > 3 ? 0.65 : 0.4) ? 2 : ke2 < 0.8 ? 1 : 0)) : 0,
    ring = f ? (L.earring ?? (kj < 0.22 ? 'stud' : kj < 0.22 + 0.06 * kind ? 'hoop' : undefined)) : undefined;
  g.jaw *= 1 - 0.1 * so;
  g.chin *= 1 - 0.15 * so;
  g.nose *= 1 - 0.28 * so;
  g.noseL *= 1 - 0.13 * so;
  g.eye *= 1 + 0.15 * so + 0.05 * la;
  g.lip = g.lip + (Math.max(g.lip, 1.25) * 1.08 - g.lip) * so;
  g.brow *= 1 - 0.15 * so - 0.4 * la;
  const skin = Math.max(0, Math.min(6, L.skin));
  const [D, S1, M, LT, HI, LIP] = SOFT(SKIN[skin]),
    plane = mixc(S1, M, 0.5 * so);
  let hc = HAIR[L.hair ?? 'black'];
  const grey = Math.max(0, Math.min(1, (age - g.greyAt) / 18));
  hc = hc.map((c, i) => mixc(c, HAIR.white[i], Math.pow(grey, 0.8)));
  const bc = hc.map((c, i) => mixc(c, HAIR.white[i], Math.min(1, grey * 1.3) * 0.7)),
    br = mixc(mixc(hc[1], hc[2], grey), HAIR.white[3], grey * (f ? 0.25 : 0.55));
  const tight = L.tight ?? skin < 3,
    styles = tight
      ? f
        ? ['curls', 'curly', 'braids', 'bun', 'curly', 'highpony', 'locs', 'sidebraid', 'lob', 'fringe', 'pony', 'pixie', 'bob', 'waves', 'halfup', 'crop']
        : ['buzz', 'crop', 'curls', 'buzz', 'crop', 'locs', 'buzz']
      : f
        ? ['long', 'waves', 'lob', 'bob', 'pony', 'halfup', 'fringe', 'highpony', 'bun', 'sidebraid', 'waves', 'pixie', 'curly', 'lob', 'crop']
        : ['buzz', 'crop', 'side', 'slick', 'curls', 'quiff', 'crop'];
  let hs = L.style || styles[Math.floor(g.s2 * styles.length)];
  // Some change their hair once in their life; long hair is mostly for the young.
  if (!L.style && age >= change && (later < 0.45 || (['pony', 'curls', 'long', 'locs', 'waves', 'halfup', 'highpony', 'sidebraid', 'curly'].includes(hs) && later < 0.75)))
    hs = f ? ['bob', 'lob', 'bun', 'pixie', 'fringe', 'crop'][Math.floor(kh2 * 6)] : ['crop', tight ? 'crop' : 'side', 'buzz'][Math.floor(later * 7) % 3];
  const recede = f ? 0 : Math.max(0, Math.min(1, g.bald * 1.25 * Math.max(0, (age - 26) / 30)));
  if (!L.style && recede > 0.72) hs = 'bald';
  else if (!L.style && recede > 0.45 && ['side', 'quiff', 'curls', 'locs', 'slick'].includes(hs)) hs = 'crop';
  const beards = ['none', 'none', 'none', 'stubble', 'stubble', 'moustache', 'goatee', 'short', 'full'];
  let bd = f ? 'none' : L.beard || beards[Math.floor(g.s3 * 9)];
  if (!L.beard) {
    if (age < 23) bd = 'none';
    else if (age < beardAt && bd !== 'none') bd = 'stubble';
  }
  const out: string[] = [];
  // the face's own proportions: every point of the head goes through here
  const sm = (a: number, b: number, t: number) => {
      t = Math.max(0, Math.min(1, t));
      return a + (b - a) * t * t * (3 - 2 * t);
    },
    bump = (y: number, c: number, w: number) => Math.exp(-(((y - c) / w) ** 2));
  const W: Warp = (x, y) => {
    const k = y < 330 ? sm(H[0], H[1], (y - 210) / 110) : sm(H[1], 1, (y - 330) / 80);
    let X = 320 + (x - 320) * g.fw * k,
      Y = y;
    if (y > 370) {
      const t = Math.min(1, (y - 370) / 90),
        j = 1 + (g.jaw * H[2] - 1) * sm(1, 0, (y - 540) / 100);
      X += (X - (x < 250 ? 235 : 255)) * (j - 1) * t;
    }
    if (so && x > 262) {
      const k = bump(y, 452, 44) * sm(0, 1, (x - 262) / 70) * so;
      X += 9 * k;
      Y += 9 * k;
    }
    const e = g.chin * H[3],
      far = Math.max(0, Math.min(1, (232 - x) / 40));
    if (y > 300) Y += (Math.min(y, 540) - 300) * (e - 1) * 0.62 * sm(1, 0.3, (y - 540) / 90);
    X -= far * (H[5] * (1 - 0.5 * old) * bump(y, 338, 34) + (f ? 1 : 6) * bump(y, 268, 16) + H[4] * (1 - 0.8 * so) * bump(y, 486, 34) - (4 + 6 * mid) * bump(y, 402, 24) * (1 - teen));
    return [X, Y];
  };
  const N: Warp = (x, y) => {
    const b = Math.max(0, Math.min(1, (y - 262) / 110)),
      wd = g.nose * (NO[0] + (NO[1] - NO[0]) * b),
      l = g.noseL * NO[2];
    let X = 222 + (x - 222) * wd + NO[3] * (1 - 0.7 * so) * bump(y, 304, 24) * (x < 246 ? 1 : 0.4),
      Y = 262 + (y - 262) * (y > 262 ? l : 1);
    if (y > 325 && x < 232) Y += NO[4] * 0.9;
    return [X, Y];
  };
  const tr = (d: string, ...fs: Warp[]) =>
    d.replace(/(-?[\d.]+),(-?[\d.]+)/g, (_, a, b) => {
      let p: Point = [+a, +b];
      for (const q of fs) p = q(...p);
      return p[0].toFixed(1) + ',' + p[1].toFixed(1);
    });
  const raw = (d: string, c: string, x = '') => out.push(`<path d="${d}" fill="${c}" ${x}/>`),
    P = (d: string, c: string, x?: string) => raw(tr(d, W), c, x);
  const line = (d: string, c: string, w: number, x = '') => out.push(`<path d="${tr(d, W)}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${x}/>`);
  const bz = (p: Curve, t: number): Point => {
    const u = 1 - t,
      at = (i: 0 | 1) => u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i];
    return [at(0), at(1)];
  };
  const /** A strand of hair along a curve, from its width at the root to its widest, ending in a point or blunt. */
    lock = (p: Curve, w0: number, w1: number, c: string, blunt = false) => {
      const A: Point[] = [],
        B: Point[] = [],
        n = 20;
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          q = bz(p, t),
          a = bz(p, Math.max(0, t - 0.01)),
          b = bz(p, Math.min(1, t + 0.01)),
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const w = (w0 + (w1 - w0) * Math.sin((Math.min(1, t * 1.6) * Math.PI) / 2)) * (blunt ? Math.sqrt(Math.max(0, 1 - Math.pow(t, 14))) : 1 - Math.pow(t, 3.2));
        const nx = (-(b[1] - a[1]) / l) * w,
          ny = ((b[0] - a[0]) / l) * w;
        A.push([q[0] + nx, q[1] + ny]);
        B.push([q[0] - nx, q[1] - ny]);
      }
      raw(
        'M' +
          A.concat(B.reverse())
            .map(q =>
              W(...q)
                .map(v => v.toFixed(1))
                .join(','),
            )
            .join('L') +
          'Z',
        c,
      );
    };
  const jag = (pts: Point[], a: number, step: number) => {
    const q: Point[] = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1],
        [x1, y1] = pts[i],
        l = Math.hypot(x1 - x0, y1 - y0),
        n = Math.max(1, Math.round(l / step));
      for (let j = 1; j <= n; j++) {
        const t = j / n,
          k = j % 2 ? a : -a * 0.2;
        q.push([x0 + (x1 - x0) * t - ((y1 - y0) / l) * k, y0 + (y1 - y0) * t + ((x1 - x0) / l) * k]);
      }
    }
    return q.map(v => v.map(z => z.toFixed(1)).join(',')).join('L');
  };
  const dome = (v: number, a0: number, a1: number, bump = 0, n = 60) => {
    const q: Point[] = [];
    for (let i = 0; i <= n; i++) {
      const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
      const up = Math.max(0, -Math.sin(a));
      const k = 161 + (163 * v - 161) * Math.max(0.15, up) + (bump ? Math.abs(Math.sin((i * Math.PI) / 4)) * bump : 0);
      q.push([327 + k * Math.cos(a), 258 + k * Math.sin(a)]);
    }
    return q;
  };
  const js = (q: Point[]) => q.map(v => v.map(z => z.toFixed(1)).join(',')).join('L');
  const layer = (n: string) => out.push(`</g><g ${LAYER[n]}>`);
  out.push(STYLE + `<g ${LAYER.back}>`);
  // ------------------------------------------------ hair behind the head
  const len = hs === 'long' ? 700 : hs === 'bob' || hs === 'fringe' ? 500 : 0;
  if (len) {
    const b = len === 700;
    P(`M180,250C200,90 470,70 496,260C${b ? '520,380 530,560 560,660C500,720 420,720 380,690' : '512,340 520,420 516,500C470,530 420,530 390,500'}L300,430L200,300Z`, hc[1]);
    for (let i = 0; i < 7; i++)
      lock(
        [
          [470 - i * 9, 190 + i * 14],
          [500 - i * 6, 320],
          [(b ? 500 : 500) - i * 12, b ? 480 : 430],
          [(b ? 556 : 512) - i * 22, b ? 672 - i * 4 : 506],
        ],
        3,
        8,
        i % 2 ? hc[2] : hc[0],
      );
  }
  // hair that falls in waves: a mass behind the neck whose edge swings, with strands that swing along
  const wave = (x: number, top: number, end: number, amp: number, shift = 0) => {
    const q: Point[] = [];
    for (let y = top; y <= end; y += 8) q.push([x + Math.sin((y + shift) / 34) * amp * 1.35 * Math.min(1, (y - top) / 90), y]);
    return q;
  };
  const strand = (x: number, top: number, end: number, amp: number, shift: number, w: number, c: string) => line('M' + js(wave(x, top, end, amp, shift)), c, w);
  const wavy = hs === 'waves' || hs === 'lob' || hs === 'halfup',
    tip = hs === 'lob' ? 540 : 690;
  if (wavy) {
    P(
      'M' +
        js(wave(214, 250, tip - 60, 9, 20)) +
        'L' +
        js([
          [270, tip - 14],
          [360, tip + 6],
          [470, tip + 8],
        ]) +
        'L' +
        js(wave(466, 340, tip - 10, 13).reverse()) +
        'L470,250L300,150Z',
      hc[0],
    );
    for (let i = 0; i < 6; i++) strand(236 + i * 16, 420, tip - 40 + i * 4, 8, 20 + i * 9, 6, hc[i % 2 ? 1 : 2]);
  }
  if (hs === 'curly') {
    const q: Point[] = [];
    const ring: Point[] = [
      [196, 330],
      [186, 420],
      [214, 500],
      [290, 530],
      [380, 566],
      [470, 560],
      [540, 500],
      [566, 410],
      [552, 310],
      [520, 220],
      [470, 150],
    ];
    for (let i = 1; i < ring.length; i++)
      for (let j = 0; j < 12; j++) {
        const t = j / 12,
          a = ring[i - 1],
          b = ring[i],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]),
          k = Math.abs(Math.sin(t * Math.PI * 2)) * 13;
        q.push([a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / l) * k, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / l) * k]);
      }
    P('M' + js(q) + 'L300,150Z', hc[1]);
    for (const [x, y, c] of [
      [486, 250, 2],
      [520, 300, 3],
      [478, 330, 2],
      [528, 370, 2],
      [486, 410, 3],
      [532, 440, 2],
      [490, 480, 2],
      [440, 520, 3],
      [450, 440, 2],
      [400, 530, 2],
    ])
      line(`M${x - 15},${y + 8}C${x - 18},${y - 18} ${x + 16},${y - 20} ${x + 16},${y + 3}C${x + 13},${y + 16} ${x},${y + 13} ${x + 1},${y}`, hc[c], 7);
  }
  if (hs === 'highpony') {
    const q = (k: number): Curve => [
      [418 - k * 4, 92 + k * 5],
      [560 - k * 3, 6 + k * 16],
      [640 - k * 13, 250 + k * 6],
      [560 - k * 11 + (k % 3) * 8, 520 + (k % 4) * 20],
    ];
    for (let i = 0; i < 10; i++) lock(q(i), 9, 23 - i, hc[[1, 2, 1, 3, 2, 0, 1, 3, 2, 1][i]]);
  }
  if (hs === 'pony') {
    for (let i = 0; i < 9; i++)
      lock(
        [
          [452, 150 + i * 5],
          [540 + i * 3, 130 + i * 8],
          [590 - i * 6, 280 + i * 10],
          [540 - i * 7 + (i % 3) * 9, 480 + (i % 4) * 22],
        ],
        9,
        20 - i,
        hc[[1, 2, 1, 3, 2, 0, 1, 2, 1][i]],
      );
  }
  if (hs === 'bun') {
    P('M430,120C440,60 540,60 550,130C556,200 480,220 440,180Z', hc[1]);
    line('M455,110C480,90 520,100 530,140', hc[3], 7);
    line('M450,135C475,112 505,125 512,160', hc[2], 7);
  }
  if (hs === 'braids' || hs === 'locs') {
    const n = hs === 'locs' ? 9 : 5;
    for (let i = 0; i < n; i++) {
      const x = 496 - i * (hs === 'locs' ? 12 : 17),
        e = hs === 'locs' ? 560 + ((i * 37) % 50) : 690 - i * 8;
      lock(
        [
          [x - 30, 190],
          [x + 12, 300],
          [x + 16, 420],
          [x + 4 + (i % 3) * 8, e],
        ],
        9,
        hs === 'locs' ? 10 : 11,
        hc[i % 2 ? 1 : 2],
        true,
      );
      if (hs === 'braids') for (let y = 330; y < e - 20; y += 24) line(`M${x + 2},${y}L${x + 20},${y + 9}`, hc[0], 4);
    }
  }
  layer('neck');
  // ------------------------------------------------ neck and suit
  const T = o.suit,
    [c1, c2] = T.colours,
    dk = lum(c1) < 0.12,
    c1d = dk ? '#121216' : mixc(c1, '#000000', 0.32),
    c1l = dk ? mixc(c1, '#8899aa', 0.28) : mixc(c1, '#ffffff', 0.22),
    c3 = T.trim,
    wd = (f ? 0.9 - 0.06 * so : 1) * (L.build || 1);
  {
    const e = (g.chin * H[3] - 1) * 120;
    const n = 26 * so;
    raw(`M${236 + n},470L${226 + n},690L440,720L${(320 + 128 * g.fw - n).toFixed(1)},380Z`, S1);
    raw(`M${236 + n},${505 + e}C300,${540 + e} 400,${480 + e} ${446 - n},384L${446 - n},${470 + e * 0.6}C400,${560 + e} 310,${600 + e} ${232 + n},${580 + e}Z`, mixc(D, S1, 0.4 * so));
  }
  const Sx: Warp = (x, y) => [300 + (x - 300) * wd, y],
    J = (d: string, c: string, x?: string) => raw(tr(d, Sx), c, x);
  layer('suit');
  J('M18,1010C16,860 14,790 30,730C48,690 120,672 200,650L260,700L420,640C560,664 700,690 752,775C764,830 762,900 762,1010Z', c1);
  J('M600,676C690,694 738,720 752,775C764,830 762,900 762,1010H700C716,870 700,760 600,676Z', c1d);
  J('M30,730C48,690 110,674 160,660C110,700 84,740 80,1010H18C16,860 14,790 30,730Z', c1l);
  const cut = T.cut;
  if (cut === 0) {
    J('M24,738C100,764 180,792 254,811L262,811C430,806 610,784 749,762L754,802C610,824 430,846 262,850L254,850C180,830 100,800 20,776Z', c2);
    J('M21,784C100,808 180,838 254,858L262,858C430,854 610,832 755,810L756,820C610,842 430,864 262,868L254,868C180,848 100,818 20,794Z', c3);
  }
  if (cut === 1) {
    J('M30,730C48,690 120,672 200,650L252,790L18,860C16,800 18,760 30,730ZM420,640C560,664 700,690 752,775C760,810 763,850 763,880L262,800Z', c2);
    J('M18,860L252,790L254,804L17,876ZM262,800L763,880V898L262,814Z', c3);
  }
  if (cut === 2) {
    J('M420,640C480,650 540,660 600,674L330,1010H150Z', c2);
    J('M612,676L640,684L390,1010H350Z', c3);
  }
  if (cut === 3) {
    J('M96,690L150,676L190,1010H120ZM560,664L620,680L590,1010H510Z', c2);
    J('M160,674L172,670L212,1010H200ZM536,660L548,662L498,1010H486Z', c3);
  }
  J('M250,790H270L252,1010H234Z', mixc(c1d, '#999999', 0.45));
  // collar of a race suit with its strap
  if (o.wear === 'suit') {
    const collar = 'M206,602C240,640 380,640 448,560L470,650C440,760 330,800 262,800C232,790 200,740 196,660Z';
    J(collar, c1d);
    J('M206,602C240,640 380,640 448,560L451,574C384,654 242,654 205,616Z', c2);
    J(collar, 'none', `stroke="${INK}" stroke-width="5" stroke-linejoin="round"`);
    J('M212,690L300,716L296,752L214,724Z', c3);
  } else {
    const collar = 'M204,628C240,672 300,694 330,692C390,684 430,640 452,598L472,664C440,764 330,804 262,804C232,794 200,748 196,676Z';
    J(collar, c1d);
    J(collar, 'none', `stroke="${INK}" stroke-width="5" stroke-linejoin="round"`);
    J('M270,690L300,694L276,792L256,792Z', mixc(c1d, '#999999', 0.45));
  }
  if (T.logo) out.push(`<image href="${T.logo}" x="${300 + (410 - 300) * wd}" y="858" width="120" height="90" preserveAspectRatio="xMidYMid meet"/>`);
  const ink = lum(c1) > 0.5 ? '#141418' : '#f6f1e4';
  if (cut !== 3 && o.wear === 'suit')
    out.push(
      `<text x="${300 + (132 - 300) * wd}" y="920" transform="rotate(3 130 920)" text-anchor="middle" font-family="Anton, Impact, sans-serif" font-size="${Math.min(58, Math.round(230 / Math.max(1, T.short.length)))}" fill="${ink}">${T.short.replace(/[^\w ]/g, '')}</text>`,
    );
  layer('head');
  const thin = old * 0.6;
  const FACE = `M190,184C176,205 170,232 171,254C164,272 166,286 172,300C166,318 165,334 168,352C${170 + thin * 8},372 176,388 181,402C176,412 178,420 183,428C180,438 184,448 190,456C190,480 200,506 226,516C256,526 290,514 320,494C360,470 410,440 440,396L470,380L476,260L420,170L300,130Z`,
    uid = `${o.id}-${age}-${T.id}`.replace(/[^\w-]/g, '');
  P(FACE, M);
  // light and shade in planes; older faces get more of them
  P('M204,196C238,180 300,178 334,184C338,206 342,222 352,238C322,226 280,232 250,244C232,238 214,240 196,248C194,230 196,212 204,196Z', LT);

  P('M392,250C420,300 414,360 384,396C350,434 300,470 258,518C290,520 310,502 320,494C360,470 410,440 440,396L470,380L476,260L430,190Z', plane);
  const soft = mixc(M, S1, EY === EYES.deep ? 0.75 : 0.16 + 0.7 * Math.max(old, teen > 0.3 ? 0 : f ? 0.15 : 0.45));
  P('M244,266C286,254 340,262 368,290C352,316 330,332 296,332C266,328 246,306 244,266Z', soft);
  P('M173,276C188,264 206,262 218,268C222,292 216,318 204,330C190,332 178,326 172,302Z', soft);
  P('M264,346C294,328 344,326 366,340C374,366 350,392 318,398C286,394 266,372 264,346Z', LT);
  P('M174,340C182,344 190,346 196,346C190,356 186,368 184,384C176,370 172,354 174,340Z', LT);
  P('M204,474C218,466 246,470 256,484C252,502 232,511 214,503C206,495 202,484 204,474Z', LT);
  if (old > 0.15) {
    const op = `opacity="${(0.35 + 0.65 * old).toFixed(2)}"`;
    for (const d of ['M206,216C240,202 290,204 326,210', 'M200,232C236,218 292,218 336,226'].slice(0, old > 0.45 ? 2 : 1)) line(d, M, 5, op);
    line('M262,326Q298,344 336,322', S1, 4, op);
    line('M270,388C288,404 294,424 288,446', S1, 5, op);
    line('M366,296L388,288M368,304L390,306', S1, 3.5, op);
    if (old > 0.6) P('M330,370C350,390 352,420 330,450C322,430 320,400 330,370Z', S1, 'opacity=".6"');
  }
  if (age >= 28 + 9 * so && age < 45) {
    line('M268,334Q290,344 318,334', S1, 3.2, 'opacity=".7"');
    line('M272,392C284,404 289,416 287,428', S1, 3.4, `opacity="${(0.3 + 0.35 * mid).toFixed(2)}"`);
    if (age > 31) line('M244,262L241,278', S1, 3.4, 'opacity=".7"');
  }
  if (!f && g.clef > 0.72) line('M224,486L226,502', S1, 5);
  if (mk) {
    P('M276,352C304,336 352,322 386,318C384,350 344,378 306,384C288,378 276,366 276,352Z', mixc(LIP, '#e0486a', 0.4), `opacity="${mk > 1 ? 0.34 : 0.2}"`);
    P('M172,346C182,342 192,346 194,352C190,362 184,370 178,372C172,364 170,354 172,346Z', mixc(LIP, '#e0486a', 0.4), `opacity="${mk > 1 ? 0.34 : 0.2}"`);
  }
  // nose
  const PN = (d: string, c: string) => raw(tr(d, N, W), c);
  PN('M222,250C236,246 246,250 252,262C248,300 256,330 270,348C282,366 274,386 252,390L196,392C184,386 180,374 188,362C202,338 214,300 222,250Z', M);
  PN('M224,254C234,250 240,254 240,264C236,300 234,326 226,346C216,356 204,352 202,344C212,316 220,290 224,254Z', LT);
  PN('M216,334C224,330 230,336 226,346C220,356 206,356 204,348Z', HI);
  PN('M252,262C248,300 256,330 270,348C282,366 274,386 252,390C256,374 248,362 240,356C246,330 242,296 252,262Z', plane);
  PN('M192,382C206,376 232,377 250,389L196,393Z', so ? mixc(S1, D, 0.25) : D);
  // mouth
  const lp = g.lip,
    m = 434 + g.mouthY,
    smile = ({ calm: 0, smile: 9, grin: 12, stern: -6, smirk: 3, proud: 1 } as Record<string, number>)[feel] ?? 0,
    rs = feel === 'smirk' ? 11 : smile,
    wide = smile > 6 ? 9 : smile < 0 ? -3 : 0,
    xl = 187 - wide * 0.5 + 4 * so,
    xr = 270 - 10 * so + wide * 1.3 + (kl - 0.5) * 10,
    yl = m - 1 - smile * 0.8,
    yr = m + 1 - rs,
    Y = (v: number) => (m + v * lp).toFixed(1),
    lipD = mixc(LIP, D, 0.35),
    stick = ['#c03a50', '#a81f3c', '#b4475a', '#93263f'][Math.floor(g.s3 * 4)];
  const up = mk ? mixc(mixc(LIP, D, 0.12), stick, mk > 1 ? 0.75 : 0.35) : f ? mixc(LIP, '#a01c30', 0.25) : lipD,
    lo = mk ? mixc(mixc(LIP, '#ffffff', 0.1), stick, mk > 1 ? 0.65 : 0.25) : f ? mixc(LIP, '#c62a3f', 0.3) : mixc(LIP, M, 0.35),
    op = feel === 'grin';
  const mid2 = m + 3 + Math.max(0, smile) * 0.35;
  P(`M${xl},${yl}C197,${Y(-10)} 206,${Y(-12)} 213,${Y(-8)}C224,${Y(-13)} 246,${Y(-8)} ${xr},${yr}C258,${mid2} 206,${mid2} ${xl},${yl}Z`, up);
  if (op) {
    P(`M${xl + 2},${yl + 1}C200,${m} 252,${m} ${xr - 3},${yr + 1}C262,${m + 17} 206,${m + 18} ${xl + 2},${yl + 1}Z`, D);
    P(`M${xl + 6},${yl + 4}C204,${m + 1} 250,${m + 1} ${xr - 12},${yr + 6}C254,${m + 11} 208,${m + 12} ${xl + 6},${yl + 4}Z`, '#f3ece0');
    P(`M${xl + 4},${m + 4}C206,${m + 14} 250,${m + 14} ${xr - 8},${m + 1}C258,${Y(22)} 226,${Y(27)} 208,${Y(24)}C196,${Y(20)} 192,${Y(12)} ${xl + 4},${m + 4}Z`, lo);
  } else {
    P(`M${xl + 2},${yl + 2}C206,${mid2 + 1} 256,${mid2 + 1} ${xr - 4},${yr + 1}C256,${Y(15)} 226,${Y(20)} 208,${Y(17)}C196,${Y(13)} 192,${Y(8)} ${xl + 2},${yl + 2}Z`, lo);
    line(`M${xl},${yl}C204,${mid2 + 1} 252,${mid2 + 1} ${xr + 2},${yr - 1}`, D, 3.6);
  }
  if (rs > 6) {
    if (teen < 0.7) line(`M268,390C286,402 ${xr + 20},${yr - 18} ${xr + 17},${yr + 2}`, S1, 3.6, 'opacity=".75"');
  }
  if (so && !op) line(`M208,${Y(10)}Q222,${Y(13)} 238,${Y(9)}`, mixc(lo, '#ffffff', 0.4), 4, 'opacity=".8"');
  P(`M204,${Y(op ? 30 : 22)}C218,${Y(op ? 35 : 27)} 236,${Y(op ? 34 : 26)} 246,${Y(op ? 28 : 20)}L242,${Y(op ? 35 : 27)}C230,${Y(op ? 39 : 31)} 214,${Y(op ? 39 : 31)} 204,${Y(op ? 30 : 22)}Z`, S1);
  {
    const PL = (d: string, w: number) => out.push(`<path d="${tr(d, N, W)}" fill="none" stroke="${INK}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`);
    PL(so ? 'M196,388C187,384 183,375 188,364' : 'M196,388C186,384 182,374 188,362C192,354 196,346 199,337', 3.6 - so);
    PL(so ? 'M250,389C266,388 273,378 269,366' : 'M250,389C270,388 278,376 271,358', 4 - so);
  }
  // eyes
  const iris = L.iris ?? '#3a1b0c';
  const eye = (cx: number, cy: number, w: number, h: number, ix: number) => {
    const tl = (cx > 250 ? 1 : -0.6) * (g.tilt * 0.5 + EY[2]);
    ix += g.gaze * (cx > 250 ? 1 : 0.6);
    const q = (x: number, y: number) =>
        W(x, y)
          .map(v => v.toFixed(1))
          .join(','),
      d = `M${q(cx - w, cy + 2 + tl)}Q${q(cx - w * 0.2, cy - h * 1.55)} ${q(cx + w, cy + 3 - tl)}Q${q(cx, cy + h * 1.3)} ${q(cx - w, cy + 2 + tl)}Z`,
      id = `e${o.id}-${age}-${T.id}-${cx}`.replace(/[^\w-]/g, ''),
      [a, b] = W(ix, cy - 1);
    // on dark skin a line needs a lighter lid behind it, or nobody sees it
    if (ln && skin < 3 && cx > 250) raw(`M${q(cx - w, cy + 2 + tl)}Q${q(cx - w * 0.1, cy - h * 3)} ${q(cx + w + 34, cy - 22 - tl)}Q${q(cx + w + 24, cy + 2)} ${q(cx + w, cy + 10 - tl)}Z`, mixc(LT, '#c98a5a', 0.45), 'opacity=".8"');
    if (mk) {
      const shadow = mk > 1 ? mixc(D, ['#7a3a52', '#6a4a2c', '#4a4a66'][Math.floor(g.s4 * 3)], 0.6) : mixc(S1, LIP, 0.5);
      raw(`M${q(cx - w, cy + 2 + tl)}Q${q(cx - w * 0.2, cy - h * 2.5)} ${q(cx + w + 11, cy - 5 - tl)}Q${q(cx + w * 0.3, cy)} ${q(cx - w, cy + 2 + tl)}Z`, shadow, `opacity="${(mk > 1 ? 0.75 : 0.5) * (ln && skin < 3 ? 0.4 : 1)}"`);
    }
    raw(d, mixc('#f3ebe0', M, 0.14));
    out.push(
      `<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})"><circle cx="${a}" cy="${b}" r="${11.8 * g.eye}" fill="${iris}"/><circle cx="${a}" cy="${b}" r="${5.6 * g.eye}" fill="#0a0605"/></g><circle cx="${a + 4}" cy="${b - 4}" r="2.8" fill="#fff"/>`,
    );
    out.push(
      `<path d="M${q(cx - w - 2, cy + 3 + tl)}Q${q(cx - w * 0.2, cy - h * 1.65)} ${ln && cx > 250 ? q(cx + w - 1, cy + 1 - tl) : q(cx + w + (f ? 12 : 7), cy + (f ? -1 : 6) - tl * 1.4)}" fill="none" stroke="${ln ? INK : la ? mixc(D, INK, 0.7) : D}" stroke-width="${f ? 7 + la + mk * 0.6 : 5.5}" stroke-linecap="round"/>`,
    );
    if (ln) {
      const far = cx < 250,
        c = INK,
        e = cx + w,
        u = cx - w;
      if (far) raw(`M${q(e, cy + 3 - tl)}Q${q(cx + w * 0.1, cy - h * 2)} ${q(u, cy - 3 + tl)}L${ln > 1 ? q(u - 8, cy - 13 + tl) : q(u - 4, cy - 1 + tl)}L${q(u, cy + 4 + tl)}Q${q(cx, cy - h * 1.3)} ${q(e, cy + 3 - tl)}Z`, c);
      else {
        const tip = ln > 1 ? q(e + 31, cy - 17 - tl) : q(e + 13, cy - 3 - tl);
        // thin at the nose, thick at the outer corner, and there it ends or runs out in a wing
        raw(`M${q(u - 2, cy + 3 + tl)}Q${q(cx - w * 0.1, cy - h * 2.15)} ${q(e + 3, cy - 5 - tl)}Q${q(e + (ln > 1 ? 16 : 8), cy - (ln > 1 ? 9 : 3) - tl)} ${tip}Q${q(e + (ln > 1 ? 17 : 8), cy + 3 - tl)} ${q(e - 1, cy + 8 - tl)}Q${q(cx - w * 0.1, cy - h * 1.3)} ${q(u - 2, cy + 3 + tl)}Z`, c);
        out.push(`<path d="M${q(cx + w * 0.1, cy + h * 0.78)}Q${q(cx + w * 0.62, cy + h * 0.72)} ${q(e + 1, cy + 5 - tl)}" fill="none" stroke="${c}" stroke-width="2.6" stroke-linecap="round"/>`);
      }
    }
    if (la && ln < 2) {
      const far = cx < 250,
        dark = mixc(D, INK, 0.8),
        [px, py] = [cx + w + 6, cy + 1 - tl];
      // the outer lashes, swept up and back; on the far eye they show past the edge of the face
      for (const [dx, dy, ex, ey] of far
        ? [[-w * 2.05, -4, -6, -9]]
        : [
            [0, 0, 15, -11],
            [-7, -5, 12, -14],
            [-16, -9, 8, -14],
          ])
        raw(
          `M${q(px + dx - 3, py + dy + 3)}Q${q(px + dx + ex * 0.5, py + dy + ey * 0.2)} ${q(px + dx + ex, py + dy + ey)}Q${q(px + dx + ex * 0.3, py + dy + ey * 0.7)} ${q(px + dx - 4, py + dy - 3)}Z`,
          dark,
        );
    }
  };
  const eh = (13 + g.lid * 2.5 - old * 2.5) * g.eye * (0.9 + 0.1 * g.open) * EY[1] * (smile > 6 ? 0.84 : feel === 'proud' ? 0.86 : 1);
  const ey = (kd - 0.5) * 12,
    ex = (kx - 0.5) * 8,
    ew = EY[0];
  eye(299 + ex, 302 + ey, 25 * g.eye * ew, eh, 293 + ex);
  eye(193 - ex * 0.3, 304 + ey, 17 * g.eye * ew, eh - 1, 190 - ex * 0.3);
  if (EY === EYES.hooded)
    P(`M${268 + ex},${294 + ey}C${288 + ex},${276 + ey} ${322 + ex},${280 + ey} ${336 + ex},${310 + ey}C${316 + ex},${288 + ey} ${290 + ex},${282 + ey} ${268 + ex},${294 + ey}Z`, mixc(M, S1, 0.8));
  if (smile > 6) line(`M${276 + ex},${322 + ey}Q${300 + ex},${330 + ey} ${324 + ex},${318 + ey}`, S1, 3.6);
  if (EY[3] && g.lid > 0.25) line(`M${270 + ex},${290 + ey - (EY[1] - 1) * 10}Q${290 + ex},${271 + ey - (EY[1] - 1) * 16} ${330 + ex},${293 + ey}`, S1, 3.2);
  // ear
  const E: Warp = (x, y) => [456 + (x - 456) * g.ear, 320 + (y - 320) * g.ear];
  const hideEar = ['long', 'bob', 'waves', 'lob', 'fringe', 'curly'].includes(hs);
  if (!hideEar) {
    const PE = (d: string, c: string) => raw(tr(d, E, W), c);
    PE('M438,300C436,268 458,256 468,272C476,292 472,340 462,372C448,382 440,360 440,340Z', M);
    PE('M448,300C448,280 460,274 464,284C466,306 462,334 456,348C448,346 446,320 448,300Z', S1);
    PE('M462,266C472,272 474,300 468,340C470,310 470,286 462,266Z', LT);
  }
  if (skin > 4 && kx > 0.66) {
    const k = rngOf(o.id + 'fr');
    for (let i = 0; i < 26; i++) {
      const a = k(),
        q = W(a < 0.75 ? 262 + k() * 80 : 178 + k() * 18, 338 + k() * 34);
      out.push(`<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(1.6 + k() * 1.5).toFixed(1)}" fill="${mixc(S1, '#a8562c', 0.4)}" opacity=".7"/>`);
    }
  }
  if (hs === 'bald') {
    P('M' + js(dome(0.985, 190, 385)) + 'L466,268L440,300L418,292L300,230L200,230Z', M);
    P('M' + js(dome(0.985, 300, 385)) + 'L466,268L440,290C440,230 430,170 404,124Z', S1, 'opacity=".7"');
    P('M224,168C262,122 340,112 398,146C350,142 290,150 250,180C240,176 230,174 224,168Z', LT);
    P('M256,142C296,122 336,122 366,134C326,134 290,142 262,156Z', HI);
  }
  layer('hair');
  const rx = recede * 46,
    ry = recede * 34;
  const hl: Point[] =
    f || recede < 0.12
      ? [
          [182, 206],
          [196, 190],
          [250, 182],
          [322, 184],
          [356, 214],
          [384, 256],
          [414, 292],
        ]
      : [
          [188, 192 - ry * 0.5],
          [214, 186 - ry],
          [262, 182 - ry],
          [324 + rx * 0.4, 176 - ry * 0.8],
          [348 + rx, 212],
          [372 + rx * 0.5, 256],
          [418, 292],
        ];
  {
    const up = (kl - 0.5) * 20,
      pk = kd > 0.75 ? 16 : 0;
    hl.forEach((p, i) => {
      if (i < 5) p[1] += up * (i ? 1 : 0.4);
      if (i === 2) p[1] += pk;
    });
  }
  const side: Point[] = so
      ? [
          [432, 292],
          [440, 306],
        ]
      : [
          [432, 320],
          [430, 362],
        ],
    inner = hl.concat(side).reverse();
  const cap = (v: number, bump: number, ja: number, st: number, col: string) =>
    P('M' + js(dome(v, 188, 392, bump)) + 'L474,372L468,268C452,258 440,272 438,300L' + (so ? '440,308L' : '442,362L') + jag(inner, ja, st) + 'Z', col);
  const hi = (v: number, top: Point[], col: string) => P('M' + js(dome(v, 212, 385)) + 'L466,268C456,258 446,264 441,282L' + jag(top, tight ? 5 : 0, 10) + 'Z', col);
  const topc: Point[] = [
    [441, 282],
    [437, 240],
    [420, 200],
    [392, 166],
    [352, 146],
    [306, 138],
    [258, 146],
    [206, 172],
  ];
  if (hs === 'bald') {
    P('M470,378C486,330 492,290 480,226C470,214 452,216 444,238C440,262 428,284 418,292L432,320L432,362L442,362L438,300C440,272 452,258 466,268Z', hc[2]);
    P('M480,226C492,290 486,330 470,378C474,330 474,290 468,262Z', hc[1]);
  } else if (hs === 'buzz' || hs === 'crop') {
    const v = hs === 'buzz' ? 1 : 1.05 * g.vol;
    cap(v, 0, tight ? 5 : hs === 'crop' ? 7 : 3, tight ? 11 : 14, hc[1]);
    hi(v, topc, hc[2]);
    if (hs === 'crop' && !tight)
      for (let i = 0; i < 9; i++)
        lock(
          [
            [232 + i * 24, 128 - 14 * Math.sin((i / 8) * 3.1)],
            [224 + i * 23, 146],
            [214 + i * 22, 164],
            [196 + i * 21, 190 + (i > 5 ? (i - 5) * 14 : 0)],
          ],
          3,
          9,
          hc[[2, 3, 1, 2, 3, 2, 1, 2, 1][i]],
        );
    P('M' + js(dome(v, 318, 392)) + 'L470,372C478,320 476,250 440,150Z', hc[0], 'opacity=".6"');
  } else if (hs === 'curls' || hs === 'curly') {
    const fro = tight && hs === 'curls',
      v = fro ? 1.38 : 1.2;
    if (fro) P('M' + js(dome(v, 176, 404, 13, 72)) + 'L468,300C452,258 440,272 438,300L' + (so ? '440,308L' : '442,350L') + jag(inner, 5, 11) + 'Z', hc[1]);
    else cap(v, 13, 8, 18, hc[1]);
    const c: [number, number, number][] = [
      [230, 150, 30],
      [272, 124, 34],
      [322, 112, 36],
      [372, 122, 36],
      [416, 152, 34],
      [448, 196, 32],
      [250, 172, 20],
      [404, 206, 26],
      [350, 152, 26],
      [300, 150, 22],
      [462, 240, 24],
    ];
    c.forEach(([x, y, q], i) => {
      const k = fro ? 1.12 : 1,
        X = 327 + (x - 327) * k,
        Y = 250 + (y - 250) * k * (fro ? 1.06 : 1);
      line(
        `M${X - q * 0.6},${Y + q * 0.3}C${X - q * 0.7},${Y - q * 0.7} ${X + q * 0.6},${Y - q * 0.8} ${X + q * 0.6},${Y + q * 0.1}C${X + q * 0.5},${Y + q * 0.6} ${X},${Y + q * 0.5} ${X + q * 0.05},${Y}`,
        hc[i % 3 === 0 ? 3 : 2],
        fro ? 6 : 7,
      );
    });
  } else if (hs === 'side' || hs === 'quiff' || hs === 'slick') {
    const q = hs === 'quiff',
      v = (q ? 1.13 : hs === 'slick' ? 1.01 : 1.05) * (hs === 'slick' ? 1 : g.vol);
    cap(v, 0, 0, 40, hc[1]);
    for (let i = 0; i < 13; i++) {
      const t = i / 12,
        sx = 186 + t * 150,
        sy = 198 - 26 * Math.sin(t * 2.4) + t * 4;
      lock(
        q
          ? [
              [sx + 4, sy],
              [sx - 26 + t * 30, 120 - t * 18],
              [sx + 90, 70 + t * 30],
              [470 - t * 20, 170 + t * 120],
            ]
          : [
              [sx, sy],
              [sx + 24, 150 - t * 40],
              [sx + 110, 90 + t * 60],
              [480 - t * 26, 210 + t * 110],
            ],
        3,
        q ? 11 : 9,
        hc[[2, 3, 2, 1, 2, 3, 1, 2, 2, 0, 2, 3, 1][i]],
      );
    }
    for (let i = 0; i < 7; i++)
      lock(
        [
          [214 + i * 30, 140 - Math.sin((i / 6) * 3) * 24],
          [270 + i * 30, 100 + i * 8],
          [380 + i * 14, 110 + i * 18],
          [474 - i * 3, 190 + i * 26],
        ],
        2,
        7,
        hc[[2, 3, 2, 0, 2, 3, 2][i]],
      );
    if (q) P('M182,206C170,150 190,104 250,92C300,82 330,96 340,110C300,112 260,132 236,186C216,186 196,190 182,206Z', hc[2]);
  } else if (hs === 'long' || hs === 'bob') {
    const e = hs === 'long' ? 640 : 496;
    P(
      'M' +
        js(dome(1.08, 186, 372)) +
        `C520,360 ${hs === 'long' ? '520,520 500,' + e : '520,430 506,' + e}C470,${e + 20} 430,${e + 10} 404,${e - 24}C424,540 432,440 424,350C416,296 380,250 340,186C290,176 220,180 182,206Z`.replace(
          '424,540',
          hs === 'long' ? '424,540' : '420,470',
        ),
      hc[2],
    );
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      lock(
        [
          [330 + t * 40, 112 + t * 20],
          [400 + t * 40, 170 + t * 20],
          [448 + t * 36, 320],
          [(hs === 'long' ? 430 : 424) + t * 66, e - 20 + Math.sin(t * 3) * 30],
        ],
        3,
        8,
        hc[[1, 3, 2, 1, 3, 2, 0, 3, 1][i]],
      );
    }
    for (let i = 0; i < 4; i++)
      lock(
        [
          [322 - i * 6, 116 + i * 6],
          [270 - i * 10, 120 + i * 8],
          [220 - i * 6, 146 + i * 8],
          [186 + i * 8, 204 - i * 4],
        ],
        3,
        8,
        hc[[3, 1, 3, 1][i]],
      );
  } else if (wavy) {
    const half = hs === 'halfup',
      e = tip - 20;
    // the near side falls from the parting past the ear, in front of the shoulder
    P(
      'M' +
        js(dome(1.13, 186, 372)) +
        'L' +
        js(wave(489, 296, e, 14)) +
        'L' +
        js([
          [470, e + 26],
          [430, e + 14],
        ]) +
        'L' +
        js(wave(half ? 452 : 424, half ? 330 : 300, e, 13, -14).reverse()) +
        (half ? 'L446,268' : '') +
        'C408,262 384,226 344,188C300,172 226,176 182,208Z',
      hc[1],
    );
    for (let i = 0; i < 7; i++) strand((half ? 462 : 438) + i * (half ? 7 : 11), 300 + i * 4, e + 8 - Math.abs(i - 3) * 5, 13, -10 + i * 3, 8, hc[[3, 2, 1, 3, 2, 0, 2][i]]);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      lock([[318 + t * 44, 104 + t * 16], [392 + t * 40, 140 + t * 20], [430 + t * 46, 220], half ? [470 + t * 14, 214 + t * 30] : [440 + t * 64, 340]], 3, 9, hc[[2, 3, 2, 0, 3, 2, 2, 3, 2][i]]);
    }
    for (let i = 0; i < 6; i++)
      lock(
        [
          [322 - i * 4, 104 + i * 5],
          [262 - i * 8, 108 + i * 9],
          [206 - i * 2, 140 + i * 9],
          [180 + i * 3, 212 - i * 2],
        ],
        3,
        10,
        hc[[2, 3, 2, 1, 3, 2][i]],
      );
    if (half)
      for (let i = 0; i < 4; i++)
        lock(
          [
            [462, 200 + i * 6],
            [500, 190 + i * 8],
            [524 - i * 6, 260],
            [512 - i * 10, 350 + i * 14],
          ],
          6,
          11,
          hc[[2, 3, 1, 2][i]],
        );
  } else if (hs === 'fringe') {
    P('M' + js(dome(1.08, 184, 372)) + 'C520,360 520,430 506,496C470,516 430,506 404,472C420,440 430,390 424,330L410,262C340,250 240,250 180,262C170,240 170,220 176,200Z', hc[1]);
    for (let i = 0; i < 12; i++)
      lock(
        [
          [316 + i * 7, 104 + i * 3],
          [262 + i * 12, 126],
          [206 + i * 17, 180],
          [184 + i * 20, 268 - Math.sin((i / 11) * 3.1) * 8],
        ],
        3,
        13,
        hc[[2, 1, 2, 3, 2, 1, 3, 2, 2, 1, 2, 3][i]],
      );
    for (let i = 0; i < 8; i++)
      lock(
        [
          [372 + i * 8, 116 + i * 6],
          [430 + i * 5, 180 + i * 4],
          [440 + i * 9, 320],
          [420 + i * 11, 484 + Math.sin(i / 2.4) * 12],
        ],
        3,
        9,
        hc[[2, 3, 2, 1, 3, 2, 0, 2][i]],
      );
  } else if (hs === 'pixie') {
    cap(1.09, 0, 0, 40, hc[1]);
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      lock(
        [
          [430 - t * 40, 120 + t * 10],
          [360 - t * 40, 66 + t * 24],
          [250 - t * 20, 96 + t * 20],
          [174 + t * 60, 226 - t * 34],
        ],
        4,
        12,
        hc[[1, 2, 3, 2, 1, 2, 3, 2, 0, 2, 3][i]],
      );
    }
    for (let i = 0; i < 8; i++)
      lock(
        [
          [400 + i * 8, 108 + i * 12],
          [440 + i * 4, 160 + i * 10],
          [452 + i * 3, 220 + i * 6],
          [432 + i * 7, 292 + i * 10],
        ],
        3,
        10,
        hc[[2, 3, 2, 1, 2, 3, 2, 1][i]],
      );
  } else if (hs === 'highpony' || hs === 'sidebraid') {
    const tied = hs === 'highpony';
    cap(1.03, 0, 0, 40, hc[1]);
    for (let i = 0; i < 11; i++) {
      const t = i / 10;
      lock(
        [[186 + t * 220, 200 - 22 * Math.sin(t * 2.2) + t * t * 70], [230 + t * 170, 126 + t * 60], [330 + t * 90, 96 + t * 90], tied ? [424, 100 + t * 14] : [474 - t * 6, 250 + t * 90]],
        3,
        9,
        hc[i % 3 === 1 ? 3 : 2],
      );
    }
    if (tied) P('M402,82C416,70 440,84 446,104C440,122 418,124 404,112Z', T.trim);
    // a loose strand beside the face
    lock(
      [
        [372, 226],
        [398, 268],
        [414, 330],
        [396, 392],
      ],
      2,
      5,
      hc[2],
    );
    if (!tied) {
      for (let i = 0; i < 8; i++) {
        const y = 372 + i * 40,
          x = 468 - i * 9,
          w = i ? 27 - i * 1.6 : 15;
        lock(
          [
            [x + w, y - 26],
            [x + w * 0.9, y + 4],
            [x + 6, y + 22],
            [x - w * 0.5, y + 34],
          ],
          9,
          14 - i * 0.7,
          hc[i % 2 ? 2 : 1],
        );
        lock(
          [
            [x - w, y - 22],
            [x - w * 0.9, y + 8],
            [x - 4, y + 26],
            [x + w * 0.5, y + 38],
          ],
          9,
          14 - i * 0.7,
          hc[i % 2 ? 3 : 2],
        );
      }
      const [x, y] = [396, 690];
      P(`M${x - 12},${y - 8}L${x + 14},${y - 4}L${x + 12},${y + 10}L${x - 14},${y + 6}Z`, T.trim);
      for (let i = 0; i < 4; i++)
        lock(
          [
            [x - 6 + i * 4, y + 6],
            [x - 10 + i * 6, y + 24],
            [x - 8 + i * 6, y + 40],
            [x - 4 + i * 3, y + 58 - i * 4],
          ],
          4,
          6,
          hc[i % 2 ? 1 : 2],
        );
    }
  } else if (hs === 'pony' || hs === 'bun' || hs === 'braids' || hs === 'locs') {
    cap(1.02, 0, 0, 40, hc[1]);
    const n = hs === 'braids' ? 8 : 10;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      lock(
        [
          [190 + t * 190, 196 - 20 * Math.sin(t * 2.2) + t * t * 50],
          [230 + t * 170, 130 + t * 50],
          [360 + t * 70, 100 + t * 90],
          hs === 'bun' || hs === 'pony' ? [458, 150 + t * 30] : [486 - t * 10, 170 + t * 110],
        ],
        3,
        hs === 'braids' || hs === 'locs' ? 7 : 9,
        hc[i % 3 === 1 ? 3 : 2],
        hs === 'locs',
      );
    }
    if (hs === 'locs')
      for (let i = 0; i < 4; i++)
        lock(
          [
            [420 + i * 14, 190 + i * 10],
            [470 + i * 6, 290],
            [474 + i * 7, 400],
            [462 + i * 12, 520 - i * 18],
          ],
          8,
          10,
          hc[i % 2 ? 2 : 3],
          true,
        );
  }
  layer('brow');
  const bw = g.brow,
    ar = (kb - 0.3) * 13 * (1 - 0.4 * la) + 7 * la + (feel === 'proud' ? 5 : 0),
    bi = ey - 5 * la + g.browA * 0.4 * (1 - 0.5 * la) + (feel === 'stern' ? 9 - 4 * la : smile > 6 ? -3 : 0),
    bt = ey - 7 * la + (kg - 0.5) * 12 * (1 - 0.4 * la) - (feel === 'stern' ? 5 : 0),
    rz = feel === 'smirk' ? -9 : 0;
  P(
    `M246,${276 + bi}C264,${264 + bi * 0.6 - ar * 0.4} 300,${257 - ar + ey + rz} 326,${260 - ar + ey + rz}C348,${265 - ar * 0.6 + ey + rz} 364,${277 + bt} 380,${291 + bt}C352,${278 + bt * 0.7 + bw} 326,${270 + 6 * bw - ar + ey + rz - 3 * la} 296,${267 + 10 * bw - 4 * la - ar * 0.8 + ey + rz}C274,${269 + 10 * bw - 4 * la + bi * 0.6 - ar * 0.3} 260,${274 + 10 * bw - 3 * la + bi} 250,${278 + 9 * bw + bi}Z`,
    br,
  );
  P(
    `M214,${276 + bi}C202,${264 + bi * 0.5 - ar * 0.4} 184,${262 - ar * 0.8 + ey} 170,${276 + bt * 0.6}C182,${272 + 4 * bw - ar * 0.6 + ey} 196,${274 + 8 * bw - 4 * la + bi * 0.4} 210,${278 + 10 * bw - 3 * la + bi}Z`,
    br,
  );
  if (old > 0.75 && !f) {
    for (let i = 0; i < 5; i++)
      lock(
        [
          [290 + i * 18, 266 + i * 3],
          [300 + i * 18, 262 + i * 3],
          [318 + i * 16, 268 + i * 5],
          [330 + i * 14, 284 + i * 5],
        ],
        2,
        5,
        br,
      );
    for (let i = 0; i < 3; i++)
      lock(
        [
          [200 - i * 9, 270],
          [186 - i * 8, 266],
          [172 - i * 6, 276],
          [166 - i * 5, 292 - i * 4],
        ],
        2,
        5,
        br,
      );
  }

  const jawPath =
    'M446,362L432,362L424,352L404,372C380,384 350,392 326,404C308,412 296,412 284,406C278,416 280,440 272,452C250,470 214,470 196,458L183,440C180,450 186,470 190,480C194,506 206,522 230,528C262,534 300,522 330,502C372,476 430,440 452,392Z';
  const stash = (w: number, cs: string[]) => {
    const c: Curve[] = [
      [
        [216, 396],
        [250, 390],
        [280, 412],
        [298, 448],
      ],
      [
        [210, 396],
        [194, 394],
        [184, 410],
        [180, 446],
      ],
    ];
    for (const [k, q] of c.entries())
      for (let i = 0; i < 4; i++) lock(q.map(([x, y], j) => [x + (j > 1 ? (k ? -i * 1.5 : i * 2.5) : 0), y + (j < 3 ? i * 4 : 0)]) as Curve, 5, w - i, cs[[1, 2, 2, 3][i]]);
  };
  layer(bd === 'stubble' ? 'stub' : 'beard');
  if (bd === 'stubble') {
    out.push(`<clipPath id="j${uid}"><path d="${tr(FACE, W)}"/></clipPath>`);
    P(jawPath + 'M196,404C214,396 252,398 284,412L276,424C246,412 212,412 192,420Z', mixc(M, bc[1], 0.45), `opacity=".5" clip-path="url(#j${uid})"`);
  }
  if (bd === 'moustache') stash(9, bc);
  if (bd === 'goatee') {
    stash(8, bc);
    P('M196,456C214,468 250,468 276,450C284,480 270,520 238,530C210,530 192,500 196,456Z', bc[1]);
    for (let i = 0; i < 6; i++)
      lock(
        [
          [206 + i * 11, 464],
          [206 + i * 11, 484],
          [214 + i * 7, 506],
          [226 + i * 4, 534],
        ],
        2,
        5,
        bc[i % 2 ? 3 : 2],
      );
  }
  if (bd === 'short' || bd === 'full') {
    const e = bd === 'full' ? 46 : 8;
    P(jawPath, bc[1]);
    if (e > 9) P('M190,470C186,520 206,572 246,582C310,580 400,510 452,392L330,470Z', bc[1]);
    for (let i = 0; i < 15; i++) {
      const t = i / 14,
        x = 434 - t * 236,
        y = 370 + Math.sin(t * 1.6) * 88 + (t > 0.8 ? -(t - 0.8) * 30 : 0);
      const y0 = x < 290 ? Math.max(y, g.mouthY + 474) : y;
      lock(
        [
          [x, y0],
          [x - 2, y0 + 18],
          [x - 10 + t * 20, y + 44 + e * 0.5],
          [x - 34 + t * 60, Math.min(590, y + 52 + e * (0.7 + t * 0.5))],
        ],
        3,
        9,
        bc[[2, 1, 3, 2, 1, 2, 3, 0][i % 8]],
      );
    }
    stash(9, bc);
  }
  if (bd === 'long') {
    // long, straight, resting on the chest, leaning the way the wind has taught it
    const F = (u: number): Curve => [
      bz(
        [
          [446, 372],
          [400, 392],
          [290, 456],
          [186, 446],
        ],
        u,
      ),
      [446 - u * 246, 520 + u * 50],
      [452 - u * 220, 620],
      [392 - u * 92 + Math.sin(u * 3.14) * 8, 690 + Math.sin(u * 3.14) * 62],
    ];
    const eA = F(0),
      eB = F(1),
      pt = (p: Curve, rev = false) => Array.from({ length: 23 }, (_, i) => bz(p, (rev ? 22 - i : i) / 23));
    P(
      'M446,366L458,390L' + js(pt(eA)) + 'L' + js(pt(eB, true)) + 'C166,440 160,400 168,378C182,396 204,402 232,394L300,404C330,380 350,356 372,352L382,366L394,350L404,366L416,350L426,366L436,354Z',
      bc[1],
    );
    const k = rngOf(o.id + 'beard'),
      q = (a: number, b: number) => a + (b - a) * k();
    for (let i = 0; i < 15; i++) {
      const p = F(i / 14);
      p[3] = [p[3][0] + q(-6, 6), p[3][1] + q(-46, 22)];
      lock(p, 2, 17, bc[[2, 1, 2, 3, 0][i % 5]]);
    }
    for (let i = 0; i < 17; i++) {
      const p = F((i + 0.5) / 17);
      p[3] = [p[3][0] + q(-8, 8), p[3][1] + q(-60, 26)];
      lock(p, 1, q(7, 11.5), bc[3]);
    }
    for (let i = 0; i < 13; i++) {
      const p = F((i + 0.8) / 13.6);
      const t = q(0.1, 0.35),
        e = q(0.62, 0.95),
        mm = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t],
        cut = (p: Curve, t: number): [Curve, Curve] => {
          const a = mm(p[0], p[1], t),
            b = mm(p[1], p[2], t),
            c = mm(p[2], p[3], t),
            d = mm(a, b, t),
            h = mm(b, c, t),
            m = mm(d, h, t);
          return [
            [p[0], a, d, m],
            [m, h, c, p[3]],
          ];
        };
      lock(cut(cut(p, e)[0], t / e)[1], 1, q(2, 4), bc[i % 3 ? 1 : 0]);
    }
    P('M190,430C214,438 246,438 268,432C256,452 226,460 206,454Z', mixc(LIP, M, 0.35));
    line('M187,433C214,437 246,437 272,432', D, 4);
    for (const [dy, w, c] of [
      [28, 15, 1],
      [18, 15, 2],
      [8, 14, 3],
      [0, 12, 3],
    ])
      lock(
        [
          [216, 394 + dy * 0.35],
          [262, 386 + dy],
          [296, 424 + dy],
          [332 + dy * 0.5, 512 + dy],
        ],
        5,
        w,
        bc[c],
      );
    for (const dy of [8, 18])
      lock(
        [
          [232, 398 + dy * 0.4],
          [266, 394 + dy],
          [296, 430 + dy],
          [324 + dy, 506 + dy],
        ],
        1,
        2.4,
        bc[1],
      );
    for (const [dx, w, c] of [
      [13, 11, 1],
      [6, 11, 2],
      [0, 10, 3],
    ])
      lock(
        [
          [212, 394],
          [190, 390 + dx],
          [176 + dx, 420],
          [180 + dx * 1.2, 516],
        ],
        5,
        w,
        bc[c],
      );
  }
  layer('front');
  if (ring && !hideEar) {
    const [a, b] = W(456, 366);
    if (ring === 'hoop')
      out.push(`<circle cx="${a}" cy="${b + 16}" r="17" fill="none" stroke="${INK}" stroke-width="11"/><circle cx="${a}" cy="${b + 16}" r="17" fill="none" stroke="#e2b64a" stroke-width="6"/>`);
    else out.push(`<circle cx="${a}" cy="${b - 2}" r="7" fill="#f4f1e8" stroke="${INK}" stroke-width="3.5"/>`);
  }
  if (o.headset) {
    const v = hs === 'curls' ? ((L.tight ?? skin < 3) ? 1.36 : 1.18) : 1.09;
    out.push(
      `<path d="M${js(dome(v, 262, 372).map(([x, y]) => W(x, y)))}" fill="none" stroke="${INK}" stroke-width="25"/><path d="M${js(dome(v, 262, 372).map(([x, y]) => W(x, y)))}" fill="none" stroke="#3b4149" stroke-width="15"/>`,
    );
    const [a, b] = W(456, 322);
    line('M448,346C420,420 340,466 268,456', INK, 9);
    out.push(`<ellipse cx="${a}" cy="${b}" rx="30" ry="44" fill="#23272d" stroke="${INK}" stroke-width="5"/><ellipse cx="${a + 5}" cy="${b}" rx="16" ry="28" fill="${lum(c1) < 0.12 ? c2 : c1}"/>`);
    line('M282,458L258,452', INK, 18);
  }
  if (L.glasses || (L.glasses === undefined && age > 40 && kg > 0.72)) {
    const G = L.glasses || ['#17171b', '#5a3a22', '#b9bcc0'][Math.floor(kb * 3)];
    line('M262,288C262,276 340,276 344,290C346,320 330,334 302,334C274,334 264,318 262,288Z', G, 6);
    line('M174,290C176,280 214,280 218,290C218,316 210,332 194,332C180,332 174,314 174,290Z', G, 6);
    line('M218,296C230,288 250,288 262,296M344,298L440,296', G, 6);
  }
  out.push('</g>');
  return out.join('');
}
/** The whole figure without a ground, to stand on a poster, or the head on the team's colour, for lists. */
export function drawPortrait(o: Portrait, view: 'figure' | 'head') {
  const art = layers(view === 'head' ? { ...o, suit: { ...o.suit, logo: undefined } } : o);
  if (view === 'figure') return `<svg class="person" viewBox="0 40 800 920" aria-hidden="true">${art}</svg>`;
  const [a, b] = o.suit.colours,
    l = lum(a),
    ground = l < 0.2 ? mixc(a, '#ffffff', lum(b) > 0.45 ? 0.32 : 0.2) : l > 0.8 ? mixc(a, '#8a949c', 0.45) : mixc(a, '#ffffff', 0.3);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="50 46 584 584"><path fill="${ground}" d="M0,0H800V960H0Z"/><path fill="${o.suit.trim}" opacity=".55" d="M0,600L800,330V400L0,670Z"/>${art}</svg>`;
}
