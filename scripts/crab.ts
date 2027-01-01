// How far a car's nose points away from where it travels. `npm run crab`.
// A car that rolls follows its rear axle: the axle's own path runs along the body. The angle between the two is the
// rear tyres' slip. A few degrees is a race car on the limit; ten is a drift.
//   npm run crab                      every class, a short race each
//   npm run crab -- gp1 monaco 3      one race: class, track, laps [era]
import { startOpenRace, type OpenKind } from '../src/race/open.ts';
import { trialSetup } from '../src/race/openTrial.ts';
import type { OpenEra } from '../src/rules/open.ts';

const deg = (r: number) => r * 180 / Math.PI;
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export async function measure(cls: OpenKind['cls'], track: string, laps: number, era: OpenEra | 'late-2010s' = cls === 'gt3' ? 'early-2010s' as OpenEra : 'early-2000s') {
  const session = await startOpenRace(trialSetup({ format: 'open', cls, era, track, laps, seed: 27, cautions: false }));
  const { race } = session;
  const rear = race.rules.vehicle.wheelbase / 2;
  const slips: number[] = [], tight: number[] = [];
  let worst = { slip: 0, t: 0, car: 0, v: 0, radius: 0 };
  try {
    while (!race.finished) {
      session.advance();
      if (race.tick % 6) continue;
      for (const c of race.cars) {
        if (c.state !== 'drive' || c.finished || c.air || c.v < 8 || c.path !== 'main') continue;
        const yaw = c.yaw + c.slide;
        // The rear axle's own velocity: the centre's, and what the turning body adds.
        const lx = Math.cos(yaw), lz = -Math.sin(yaw);
        const rx = c.vx - rear * c.yawRate * lx, rz = c.vz - rear * c.yawRate * lz;
        const slip = Math.abs(deg(wrap(yaw - Math.atan2(rx, rz))));
        const radius = Math.abs(c.v / (c.yawRate || 1e-9));
        slips.push(slip);
        if (radius < 60) tight.push(slip);
        if (slip > worst.slip) worst = { slip: +slip.toFixed(1), t: +race.t.toFixed(1), car: c.idx, v: +c.v.toFixed(1), radius: Math.round(radius) };
      }
    }
  } finally { session.dispose(); }
  const at = (list: number[], p: number) => +([...list].sort((a, b) => a - b)[Math.floor(list.length * p)] ?? 0).toFixed(1);
  const over = (list: number[], limit: number) => +(100 * list.filter(s => s > limit).length / Math.max(1, list.length)).toFixed(1);
  return { cls, era, track, rearSlipDeg: { median: at(slips, 0.5), p95: at(slips, 0.95), p99: at(slips, 0.99) },
    tightCorners: { median: at(tight, 0.5), p95: at(tight, 0.95) }, shareOver4: over(slips, 4), shareOver8: over(slips, 8), worst };
}

if (import.meta.url.endsWith(process.argv[1].split('/').pop()!)) {
  const [cls, track, laps, era] = process.argv.slice(2);
  const runs: [OpenKind['cls'], string, number, string?][] = cls ? [[cls as OpenKind['cls'], track, +laps, era]]
    : [['gp1', 'monaco', 3], ['gp1', 'monza', 3], ['gp1', 'interlagos', 3, 'early-2010s'], ['r500', 'laguna-seca', 3], ['gt3', 'monza', 2], ['stock', 'watkins-glen-short', 3]];
  for (const [c, t, l, e] of runs) console.log(JSON.stringify(await measure(c, t, l, e as OpenEra | undefined)));
}
