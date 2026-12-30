// VoltX's own field as its first season has it: 12 teams of two cars and 34 drivers, 10 of them without a seat.
// A copy of VoltX's data/makes.json and data/drivers.json, so that the world needs no fetched content.
// tests/voltx.test.ts holds it against the pinned files. `id` is VoltX's own id: colours, chassis and paint go by it.
import type { RegionId } from '../../universe/types.ts';

export const SERIES = 'voltx';
export const CLASS = 'voltx';
export const DISCIPLINE = 'electric';

export type VoltxTeam = {
  id: string; name: string; short: string; country: string; region: RegionId; makeId: string; make: string;
  chassis: 'arrow' | 'bruiser' | 'delta'; colours: [string, string];
  /** [race number, VoltX driver id] for car 1 and car 2. The number belongs to the seat, as its painted livery does. */
  cars: [string, string][];
};
// Team names: the garage's where it has the team (Renault Racing, Jaguar Racing, Audi Sport, BMW Works Racing,
// NIO Racing, Faraday Future Dragon Racing). The other six are working names.
export const TEAMS: VoltxTeam[] = [
  { id: 'aurelle', name: 'Renault Racing', short: 'REN', country: 'FRA', region: 'europe', makeId: 'renault', make: 'Renault', chassis: 'arrow', colours: ['#f2d21f', '#1f2328'], cars: [['8', 'theo-marchetal'], ['9', 'ilse-vandermolen']] },
  { id: 'ashcombe', name: 'Jaguar Racing', short: 'JAG', country: 'GBR', region: 'europe', makeId: 'jaguar', make: 'Jaguar', chassis: 'bruiser', colours: ['#0f7b6c', '#1f2328'], cars: [['20', 'callum-westray'], ['51', 'anouk-delacombe']] },
  { id: 'eisenwald', name: 'Audi Sport', short: 'AUD', country: 'GER', region: 'europe', makeId: 'audi', make: 'Audi', chassis: 'delta', colours: ['#8d9299', '#d8232a'], cars: [['33', 'lena-stahlbrink'], ['66', 'jonas-reithofer']] },
  { id: 'orsay', name: 'DS Performance', short: 'DS', country: 'FRA', region: 'europe', makeId: 'ds', make: 'DS', chassis: 'arrow', colours: ['#1f2328', '#c9a24b'], cars: [['1', 'bastien-corvaisier'], ['2', 'mateus-avelar']] },
  { id: 'vayu', name: 'Mahindra Racing', short: 'MAH', country: 'IND', region: 'asia-pacific', makeId: 'mahindra', make: 'Mahindra', chassis: 'bruiser', colours: ['#d8232a', '#f4f4f1'], cars: [['3', 'arjun-velankar'], ['10', 'oskar-lindhagen']] },
  { id: 'isarwerk', name: 'BMW Works Racing', short: 'BMW', country: 'GER', region: 'europe', makeId: 'bmw', make: 'BMW', chassis: 'delta', colours: ['#2f6fb0', '#f4f4f1'], cars: [['27', 'sofia-brancaleon'], ['28', 'felix-harrandt']] },
  { id: 'larvotto', name: 'Venturi Grand Prix', short: 'VEN', country: 'MON', region: 'europe', makeId: 'venturi', make: 'Venturi', chassis: 'arrow', colours: ['#f4f4f1', '#d8232a'], cars: [['13', 'luca-semperoni'], ['14', 'ines-caldereta']] },
  { id: 'yunfeng', name: 'NIO Racing', short: 'NIO', country: 'CHN', region: 'asia-pacific', makeId: 'nio', make: 'NIO', chassis: 'bruiser', colours: ['#4cc3ea', '#26304a'], cars: [['88', 'shen-haoyu'], ['68', 'ruben-oosterveld']] },
  { id: 'norrsken', name: 'Norrsken Racing', short: 'NRS', country: 'SWE', region: 'europe', makeId: 'norrsken', make: 'Norrsken', chassis: 'delta', colours: ['#7fb93c', '#26304a'], cars: [['17', 'elias-norrgarden'], ['18', 'aino-kettula']] },
  { id: 'arclight', name: 'Arclight Motorsport', short: 'ARC', country: 'USA', region: 'americas', makeId: 'arclight', make: 'Arclight', chassis: 'arrow', colours: ['#6a2c91', '#e9e14a'], cars: [['19', 'marisol-quintanar'], ['4', 'tyler-brannock']] },
  { id: 'wyvern', name: 'Faraday Future Dragon Racing', short: 'DRA', country: 'USA', region: 'americas', makeId: 'dragon', make: 'Dragon', chassis: 'bruiser', colours: ['#131416', '#f06a2a'], cars: [['6', 'kenji-moriwaka'], ['7', 'dane-hollister']] },
  { id: 'cobre', name: 'Cobre Racing', short: 'COB', country: 'CHI', region: 'americas', makeId: 'cobre', make: 'Cobre', chassis: 'delta', colours: ['#b5623a', '#f0dcc0'], cars: [['23', 'joaquin-errazola'], ['24', 'valentina-ospina']] },
];

/** [VoltX id, name, code, country, age in the first season, gender, [pace, starts, racecraft, consistency, aggression]] */
export type VoltxDriver = [id: string, name: string, code: string, country: string, age: number, gender: 'f' | 'm', ratings: [number, number, number, number, number]];
export const DRIVERS: VoltxDriver[] = [
  ['theo-marchetal', "Théo Marchetal", 'MAR', 'FRA', 29, 'm', [84, 75, 75, 80, 68]],
  ['ilse-vandermolen', "Ilse Vandermolen", 'VDM', 'BEL', 24, 'f', [81, 75, 75, 75, 60]],
  ['callum-westray', "Callum Westray", 'WES', 'GBR', 31, 'm', [85, 75, 75, 75, 76]],
  ['anouk-delacombe', "Anouk Delacombe", 'DEL', 'CAN', 26, 'f', [80, 75, 75, 80, 68]],
  ['lena-stahlbrink', "Lena Stahlbrink", 'STA', 'GER', 28, 'f', [85, 75, 75, 80, 60]],
  ['jonas-reithofer', "Jonas Reithofer", 'REI', 'AUT', 34, 'm', [82, 75, 75, 70, 84]],
  ['bastien-corvaisier', "Bastien Corvaisier", 'COR', 'FRA', 33, 'm', [83, 75, 75, 80, 60]],
  ['mateus-avelar', "Mateus Avelar", 'AVE', 'BRA', 23, 'm', [82, 75, 75, 70, 84]],
  ['arjun-velankar', "Arjun Velankar", 'VEL', 'IND', 27, 'm', [81, 75, 75, 75, 76]],
  ['oskar-lindhagen', "Oskar Lindhagen", 'LIN', 'SWE', 21, 'm', [78, 75, 75, 70, 84]],
  ['sofia-brancaleon', "Sofia Brancaleon", 'BRA', 'ITA', 30, 'f', [84, 75, 75, 80, 60]],
  ['felix-harrandt', "Felix Harrandt", 'HAR', 'GER', 25, 'm', [80, 75, 75, 75, 76]],
  ['luca-semperoni', "Luca Semperoni", 'SEM', 'MON', 22, 'm', [83, 75, 75, 70, 76]],
  ['ines-caldereta', "Inés Caldereta", 'CAL', 'ESP', 29, 'f', [79, 75, 75, 75, 68]],
  ['shen-haoyu', "Shen Haoyu", 'SHE', 'CHN', 26, 'm', [82, 75, 75, 80, 68]],
  ['ruben-oosterveld', "Ruben Oosterveld", 'OOS', 'NED', 32, 'm', [79, 75, 75, 75, 60]],
  ['elias-norrgarden', "Elias Norrgarden", 'NOR', 'SWE', 35, 'm', [81, 75, 75, 80, 60]],
  ['aino-kettula', "Aino Kettula", 'KET', 'FIN', 23, 'f', [83, 75, 75, 70, 84]],
  ['marisol-quintanar', "Marisol Quintanar", 'QUI', 'MEX', 27, 'f', [85, 75, 75, 70, 84]],
  ['tyler-brannock', "Tyler Brannock", 'BRN', 'USA', 24, 'm', [78, 75, 75, 75, 76]],
  ['kenji-moriwaka', "Kenji Moriwaka", 'MOR', 'JPN', 30, 'm', [84, 75, 75, 80, 68]],
  ['dane-hollister', "Dane Hollister", 'HOL', 'USA', 28, 'm', [79, 75, 75, 70, 84]],
  ['joaquin-errazola', "Joaquín Errázola", 'ERR', 'CHI', 25, 'm', [80, 75, 75, 75, 68]],
  ['valentina-ospina', "Valentina Ospina", 'OSP', 'ARG', 22, 'f', [78, 75, 75, 70, 76]],
  ['nadia-hollenkamp', "Nadia Hollenkamp", 'HLK', 'NED', 23, 'f', [80, 75, 75, 75, 76]],
  ['rafael-monteclaro', "Rafael Monteclaro", 'MTC', 'BRA', 31, 'm', [81, 75, 75, 75, 68]],
  ['piet-swanevelder', "Piet Swanevelder", 'SWA', 'RSA', 28, 'm', [79, 75, 75, 80, 60]],
  ['yuna-tanabashi', "Yuna Tanabashi", 'TAN', 'JPN', 21, 'f', [78, 75, 75, 70, 84]],
  ['hugo-lavergnat', "Hugo Lavergnat", 'LAV', 'FRA', 20, 'm', [78, 75, 75, 70, 76]],
  ['imogen-thackwray', "Imogen Thackwray", 'THA', 'GBR', 22, 'f', [79, 75, 75, 75, 68]],
  ['matteo-giallombra', "Matteo Giallombra", 'GIA', 'ITA', 34, 'm', [81, 75, 75, 80, 60]],
  ['kai-oberlechner', "Kai Oberlechner", 'OBE', 'SUI', 26, 'm', [79, 75, 75, 70, 84]],
  ['hwangbo-minseo', "Hwangbo Minseo", 'HWA', 'KOR', 24, 'f', [80, 75, 75, 80, 68]],
  ['tobias-kjellmose', "Tobias Kjellmose", 'KJE', 'DEN', 32, 'm', [80, 75, 75, 80, 60]],
];
