// Measures tiers and rival teams over several careers: grid sizes, champions and movements.
import type { Id, Movement, World, WorldData } from '../types.ts';
import { TUNING } from './state.ts';
import { cycleOf, entriesIn } from './util.ts';

export type ClassLine = {
  seriesId: Id; classId: Id; limit: number; floor: number; least: number; most: number;
  champions: number;          // different champion teams per career, on average
  longestRun: number;         // most titles in a row by one team, in any career
  teams: number;              // different teams that raced in the class per career, on average
};
export type TierReport = {
  seeds: number[]; seasons: number; lines: ClassLine[];
  moves: Record<Movement['kind'], number>;      // per career, on average
  factoriesRelegated: number; failures: string[];
};

/** `play(seed, onSeason)` runs one career and calls back at the start of every season and once after the last. */
export function measure(data: WorldData, seeds: number[], seasons: number,
  play: (seed: number, seasons: number, grid: (world: World) => void) => World): TierReport {
  const key = (s: Id, c: Id) => `${s}|${c}`;
  const acc = new Map<string, { limit: number; least: number; most: number; champs: number; run: number; teams: number }>();
  const moves: Record<string, number> = { promoted: 0, relegated: 0, refused: 0, entered: 0, left: 0, folded: 0 };
  const failures: string[] = [];
  let factoriesRelegated = 0;
  for (const seed of seeds) {
    const seen = new Map<string, Set<Id>>();
    const world = play(seed, seasons, w => {
      for (const def of data.series) for (const spec of cycleOf(w, data, def.id)?.classes ?? []) {
        const cars = entriesIn(w, def.id, spec.classId);
        const a = acc.get(key(def.id, spec.classId)) ?? acc.set(key(def.id, spec.classId), { limit: spec.cars, least: 1e9, most: 0, champs: 0, run: 0, teams: 0 }).get(key(def.id, spec.classId))!;
        a.least = Math.min(a.least, cars.length); a.most = Math.max(a.most, cars.length);
        const s = seen.get(key(def.id, spec.classId)) ?? seen.set(key(def.id, spec.classId), new Set()).get(key(def.id, spec.classId))!;
        for (const e of cars) s.add(e.orgId);
        if (cars.length > spec.cars) failures.push(`seed ${seed}, ${w.date.year}: ${def.id} ${spec.classId} has ${cars.length} cars, limit ${spec.cars}`);
        if (cars.length < Math.ceil(spec.cars * TUNING.floor)) failures.push(`seed ${seed}, ${w.date.year}: ${def.id} ${spec.classId} has only ${cars.length} of ${spec.cars} cars`);
      }
    });
    for (const [k, a] of acc) {
      const [seriesId, classId] = k.split('|');
      const titles = world.history.seasons.filter(s => s.seriesId === seriesId && s.classId === classId).sort((x, y) => x.year - y.year).map(s => s.champion.orgId);
      a.champs += new Set(titles).size; a.teams += seen.get(k)?.size ?? 0;
      let run = 0, last: Id | undefined;
      for (const t of titles) { run = t === last ? run + 1 : 1; last = t; a.run = Math.max(a.run, run); }
      if (titles.length >= 8 && new Set(titles).size < 2) failures.push(`seed ${seed}: ${seriesId} ${classId} had one champion team for all ${titles.length} seasons`);
    }
    const log = ((world.modules.tiers as { log?: (Movement & { year: number })[] })?.log ?? []);
    for (const m of log) { moves[m.kind]!++; if (m.kind === 'relegated' && world.orgs[m.orgId]?.kind === 'factory') factoriesRelegated++; }
  }
  const n = seeds.length;
  return {
    seeds, seasons, failures, factoriesRelegated: factoriesRelegated / n,
    moves: Object.fromEntries(Object.entries(moves).map(([k, v]) => [k, v / n])) as TierReport['moves'],
    lines: [...acc].map(([k, a]) => ({ seriesId: k.split('|')[0]!, classId: k.split('|')[1]!, limit: a.limit, floor: Math.ceil(a.limit * TUNING.floor), least: a.least, most: a.most, champions: a.champs / n, longestRun: a.run, teams: a.teams / n })),
  };
}

export function asText(r: TierReport): string {
  const f = (x: number) => x.toFixed(1);
  const rows = r.lines.map(l => `| ${l.seriesId} | ${l.classId} | ${l.least} to ${l.most} | ${l.limit} | ${f(l.champions)} | ${l.longestRun} | ${f(l.teams)} |`);
  return [
    `Tiers and rival teams: ${r.seasons} seasons, seeds ${r.seeds.join(', ')}`, '',
    '| Series | Class | Cars on the grid | Limit | Champion teams per career | Longest title run | Teams that raced per career |',
    '|---|---|---|---|---|---|---|', ...rows, '',
    `Per career: ${f(r.moves.promoted)} promoted, ${f(r.moves.relegated)} relegated (${f(r.factoriesRelegated)} of them factory teams), ${f(r.moves.refused)} offers refused, ${f(r.moves.entered)} entered, ${f(r.moves.left)} left, ${f(r.moves.folded)} folded.`,
    '', r.failures.length ? `FAILED:\n${r.failures.map(x => `- ${x}`).join('\n')}` : 'No grid overfilled or emptied, and no class had a single champion throughout.',
  ].join('\n');
}
