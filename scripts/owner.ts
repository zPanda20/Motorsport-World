// The owner lane's done check: automated owners run a team in two series for three seasons.
// The same team, the same seeds, three kinds of owner. Good decisions should clearly beat bad ones.
//   npx tsx scripts/owner.ts [seeds=6] [seasons=3]
import { advanceNow, check, decide, newWorld } from '../src/universe/api.ts';
import { DATA } from '../src/universe/data/index.ts';
import { ownerPlan } from '../src/universe/owner/index.ts';
import type { Style } from '../src/universe/owner/policy.ts';
import type { Decision, World } from '../src/universe/types.ts';

const seeds = Number(process.argv[2] ?? 6), seasons = Number(process.argv[3] ?? 3);
const SERIES = ['gp1', 'r500'];
const styles: Style[] = ['good', 'bad', 'idle'];

/** A midfield independent GP1 team, the same one for every owner of a seed. */
function pickTeam(seed: number) {
  const w = newWorld({ seed, name: 'Nobody', mode: 'spectator' });
  const teams = [...new Set(w.series.gp1.entryIds.map(id => w.entries[id].orgId))].map(id => w.orgs[id]).filter(o => o.kind === 'team')
    .sort((a, b) => b.reputation - a.reputation || a.id.localeCompare(b.id));
  return teams[Math.floor(teams.length / 2)].id;
}

type Row = { year: number; series: Record<string, { pos: number; of: number; points: number }>; money: number };
function run(seed: number, style: Style, teamId: string) {
  let w: World = newWorld({ seed, name: 'Auto', mode: 'owner', buy: teamId });
  for (const k of Object.keys(w.player.stops) as (keyof World['player']['stops'])[]) w.player.stops[k] = false;
  const refused: Record<string, number> = {};
  const act = (x: Decision) => {
    const v = check(w, x);
    if (v.ok) w = decide(w, x);
    else { const key = x.type + ': ' + v.reason; refused[key] = (refused[key] ?? 0) + 1; }
    return v.ok;
  };
  // Every owner enters the second series, so they differ only in how the team is run.
  act({ type: 'owner/enter-series', orgId: teamId, seriesId: 'r500' } as Decision);
  const rows: Row[] = [], first = w.date.year;
  let made = 0;
  while (w.date.year < first + seasons) {
    for (const x of ownerPlan(w, DATA, teamId, style)) if (act(x as Decision)) made++;
    const d = w.date, next = d.week + 4 > 52 ? { year: d.year + 1, week: 1 } : { year: d.year, week: d.week + 4 };
    const year = d.year;
    w = advanceNow(w, { until: 'date', date: next }).world;
    if (w.date.year !== year) {
      const series: Row['series'] = {};
      for (const s of w.history.seasons.filter(x => x.year === year && SERIES.includes(x.seriesId))) {
        const i = s.teams.findIndex(t => t.id === teamId);
        if (i >= 0) series[s.seriesId] = { pos: i + 1, of: s.teams.length, points: s.teams[i].points };
      }
      rows.push({ year, series, money: w.orgs[teamId].money });
    }
  }
  return { rows, made, refused, folded: w.orgs[teamId].folded };
}

const total: Record<string, { pos: number; n: number; money: number; last: number; points: number }> = {};
const t0 = Date.now();
for (let seed = 1; seed <= seeds; seed++) {
  const teamId = pickTeam(seed);
  for (const style of styles) {
    const r = run(seed, style, teamId);
    const cell = (row: Row) => SERIES.map(s => row.series[s] ? s + ' P' + row.series[s].pos + '/' + row.series[s].of + ' ' + row.series[s].points + 'pts' : s + ' -').join(', ');
    const line = r.rows.map(row => row.year + ': ' + cell(row) + ', $' + (row.money / 1000).toFixed(1) + 'm').join(' | ');
    console.log('seed ' + seed + ' ' + teamId + ' ' + style.padEnd(4) + ' | ' + line + ' | ' + r.made + ' decisions' + (r.folded ? ' | FOLDED' : ''));
    if (seed === 1) for (const [k, n] of Object.entries(r.refused).sort((a, b) => b[1] - a[1]).slice(0, 6)) console.log('      refused ' + n + 'x ' + k);
    const t = total[style] ??= { pos: 0, n: 0, money: 0, last: 0, points: 0 };
    for (const row of r.rows) for (const s of SERIES) if (row.series[s]) { t.pos += row.series[s].pos / row.series[s].of; t.points += row.series[s].points; t.n++; }
    const lastRow = r.rows.at(-1)!;
    t.money += lastRow.money;
    t.last += SERIES.reduce((n, s) => n + (lastRow.series[s] ? lastRow.series[s].pos / lastRow.series[s].of : 1), 0) / SERIES.length;
  }
}
console.log('');
for (const style of styles) {
  const t = total[style];
  console.log(style.padEnd(4) + ': average place ' + (100 * t.pos / Math.max(1, t.n)).toFixed(0) + '% down the table (last season ' + (100 * t.last / seeds).toFixed(0) + '%), '
    + (t.points / Math.max(1, t.n)).toFixed(0) + ' points a series season, $' + (t.money / seeds / 1000).toFixed(1) + 'm at the end');
}
console.log(((Date.now() - t0) / 1000).toFixed(0) + ' s');
