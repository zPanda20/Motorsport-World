// Seeded randomness. A stream is named by the save's seed and its keys, so two parts of the
// world never share numbers and adding a new part changes nobody else's results.
import type { Rng } from './types.ts';

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

export function rngOf(seed: number, ...keys: (string | number)[]): Rng {
  let a = hash(seed + '|' + keys.join('|'));
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (n: number) => Math.floor(next() * n);
  return {
    next, int,
    pick: list => list[int(list.length)],
    range: (a, b) => a + next() * (b - a),
    // Sum of uniforms: close enough to a bell curve, cheap and the same on every machine.
    normal: (mean = 0, sd = 1) => mean + sd * ((next() + next() + next() + next() + next() + next() - 3) * Math.SQRT2),
  };
}

export function shuffled<T>(list: readonly T[], rng: Rng): T[] {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) { const j = rng.int(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
