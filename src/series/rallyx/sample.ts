// A RallyX event as the world would hand it over, made from RallyX's own teams and drivers.
// For checks and tests until the world makes its own; nothing in the game uses it.
import type { RaceEntry, RaceSetup, WorldData } from '../../universe/types.ts';
import { rx } from './upstream.ts';

// The world calls RallyX's third region asia-pacific.
export const rallyxRegion = (id: string) => (id === 'asia-pacific' ? 'africa-asia-pacific' : id);
export const worldRegion = (id: string) => (id === 'africa-asia-pacific' ? 'asia-pacific' : id) as 'europe' | 'americas' | 'asia-pacific';

export const sampleData = (): WorldData => ({
  eras: [], disciplines: [], makes: [], models: [], classes: [], points: [], series: [],
  tracks: rx.TRACKS.map(t => ({ id: 'rallyx-' + t.id, name: rx.trackName(t), region: 'europe' as const, kind: 'rallycross' as const, source: { catalogue: 'rallyx' as const, key: t.id }, lapKm: 1.1 })),
});

export function sampleSetup(regionId = 'europe', o: { seed?: number; round?: number; track?: string; player?: string; weather?: RaceSetup['weather']; standing?: string[] } = {}): RaceSetup {
  const region = rx.REGIONS.find(r => r.id === rallyxRegion(regionId))!;
  const entries: RaceEntry[] = rx.DRIVERS.filter(d => region.teams.includes(d.team)).map(d => {
    const team = rx.TEAMS.find(t => t.id === d.team)!;
    const r = d.ratings;
    return {
      entryId: `rx-${d.team}-${d.seat}`, orgId: 'org-' + d.team, classId: 'rallycross', number: String(d.number), makeId: 'make', modelId: team.car,
      driverIds: ['p-' + d.id], ratings: [{ pace: r.pace, starts: r.starts, racecraft: r.racecraft, consistency: r.consistency, aggression: r.aggression }],
      pace: 1, reliability: 1, team: { name: team.name, short: team.short, colours: team.colours, externalId: team.id },
      drivers: [{ name: d.name, code: d.code }], car: d.seat, ...(d.team === o.player ? { player: true } : {}),
    } as RaceEntry;
  });
  const round = o.round ?? 1;
  const eventId = `2013-rallyx-${regionId}-r${round}`;
  return {
    id: eventId + '/race', eventId, session: 'race', seriesId: 'rallyx-' + regionId, cycleId: 'rallyx-1', trackId: 'rallyx-' + (o.track ?? region.tracks[round - 1]), year: 2013,
    seed: o.seed ?? 1001, weather: o.weather ?? 'dry', entries, rules: { standing: o.standing ?? [] },
  };
}
