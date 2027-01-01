import type { RegionId, TrackRef } from '../types.ts';

type Row = [id: string, name: string, lapKm: number];
const make = (region: RegionId, kind: TrackRef['kind'], catalogue: NonNullable<TrackRef['source']>['catalogue'] | null, rows: Row[]): TrackRef[] =>
  rows.map(([id, name, lapKm]) => ({ id, name, region, kind, lapKm, ...(catalogue ? { source: { catalogue, key: id.replace(/^(voltx|rallyx)-/, '') } } : {}) }));

export const tracks: TrackRef[] = [
  ...make('europe', 'road', 'c1', [['barcelona', 'Barcelona', 4.66], ['dijon', 'Dijon-Prenois', 3.8], ['enna-pergusa', 'Enna-Pergusa', 4.95], ['hockenheim', 'Hockenheim', 4.57],
    ['le-mans', 'Le Mans', 13.63], ['monza', 'Monza', 5.79], ['mugello', 'Mugello', 5.25], ['norisring', 'Norisring', 2.3], ['nurburgring', 'Nürburgring', 5.15],
    ['portimao', 'Portimão', 4.65], ['red-bull-ring', 'Red Bull Ring', 4.32], ['sachsenring', 'Sachsenring', 3.67], ['silverstone', 'Silverstone', 5.89], ['spa', 'Spa', 7], ['valencia', 'Valencia', 4],
    ['imola', 'Imola', 4.91], ['brno', 'Brno', 5.4]]),
  ...make('americas', 'road', 'c1', [['daytona', 'Daytona road course', 5.73], ['indianapolis', 'Indianapolis road course', 3.93], ['interlagos', 'Interlagos', 4.31], ['laguna-seca', 'Laguna Seca', 3.6],
    ['montreal', 'Montreal', 4.36], ['mosport', 'Mosport', 3.96], ['watkins-glen-long', 'Watkins Glen', 5.43], ['cleveland', 'Cleveland', 3.39]]),
  ...make('americas', 'street', 'c1', [['long-beach', 'Long Beach', 3.17]]),
  ...make('asia-pacific', 'road', 'c1', [['chang', 'Chang', 4.55], ['fuji', 'Fuji', 4.56], ['kyalami', 'Kyalami', 4.52], ['mount-panorama', 'Mount Panorama', 6.21], ['suzuka', 'Suzuka', 5.81],
    // Invented: Cabo Verde and Angola, in the region that Africa's tracks are in.
    ['lava-coast', 'Lava Coast', 6.16], ['pedras-negras', 'Black Rocks Valley', 5.87]]),
  ...make('asia-pacific', 'street', 'c1', [['surfers-paradise', 'Surfers Paradise', 4.47], ['shuto-c1', 'Shuto C1 Tower Loop', 9.12], ['chongqing', 'Chongqing: The Slipstream', 4.66]]),
  // Monaco's full circuit isn't built for these cars yet, so GP1's race there is a quick result until it is.
  ...make('europe', 'street', null, [['monaco', 'Monaco', 3.34]]),
  ...make('americas', 'oval', 'stock', [['auto-club-oval', 'Auto Club Speedway', 3.22], ['bristol-oval', 'Bristol', 0.86], ['charlotte-oval', 'Charlotte', 2.41], ['chicagoland-oval', 'Chicagoland', 2.41],
    ['daytona-oval', 'Daytona', 4.02], ['dover-oval', 'Dover', 1.61], ['homestead-oval', 'Homestead-Miami', 2.41], ['indianapolis-oval', 'Indianapolis', 4.02], ['kansas-oval', 'Kansas', 2.41],
    ['las-vegas-oval', 'Las Vegas', 2.41], ['michigan-oval', 'Michigan', 3.22], ['milwaukee-oval', 'Milwaukee Mile', 1.61], ['pocono-oval', 'Pocono', 4.02], ['talladega-oval', 'Talladega', 4.28]]),
  ...make('americas', 'road', 'stock', [['watkins-glen-short', 'Watkins Glen (short)', 3.94]]),
  ...make('asia-pacific', 'street', 'voltx', [['voltx-hong-kong', 'Hong Kong', 1.86], ['voltx-seoul', 'Seoul', 2.6]]),
  ...make('europe', 'street', 'voltx', [['voltx-monaco', 'Monaco (short)', 1.76], ['voltx-bern', 'Bern', 2.75], ['voltx-tempelhof', 'Berlin Tempelhof', 2.38], ['voltx-marrakesh', 'Marrakesh', 2.97]]),
  ...(['europe', 'americas', 'asia-pacific'] as const).flatMap((region, r) => make(region, 'rallycross', 'rallyx',
    // RallyX's own names for its tracks (its tracks/*.json at the pinned commit). Without a length of its own a lap is the round figure 1.1 km.
    // A season draws its rounds from all tracks of its region, so a region may have more tracks than rounds.
    ([[[1, 'Serra Alta'], [2, "Vall d'Or"], [3, 'Hell-Lanke'], [4, 'Spa-Francorchamps'], [6, 'Istanbul Park'], [11, 'Switzerland'], [19, 'Silverstone'], [20, 'Lohéac'], [26, 'Mont Saint-Michel', 1.24]],
      [[7, 'Trois-Rivières'], [8, 'Argentina'], [15, 'Iceland'], [16, 'Mexico'], [17, 'USA'], [18, 'Brazil'], [23, 'Puerto Rico'], [24, 'Colombia'], [27, 'Pikes Peak', 1.56], [28, 'Tail of the Dragon', 1.34]],
      [[5, 'Cape Town'], [9, 'Hong Kong'], [10, 'Abu Dhabi'], [12, 'Angola'], [13, 'Australia'], [14, 'India'], [21, 'Jakarta'], [22, 'Japan'], [25, 'Skeleton Coast', 1.42]]] as [number, string, number?][][])[r]
      .map(([n, name, lapKm = 1.1]): Row => ['rallyx-track-' + String(n).padStart(2, '0'), name, lapKm]))),
];

export const tracksOf = (kind: TrackRef['kind'] | TrackRef['kind'][], region?: RegionId, catalogue?: string) => tracks
  .filter(t => [kind].flat().includes(t.kind) && (!region || t.region === region) && (!catalogue || t.source?.catalogue === catalogue)).map(t => t.id);
