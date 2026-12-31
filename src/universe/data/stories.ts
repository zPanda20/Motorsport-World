// Who runs a team and who its rivals are: Luke's answers on his team pages (31 December 2026).
// Rows name teams that arrive later too (Mercedes, Chromapunk and Riftline come with RallyX): a row
// counts from the season both teams are there. To add a rival or an owner, add a line here.

/** Two teams, and the series family they are rivals in when it isn't everywhere. */
export type RivalSeed = [a: string, b: string, family?: string];
export const rivals: RivalSeed[] = [
  ['ironmile-racing', 'silver-bullet-racing'],
  ['insurgent-motorsport', 'phantom-talon'],
  ['bmw-works-racing', 'mercedes-motorsport'],
  ['audi-sport', 'porsche-motorsport'],
  ['sugar-rush-racing', 'chromapunk-racing'],
  ['hornet-sports', 'chaparral'],
  ['monarch-works', 'imperial-racing'],
  ['al-saqr-racing', 'palanca-negra-racing'],
  ['dragon-racing', 'chaparral', 'r500'],
  ['extreme-speed-motorsports', 'flying-lizard'],
  ['scuderia-ferrari-works-racing', 'ford-performance-racing', 'endurance'],
  ['artemis-racing', 'riftline-motorsport'],
  ['copperline-racing', 'escuderia-grifo'],
  ['joest-racing', 'manthey-racing'],
  ['strakka-racing', 'danseker-racing'],
];
export const familyNames: Record<string, string> = { r500: 'in R500', endurance: 'at Le Mans' };

/** Somebody who owns a team and runs it as its team principal, for as long as the computer has the team. */
export type OwnerSeed = { id: string; orgId: string; name: string; code: string; country: string; gender: 'f' | 'm'; born: number; skill: number;
  /** For the portrait, in Luke's words. */ look: string };
export const owners: OwnerSeed[] = [
  { id: 'papa-fox', orgId: 'palanca-negra-racing', name: 'Papa Fox', code: 'FOX', country: 'ANG', gender: 'm', born: 1941, skill: 78,
    look: 'An old dark-skinned Black man with a long, wind-swept, straight white beard and short hair.' },
];
