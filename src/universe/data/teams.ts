import type { RegionId } from '../types.ts';

// The teams the world starts with in 2000. Names are Luke's teams from the Livery Garage and the games.
// An entry line is "series class make cars", with "f" at the end for a factory entry.
// Grids that these don't fill are topped up with made-up independent teams when the world is made.
export type TeamSeed = { id: string; name: string; short: string; region: RegionId; country: string; colours: [string, string]; rep: number; makeId?: string; entries: string[] };
type Row = [id: string, name: string, short: string, region: 'eu' | 'am' | 'ap', country: string, c1: string, c2: string, rep: number, entries: string[], factoryOf?: string];
const R = { eu: 'europe', am: 'americas', ap: 'asia-pacific' } as const;

const rows: Row[] = [
  // Factory teams
  ['audi-sport', 'Audi Sport', 'AUD', 'eu', 'GER', '#b9bcc0', '#d8232a', 90, ['endurance-world lmp900 audi 2 f'], 'audi'],
  ['cadillac-racing', 'Cadillac Racing', 'CAD', 'am', 'USA', '#c9a24b', '#111111', 78, ['endurance-world lmp900 cadillac 2 f', 'stock stock-gen4 cadillac 2'], 'cadillac'],
  ['porsche-motorsport', 'Porsche Motorsport', 'POR', 'eu', 'GER', '#f4f4f1', '#d8232a', 88, ['endurance-world lmp900 porsche 2 f', 'endurance-world gt1 porsche 2 f'], 'porsche'],
  ['bmw-works-racing', 'BMW Works Racing', 'BMW', 'eu', 'GER', '#f4f4f1', '#2f6fb0', 86, ['endurance-world lmp900 bmw 2 f', 'stock stock-gen4 bmw 2'], 'bmw'],
  ['nismo', 'Nismo', 'NIS', 'ap', 'JPN', '#1f4fa3', '#d8232a', 82, ['endurance-world lmp900 nissan 2 f', 'endurance-world gt1 nissan 2 f', 'stock stock-gen4 nissan 2'], 'nissan'],
  ['toyota-gazoo-racing', 'Toyota Gazoo Racing', 'TGR', 'ap', 'JPN', '#111111', '#d8232a', 87, ['endurance-world lmp900 toyota 2 f', 'stock stock-gen4 toyota 2'], 'toyota'],
  ['dodge-motorsports', 'Dodge Motorsports', 'DOD', 'am', 'USA', '#111111', '#c8102e', 76, ['endurance-world gt1 dodge 2 f', 'stock stock-gen4 dodge 2'], 'dodge'],
  ['maserati-corse', 'Maserati Corse', 'MAS', 'eu', 'ITA', '#1c3f8f', '#f4f4f1', 75, ['endurance-world gt1 maserati 2 f'], 'maserati'],
  ['scuderia-ferrari-works-racing', 'Scuderia Ferrari Works Racing', 'SFW', 'eu', 'ITA', '#d40000', '#f2d21f', 92, ['endurance-world gt1 ferrari 2 f'], 'ferrari'],
  ['ford-performance-racing', 'Ford Performance Racing', 'FPR', 'am', 'USA', '#1b4f9c', '#f4f4f1', 84, ['endurance-world gt1 ford 2 f', 'stock stock-gen4 ford 2'], 'ford'],
  ['lamborghini-squadra-corse', 'Lamborghini Squadra Corse', 'LSC', 'eu', 'ITA', '#111111', '#d9c21c', 74, ['endurance-world gt1 lamborghini 2 f'], 'lamborghini'],
  // Luke's race teams
  ['phantom-talon', 'Phantom Talon', 'PHT', 'eu', 'GBR', '#5b2a86', '#111111', 80, ['gp1 gp1-00 mercedes 2', 'r500 r500-00 honda 2', 'endurance-world lmp900 bentley 1', 'endurance-world gt1 koenigsegg 1']],
  ['kingswood-motorsport', 'Kingswood Motorsport', 'KWM', 'eu', 'GBR', '#0f5132', '#efe6c8', 70, ['gp1 gp1-00 ford 2', 'endurance-world gt1 lister 1']],
  ['insurgent-motorsport', 'Insurgent Motorsport', 'INS', 'am', 'USA', '#111111', '#d8232a', 74, ['gp1 gp1-00 toyota 2', 'r500 r500-00 toyota 2']],
  ['imperial-racing', 'Imperial Racing', 'IMP', 'ap', 'JPN', '#7a1f2b', '#c9a24b', 72, ['gp1 gp1-00 honda 2']],
  ['monarch-works', 'Monarch Works', 'MON', 'eu', 'GBR', '#111111', '#d8232a', 77, ['gp1 gp1-00 bmw 2']],
  ['marc-vds', 'Marc VDS', 'VDS', 'eu', 'BEL', '#1f2328', '#f2d21f', 73, ['gp1 gp1-00 renault 2', 'r500 r500-00 chevrolet 2', 'endurance-europe gt1 ford 2']],
  ['sugar-rush-racing', 'Sugar Rush Racing', 'SRR', 'ap', 'KOR', '#e6399b', '#f4f4f1', 71, ['gp1 gp1-00 peugeot 2', 'r500 r500-00 honda 2', 'endurance-world lmp900 panoz 1']],
  ['al-saqr-racing', 'Al Saqr Racing', 'ASR', 'ap', 'UAE', '#f4f4f1', '#0f7b6c', 69, ['gp1 gp1-00 ferrari 2', 'endurance-asia-pacific lmp900 panoz 1']],
  ['minardi-motorsport', 'Minardi Motorsport', 'MIN', 'eu', 'ITA', '#14213d', '#f2d21f', 58, ['gp1 gp1-00 ford 2', 'endurance-europe gt1 lamborghini 2']],
  ['manor', 'Manor', 'MNR', 'eu', 'GBR', '#c8102e', '#f4f4f1', 55, ['gp1 gp1-00 renault 2']],
  ['dragon-racing', 'Dragon Racing', 'DRG', 'am', 'USA', '#a3112e', '#f4f4f1', 68, ['gp1 gp1-00 honda 2', 'r500 r500-00 honda 2']],
  ['hornet-sports', 'Hornet Sports', 'HOR', 'am', 'USA', '#f2c500', '#111111', 79, ['r500 r500-00 chevrolet 2', 'stock stock-gen4 chevrolet 2', 'endurance-world lmp900 cadillac 1', 'endurance-world gt1 saleen 1']],
  ['chaparral', 'Chaparral', 'CHP', 'am', 'USA', '#f4f4f1', '#111111', 77, ['r500 r500-00 chevrolet 2', 'stock stock-gen4 chevrolet 2']],
  ['silver-bullet-racing', 'Silver Bullet Racing', 'SBR', 'am', 'USA', '#b9bcc0', '#c8102e', 72, ['r500 r500-00 toyota 2', 'stock stock-gen4 dodge 2', 'endurance-world lmp900 chrysler 1']],
  ['ironmile-racing', 'Ironmile Racing', 'IRM', 'am', 'USA', '#b9bcc0', '#111111', 66, ['r500 r500-00 chevrolet 2', 'stock stock-gen4 chevrolet 2', 'endurance-americas lmp900 cadillac 1']],
  ['copperline-racing', 'Copperline Racing', 'CPL', 'am', 'USA', '#b5623a', '#14213d', 64, ['r500 r500-00 honda 2', 'stock stock-gen4 honda 2']],
  ['mobil-1-racing', 'Mobil 1 Racing', 'MB1', 'am', 'USA', '#14213d', '#d8232a', 70, ['r500 r500-00 toyota 2', 'stock stock-gen4 ford 2']],
  ['flying-lizard', 'Flying Lizard Motorsports', 'FLZ', 'am', 'USA', '#c8102e', '#b9bcc0', 65, ['r500 r500-00 honda 2', 'endurance-americas gt1 porsche 2']],
  ['extreme-speed-motorsports', 'Extreme Speed Motorsports', 'ESM', 'am', 'USA', '#111111', '#7fd13b', 67, ['r500 r500-00 honda 2', 'endurance-world gt1 ferrari 1', 'endurance-americas lmp900 acura 1']],
  ['joest-racing', 'Joest Racing', 'JOE', 'eu', 'GER', '#b9bcc0', '#d8232a', 80, ['endurance-world lmp900 audi 1']],
  ['strakka-racing', 'Strakka Racing', 'STR', 'eu', 'GBR', '#111111', '#f4f4f1', 68, ['endurance-world lmp900 acura 1']],
  ['danseker-racing', 'Danseker Racing', 'DAN', 'eu', 'NED', '#4cc3ea', '#f2d21f', 62, ['endurance-world lmp900 audi 1']],
  ['ice-watch', 'Ice Watch', 'ICE', 'eu', 'BEL', '#f4f4f1', '#111111', 60, ['endurance-world lmp900 bmw 1']],
  ['iron-lynx', 'Iron Lynx', 'ILX', 'eu', 'ITA', '#111111', '#f2d21f', 66, ['endurance-world gt1 lamborghini 1', 'endurance-europe gt1 ferrari 2']],
  ['manthey-racing', 'Manthey Racing', 'MAN', 'eu', 'GER', '#f2d21f', '#3aa935', 72, ['endurance-world gt1 porsche 1']],
  ['street-breed', 'Street Breed', 'SBD', 'am', 'USA', '#5b2a86', '#3aa935', 58, ['endurance-americas lmp900 audi 1']],
  ['starbucks', 'Starbucks', 'SBX', 'am', 'USA', '#c9ccce', '#0f7b4f', 57, ['endurance-americas lmp900 bentley 1']],
  ['palanca-negra-racing', 'Palanca Negra Racing', 'PNR', 'ap', 'ANG', '#2a2a30', '#d8232a', 56, ['endurance-asia-pacific lmp900 cadillac 1']],
  ['midnight-pack', 'Midnight Pack', 'MDP', 'ap', 'JPN', '#5b2a86', '#3aa935', 60, ['endurance-asia-pacific gt1 nissan 2']],
  ['red-lantern-racing', 'Red Lantern Racing', 'RLR', 'ap', 'CHN', '#0f7b6c', '#d8232a', 55, ['endurance-asia-pacific gt1 maserati 2']],
  ['ctic-racing', 'CTIC Racing', 'CTC', 'ap', 'CHN', '#f4f4f1', '#b7d433', 54, ['endurance-asia-pacific gt1 saleen 2']],
  ['trident-racing', 'Trident Racing', 'TRI', 'eu', 'GBR', '#1b4f9c', '#c9a24b', 59, ['endurance-europe gt1 maserati 2']],
  ['artemis-racing', 'Artemis Racing', 'ART', 'eu', 'SWE', '#14213d', '#b9bcc0', 58, ['endurance-europe gt1 koenigsegg 2']],
  ['hesketh', 'Hesketh', 'HES', 'eu', 'GBR', '#efe6c8', '#c8102e', 56, ['endurance-europe gt1 lister 2']],
  ['oakspeed', 'Oakspeed', 'OAK', 'eu', 'FRA', '#e09b2d', '#5a3a22', 57, ['endurance-europe lmp900 chrysler 1', 'stock stock-gen4 lexus 2']],
  // Stock car teams. No factory teams there: these are independents, the works-looking ones with the most support.
  ['mugen-power', 'Mugen Power', 'MUG', 'ap', 'JPN', '#111111', '#c9a24b', 74, ['stock stock-gen4 honda 2']],
  ['hyundai-n-motorsport', 'Hyundai N Motorsport', 'HYN', 'ap', 'KOR', '#7fc4ea', '#14213d', 68, ['stock stock-gen4 hyundai 2']],
  ['lexus-racing', 'Lexus Racing', 'LEX', 'ap', 'JPN', '#f07a1a', '#111111', 70, ['stock stock-gen4 lexus 2']],
  ['23xi-racing', '23XI Racing', '23X', 'am', 'USA', '#d8232a', '#111111', 72, ['stock stock-gen4 toyota 2']],
  ['mustang-cobra-jet', 'Mustang Cobra Jet', 'MCJ', 'am', 'USA', '#6c8aa6', '#d8232a', 58, ['stock stock-gen4 ford 2']],
  ['shadow-racing', 'Shadow Racing', 'SHD', 'am', 'USA', '#111111', '#f4f4f1', 57, ['stock stock-gen4 hyundai 2']],
  ['raven-shadows', 'Raven Shadows', 'RVN', 'am', 'USA', '#7a0f1c', '#111111', 56, ['stock stock-gen4 nissan 2']],
  ['jagermeister-racing', 'Jägermeister Racing', 'JAG', 'eu', 'GER', '#f07a1a', '#111111', 62, ['stock stock-gen4 bmw 2']],
  ['escuderia-grifo', 'Escudería Grifo', 'GRF', 'am', 'MEX', '#14213d', '#efe6c8', 55, ['stock stock-gen4 cadillac 2']],
];

export const teams: TeamSeed[] = rows.map(([id, name, short, region, country, c1, c2, rep, entries, makeId]) =>
  ({ id, name, short, region: R[region], country, colours: [c1, c2], rep, entries, ...(makeId ? { makeId } : {}) }));

// Where a make sends a factory team when it joins a class it wasn't in (LMP1 and GTE newcomers).
export const factoryNames: Record<string, [id: string, name: string, short: string, region: RegionId, country: string, c1: string, c2: string]> = {
  peugeot: ['peugeot-sport', 'Peugeot Sport', 'PEU', 'europe', 'FRA', '#f4f4f1', '#1b4f9c'],
  'aston-martin': ['aston-martin-amr', 'Aston Martin AMR', 'AMR', 'europe', 'GBR', '#b7d433', '#0f5132'],
  chevrolet: ['hornet-sports', 'Hornet Sports', 'HOR', 'americas', 'USA', '#f2c500', '#111111'],
  acura: ['strakka-racing', 'Strakka Racing', 'STR', 'europe', 'GBR', '#111111', '#f4f4f1'],
  audi: ['audi-sport', 'Audi Sport', 'AUD', 'europe', 'GER', '#b9bcc0', '#d8232a'],
  porsche: ['porsche-motorsport', 'Porsche Motorsport', 'POR', 'europe', 'GER', '#f4f4f1', '#d8232a'],
  toyota: ['toyota-gazoo-racing', 'Toyota Gazoo Racing', 'TGR', 'asia-pacific', 'JPN', '#111111', '#d8232a'],
  nissan: ['nismo', 'Nismo', 'NIS', 'asia-pacific', 'JPN', '#1f4fa3', '#d8232a'],
  cadillac: ['cadillac-racing', 'Cadillac Racing', 'CAD', 'americas', 'USA', '#c9a24b', '#111111'],
  ferrari: ['scuderia-ferrari-works-racing', 'Scuderia Ferrari Works Racing', 'SFW', 'europe', 'ITA', '#d40000', '#f2d21f'],
  ford: ['ford-performance-racing', 'Ford Performance Racing', 'FPR', 'americas', 'USA', '#1b4f9c', '#f4f4f1'],
  bmw: ['bmw-works-racing', 'BMW Works Racing', 'BMW', 'europe', 'GER', '#f4f4f1', '#2f6fb0'],
};
