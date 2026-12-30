// RallyX's own field, in the world's shapes: 72 teams of four cars in three regions, their 288
// drivers and 44 more without a team. All from RallyX's data/teams.json at the pinned commit.
// The world draws them in when RallyX opens (module.ts); nothing here changes RallyX.
import type { Ratings, RegionId } from '../../universe/types.ts';
import { rx } from './upstream.ts';

// The world calls RallyX's third region asia-pacific.
export const rallyxRegion = (id: string) => (id === 'asia-pacific' ? 'africa-asia-pacific' : id);
export const worldRegion = (id: string): RegionId => (id === 'africa-asia-pacific' ? 'asia-pacific' : id as RegionId);
export const seriesOfRegion = (region: RegionId) => 'rallyx-' + region;

// Teams that carry another name in the rest of the world (Luke). The world's Org is found by this name.
export const WORLD_NAME: Record<string, string> = {
  'sauber-racing': 'Alfa Corse',
  ralliart: 'Mitsubishi Motorsports',
};

export type SeedTeam = {
  rallyx: string; name: string; short: string; region: RegionId; colours: [string, string];
  car: { id: string; make: string; name: string };
};
// What RallyX rates and the world doesn't, as offsets from pace. They stay with the person.
export type Surfaces = { gravel: number; tarmac: number; jumps: number };
export type SeedDriver = {
  rallyx: string; name: string; code: string; country: string; age: number; number: string; region: RegionId;
  team?: string; seat?: number;            // missing: a free agent of that region
  ratings: Ratings; surfaces: Surfaces;
};

const five = (r: { pace: number; starts: number; racecraft: number; consistency: number; aggression: number }): Ratings =>
  ({ pace: r.pace, starts: r.starts, racecraft: r.racecraft, consistency: r.consistency, aggression: r.aggression });
const offsets = (r: { pace: number; gravel: number; tarmac: number; jumps: number }): Surfaces =>
  ({ gravel: r.gravel - r.pace, tarmac: r.tarmac - r.pace, jumps: r.jumps - r.pace });

export function rallyxSeed(): { teams: SeedTeam[]; drivers: SeedDriver[] } {
  const regionOf = (team: string) => worldRegion(rx.REGIONS.find(r => r.teams.includes(team))!.id);
  const teams = rx.TEAMS.map((t): SeedTeam => {
    const car = rx.CARS.find(c => c.id === t.car)!;
    return { rallyx: t.id, name: WORLD_NAME[t.id] ?? t.name, short: t.short, region: regionOf(t.id), colours: t.colours, car: { id: car.id, make: car.make, name: car.name } };
  });
  const drivers = [
    ...rx.DRIVERS.map((d): SeedDriver => ({
      rallyx: d.id, name: d.name, code: d.code, country: d.nationality, age: d.age ?? 27, number: String(d.number), region: regionOf(d.team),
      team: d.team, seat: d.seat, ratings: five(d.ratings), surfaces: offsets(d.ratings),
    })),
    ...rx.FREE_AGENTS.map((d): SeedDriver => ({
      rallyx: d.id, name: d.name, code: d.code, country: d.nationality, age: d.age ?? 27, number: String(d.number), region: worldRegion(d.region),
      ratings: five(d.ratings), surfaces: offsets(d.ratings),
    })),
  ];
  return { teams, drivers };
}

/** The tracks of a region, as RallyX's config/regions.json has them, with the ids the world's data uses. */
export function rallyxTracks(): { key: string; name: string; region: RegionId }[] {
  return rx.REGIONS.flatMap(r => r.tracks.map(key => ({ key, name: rx.trackName(rx.TRACKS.find(t => t.id === key)!), region: worldRegion(r.id) })));
}
