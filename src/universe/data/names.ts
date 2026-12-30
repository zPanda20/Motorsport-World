import type { RegionId } from '../types.ts';

// Made-up people and teams. Every name is drawn from these lists with the save's seed.
type Pool = { region: RegionId; m: string[]; f: string[]; last: string[] };
const p = (region: RegionId, m: string, f: string, last: string): Pool => ({ region, m: m.split(' '), f: f.split(' '), last: last.split(' ') });
export const people: Record<string, Pool> = {
  GBR: p('europe', 'Oliver Harry Callum Jamie Rhys Ewan Toby Miles Alfie Declan', 'Isla Freya Imogen Poppy Niamh Holly Erin Tess', 'Ashdown Whitlock Carrow Pemberton Stroud Hale Mercer Kettering Lorne Fenwick Brayford Thorne Radcliffe Marlowe'),
  GER: p('europe', 'Lukas Jonas Felix Maximilian Niklas Moritz Tobias Erik', 'Lena Hannah Mia Greta Johanna Frieda', 'Brandt Vogel Reinhardt Kessler Ackermann Lindner Hartwig Seidel Brenner Falk Steinbach Albrecht'),
  FRA: p('europe', 'Théo Hugo Antoine Baptiste Mathis Julien Rémi Loïc', 'Camille Manon Élise Clara Margaux Anaïs', 'Marchand Delorme Vasseur Roussel Lemaire Garnier Fontaine Bellamy Perrin Charpentier Morel'),
  ITA: p('europe', 'Matteo Lorenzo Alessio Davide Riccardo Nicolò Pietro Enzo', 'Giulia Chiara Sofia Martina Elena', 'Ferraro Bianchi Castellani Marino Rinaldi Moretti Santoro Vitale Bassi Lombardi Corsini'),
  ESP: p('europe', 'Álvaro Iker Marcos Pablo Adrián Sergio Dani', 'Lucía Carmen Marta Nerea Paula', 'Navarro Ortega Vidal Serrano Cabrera Molina Aguilar Peña Rojas Bravo'),
  NED: p('europe', 'Daan Sem Bram Thijs Jesse Ruben', 'Sanne Fenna Lotte Noor', 'Vermeer Jansen Dekker Brouwer Hendriks Smit Kuipers Bakker'),
  BEL: p('europe', 'Maxime Lars Arno Victor Jules', 'Elise Louise Amber', 'Peeters Claes Dumont Lambrecht Wouters Declercq'),
  SWE: p('europe', 'Axel Elias Oskar Viktor Linus', 'Ebba Alva Saga Linnea', 'Lindqvist Bergström Sandberg Ekström Holm Nyberg'),
  FIN: p('europe', 'Aleksi Eetu Joonas Mikael Otto', 'Aino Emilia Venla', 'Virtanen Lahtinen Korhonen Salonen Heikkilä'),
  AUT: p('europe', 'Lukas Matthias Florian Jakob', 'Anna Lea', 'Reithofer Gruber Steiner Wimmer Eder'),
  POL: p('europe', 'Kacper Jakub Filip Szymon', 'Zofia Maja', 'Kowalczyk Zielinski Wrona Sobczak Nowicki'),
  USA: p('americas', 'Tyler Cody Hunter Chase Mason Brody Wyatt Jake Colton Garrett Ryan Austin', 'Hailey Morgan Sierra Kayla Brooke Taylor', 'Calloway Bridger Hartley Sutton Kincaid Whitaker Dalton Prescott Maddox Rourke Tanner Boone Lawson Reyes Holloway Decker'),
  CAN: p('americas', 'Liam Nolan Étienne Owen Carter', 'Chloé Maeve Avery', 'Tremblay Fraser Gagnon MacAllister Bouchard Sinclair'),
  BRA: p('americas', 'Thiago Rafael Caio Gustavo Bruno Felipe', 'Beatriz Larissa Júlia', 'Carvalho Barros Teixeira Monteiro Nogueira Pacheco Azevedo'),
  MEX: p('americas', 'Diego Emiliano Santiago Mateo Andrés', 'Ximena Regina Valeria', 'Guerrero Salazar Cordero Villaseñor Zamora Montoya'),
  ARG: p('americas', 'Franco Agustín Tomás Joaquín', 'Martina Catalina', 'Ledesma Quiroga Ferreyra Acosta Bustos'),
  COL: p('americas', 'Juan Sebastián Camilo Nicolás', 'Daniela Mariana', 'Restrepo Cárdenas Ospina Giraldo'),
  JPN: p('asia-pacific', 'Haruto Ren Sota Kaito Yuma Riku Takumi Daiki', 'Yui Hina Sakura Aoi Mio', 'Kurosawa Matsuda Hoshino Ishikawa Nakagawa Fujimoto Tanabe Okada Sakamoto Hirano'),
  KOR: p('asia-pacific', 'Min-jun Seo-jun Ji-ho Do-yun', 'Seo-yeon Ha-eun Ji-woo', 'Kang Yoon Jang Lim Shin Kwon'),
  CHN: p('asia-pacific', 'Wei Hao Jun Lei Chen', 'Lin Xue Mei', 'Zhao Liang Tang Xu Gao Luo'),
  AUS: p('asia-pacific', 'Lachlan Cooper Jarrah Flynn Angus Riley', 'Matilda Zara Indi', 'Brennan Doyle Hargreaves Kearney Whitford Mallory Caldwell'),
  NZL: p('asia-pacific', 'Tane Hamish Finn Ari', 'Aroha Kiri', 'Ngata Mackenzie Rawiri Thornton'),
  RSA: p('asia-pacific', 'Sipho Ruan Themba Kyle', 'Thandi Zinhle', 'Naidoo Botha Dlamini Venter Mokoena'),
  IND: p('asia-pacific', 'Arjun Rohan Kabir Vihaan', 'Anaya Diya', 'Menon Rao Kapoor Bhatt Sethi'),
  UAE: p('asia-pacific', 'Khalid Saif Omar Rashid', 'Layla Noor', 'Al Mansoori Al Nuaimi Al Farsi Al Hashimi'),
  THA: p('asia-pacific', 'Anan Kiet Somchai', 'Mali Dao', 'Srisai Chaiyasit Wongsa'),
};
export const countriesIn = (region: RegionId) => Object.keys(people).filter(c => people[c].region === region);
// How often a country turns up among new drivers of its region.
export const weight: Record<string, number> = { GBR: 5, GER: 4, FRA: 4, ITA: 4, ESP: 3, USA: 9, BRA: 3, JPN: 5, AUS: 3 };

export const teamWords: Record<RegionId, { place: string[]; tail: string[]; home: string[] }> = {
  europe: {
    place: 'Eifel Ardennes Solent Brenta Ticino Lorraine Camargue Tyrol Skåne Pennine Vistula Meseta Carinthia Tramontana Kestrel Aquila Falke Mistral Sirocco Halden Varga Orlo Rossfeld Wessex Brabant Lugano Noordzee Marche'.split(' '),
    tail: 'Racing Motorsport Competition Corse Autosport Rennsport Engineering Sport'.split(' '), home: ['GBR', 'GER', 'FRA', 'ITA', 'ESP', 'NED', 'BEL', 'SWE', 'AUT'],
  },
  americas: {
    place: 'Ridgeline Cascade Bayou Sonora Blackhawk Ozark Mojave Tidewater Red Mesa Lakeshore Pampas Sierra Piedmont Great Plains Sawtooth Keystone Catawba Yukon Cimarron Bluegrass Paraná Savannah Lone Pine Northgate'.split(/ (?=[A-Z])/),
    tail: 'Racing Motorsports Autosport Speed Competition Performance'.split(' '), home: ['USA', 'USA', 'USA', 'CAN', 'BRA', 'MEX', 'ARG'],
  },
  'asia-pacific': {
    place: 'Hakone Kansai Seto Otway Tasman Karoo Highveld Andaman Pearl River Han River Coromandel Kimberley Okhotsk Sunda Deccan Gulf Southern Cross Hokuto Mirai Zenith Jade Lotus Bay Kowhai'.split(/ (?=[A-Z])/),
    tail: 'Racing Motorsport Team Works Autosport Speed'.split(' '), home: ['JPN', 'JPN', 'AUS', 'CHN', 'KOR', 'RSA', 'NZL', 'IND', 'THA'],
  },
};
