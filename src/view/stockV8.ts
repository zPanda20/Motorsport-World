// The stock cars' V8, retuned for this game. Luke heard a turbo in Parc Fermé's version: "They are deep NA V8s".
// It never had one, but three things added up to it: a rush of air that rose and fell with the throttle, the whine of
// the gears, and one smooth note climbing with the revs. So those go, and the uneven growl of the two pipes leads.
import { V8 } from '../../content/generated/parc-ferme-gen4/client/src/audio/v8Voice.ts';

type Loose<T> = T extends number ? number : { readonly [K in keyof T]: Loose<T[K]> };

export const STOCK_V8: Partial<Loose<typeof V8>> = {
  // Lower: the note of all eight cylinders is about 290 Hz flat out, and the growl under it 110.
  revs: [800, 4500],
  far: 0.1,
  // Longer, rounder puffs with little hiss in them, no rush of air and no whine.
  puff: 0.0026,
  grit: 0.12,
  intake: 0,
  gears: 0,
  loose: [0.03, 0.09],
  recorded: 0.2,
  exhaust: [[70, 0.8, 1.8], [125, 0.9, 2.8], [210, 1, 1.4], [520, 0.8, 1.6], [1000, 0.8, 0.7]],
  // What small speakers can play of it, lower than before.
  bark: [600, 0.55, 0.7, 2],
  top: [1000, 2400],
  // Gently: at Parc Fermé's 2.4 and 2.2 these stronger notes were cut off flat a fifth of the time, and that crackled.
  drive: [0.9, 0.9],
  // No bangs with the throttle shut: from a whole field they are a steady crackle too.
  bangs: 0,
  level: 0.7,
};

/** The pinned file stays as it is: its numbers are read while it plays, so they can be set before the first car. */
export const tuneStockV8 = () => { Object.assign(V8, STOCK_V8); };
