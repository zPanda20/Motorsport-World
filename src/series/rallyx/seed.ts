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

// RallyX writes a country out; the world uses three letters, as on a timing screen.
const CODES: Record<string, string> = Object.fromEntries(`Algeria ALG|Angola ANG|Argentina ARG|Australia AUS|Austria AUT|Bangladesh BAN|Barbados BAR|Belgium BEL|Bhutan BHU|Bolivia BOL|Botswana BOT|Brazil BRA|Bulgaria BUL|Canada CAN|Cape Verde CPV|Chile CHI|China CHN|Colombia COL|Costa Rica CRC|Croatia CRO|Cyprus CYP|Czechia CZE|DR Congo COD|Denmark DEN|Dominican Republic DOM|Ecuador ECU|Egypt EGY|Estonia EST|Ethiopia ETH|Fiji FIJ|Finland FIN|France FRA|Georgia GEO|Germany GER|Ghana GHA|Greece GRE|Greenland GRL|Guatemala GUA|Haiti HAI|Hungary HUN|Iceland ISL|India IND|Indonesia INA|Ireland IRL|Italy ITA|Jamaica JAM|Japan JPN|Jordan JOR|Kazakhstan KAZ|Kenya KEN|Latvia LAT|Lebanon LBN|Liechtenstein LIE|Lithuania LTU|Luxembourg LUX|Macau MAC|Malaysia MAS|Malta MLT|Mauritius MRI|Mexico MEX|Monaco MON|Mongolia MGL|Morocco MAR|Mozambique MOZ|Namibia NAM|Nepal NEP|Netherlands NED|New Zealand NZL|Nigeria NGR|Norway NOR|Pakistan PAK|Panama PAN|Paraguay PAR|Peru PER|Philippines PHI|Poland POL|Portugal POR|Romania ROU|Samoa SAM|San Marino SMR|Saudi Arabia KSA|Senegal SEN|Serbia SRB|Singapore SGP|Slovakia SVK|Slovenia SLO|South Africa RSA|South Korea KOR|Spain ESP|Sri Lanka SRI|Suriname SUR|Sweden SWE|Switzerland SUI|Thailand THA|Trinidad and Tobago TTO|Tunisia TUN|Turkey TUR|Ukraine UKR|United Arab Emirates UAE|United Kingdom GBR|United States USA|Uruguay URU|Uzbekistan UZB|Venezuela VEN|Vietnam VIE|Zambia ZAM|Zimbabwe ZIM`.split('|').map(row => [row.slice(0, -4), row.slice(-3)]));
export const countryCode = (name: string) => CODES[name] ?? name.slice(0, 3).toUpperCase();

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
      rallyx: d.id, name: d.name, code: d.code, country: countryCode(d.nationality), age: d.age ?? 27, number: String(d.number), region: regionOf(d.team),
      team: d.team, seat: d.seat, ratings: five(d.ratings), surfaces: offsets(d.ratings),
    })),
    ...rx.FREE_AGENTS.map((d): SeedDriver => ({
      rallyx: d.id, name: d.name, code: d.code, country: countryCode(d.nationality), age: d.age ?? 27, number: String(d.number), region: worldRegion(d.region),
      ratings: five(d.ratings), surfaces: offsets(d.ratings),
    })),
  ];
  return { teams, drivers };
}

/** The tracks of a region, as RallyX's config/regions.json has them, with the ids the world's data uses. */
export function rallyxTracks(): { key: string; name: string; region: RegionId }[] {
  return rx.REGIONS.flatMap(r => r.tracks.map(key => ({ key, name: rx.trackName(rx.TRACKS.find(t => t.id === key)!), region: worldRegion(r.id) })));
}
