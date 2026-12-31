// Teams that come into GT3 with a make's new car, because the Garage has painted that car for them.
// The paintings are the Garage's (src/gt3.ts there): a team wears those with its name on the car's model.
import type { Id, RegionId } from '../types.ts';

export type Gt3Newcomer = { id: Id; name: string; short: string; region: RegionId; country: string; colours: [string, string]; rep: number;
  makeId: Id; modelId: Id; numbers: [string, string]; /** A pair of paintings for the big days: `<special>-1` and `-2`. */ special?: string };

export const GT3_NEWCOMERS: Gt3Newcomer[] = [
  { id: 'riftline-motorsport', name: 'Riftline Motorsport', short: 'RFT', region: 'europe', country: 'ITA', colours: ['#f5f5f5', '#101112'], rep: 66,
    makeId: 'lamborghini', modelId: 'gt3/lamborghini-huracan-gt3', numbers: ['41', '42'] },
  { id: 'chromapunk-racing', name: 'Chromapunk Racing', short: 'CHR', region: 'asia-pacific', country: 'JPN', colours: ['#ff267d', '#c9fa20'], rep: 66,
    makeId: 'audi', modelId: 'gt3/audi-r8-2015-gt3', numbers: ['66', '67'] },
  { id: 'hornet-sports', name: 'Hornet Sports', short: 'HOR', region: 'americas', country: 'USA', colours: ['#f2c500', '#111111'], rep: 79,
    makeId: 'cadillac', modelId: 'gt3/cadillac-ats-v-gt3', numbers: ['28', '63'] },
  { id: 'sugar-rush-racing', name: 'Sugar Rush Racing', short: 'SRR', region: 'asia-pacific', country: 'KOR', colours: ['#e6399b', '#f4f4f1'], rep: 71,
    makeId: 'honda', modelId: 'gt3/honda-nsx', numbers: ['48', '49'], special: 'sugar-rush-racing-glitter' },
];
/** GT3's crown jewels, whichever championship visits them. */
export const GT3_JEWELS: Id[] = ['spa', 'mount-panorama'];
/** The painting a car wears on a big day instead of its own, if its team has one for this model. */
export function specialFor(orgId: Id, modelId: Id, car: number): Id | undefined {
  const team = GT3_NEWCOMERS.find(t => t.id === orgId && t.modelId === modelId);
  return team?.special && team.special + '-' + ((car - 1) % 2 + 1);
}
