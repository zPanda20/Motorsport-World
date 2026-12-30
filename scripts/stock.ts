import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRace, step, TICK_RATE, type RaceEvent } from 'race-manager-3d-engine';
import type { StockCar } from '../content/generated/parc-ferme-gen4/rules/stock/index.ts';
import { stockField } from '../src/race/stockField.ts';
import { stockContext, stockResult } from '../src/race/stockSession.ts';
import { stockTracks, type StockTrack } from '../src/race/stockTracks.ts';
import type { StockTrial } from '../src/race/stock.ts';

const targets: Partial<Record<StockTrack, [number, number]>> = {
  'daytona-oval': [47, 49.5], 'bristol-oval': [14.9, 15.5], 'watkins-glen-short': [70.5, 74],
};
const args = process.argv.slice(2);
const full = args.includes('--all');
const ids = args.filter(a => !a.startsWith('--'));
const tracks = (ids.length ? ids : full ? Object.keys(stockTracks) :
  ['daytona-oval', 'talladega-oval', 'bristol-oval', 'charlotte-oval', 'watkins-glen-short']) as StockTrack[];
for (const track of tracks) {
  assert.ok(Object.hasOwn(stockTracks, track));
  const folder = track.endsWith('-oval') ? 'parc-ferme-gen4' : 'parc-ferme';
  const def = JSON.parse(await readFile('content/generated/' + folder + '/tracks/' + track + '.json', 'utf8'));
  const trial: StockTrial = { format: 'stock', track, laps: args.includes('--long') ? 12 : args.includes('--endurance') ? 25 : 5, seed: 27 };
  const ctx = await stockContext(trial, def);
  // The default scenarios cover a clean Daytona pack, a bad bump and a
  // successful Bristol pass. Use --seeds to exercise every selectable grid.
  const seeds = args.includes('--seeds') ? [27, 51, 83] :
    track === 'daytona-oval' ? [27, 83] : track === 'bristol-oval' ? [51] : [27];
  for (const seed of seeds) {
    const field = stockField({ ...trial, seed });
    if (targets[track]) {
      const solo = createRace<StockCar>(ctx, { ...field, entries: [field.entries[0]], laps: 5 }, { frames: 'none' });
      try {
        const driver = solo.cars[0];
        driver.ext.mode = 'push';
        driver.ext.modeSet = true;
        while (!solo.finished) {
          step(solo);
          assert.equal(driver.ext.overtaking.tow, 0);
          assert.equal(driver.ext.mode, 'push');
        }
        const flying = stockResult(solo).classification[0].lapTimes.slice(1);
        const best = Math.min(...flying);
        console.log(JSON.stringify({ track, seed, best, flying }));
        const [min, max] = targets[track];
        assert.ok(best >= min && best <= max, 'Solo pace outside target');
      } finally { solo.dispose(); }
    }
    const race = createRace<StockCar>(ctx, field, { frames: 'none' });
    const tow = new Map<number, number>();
    const pending: RaceEvent[] = [];
    const pushes = new Map<number, { t: number; front: number; back: number; speed: number }>();
    let gains = 0;
    const key = (a: number, b: number) => a * 100 + b;
    let samples = 0, packs = 0, slingshots = 0, held = 0;
    try {
      while (!race.finished) {
        const { events } = step(race);
        for (const event of events) if (event.type === 'bump-draft') {
          const [back, front] = event.cars;
          pushes.set(front, { t: race.t, front, back, speed: race.cars[front].v });
        }
        for (const event of events) if (event.type === 'overtake' && race.cars[event.cars[0]].lap >= 2) pending.push(event);
        if (race.tick % 6) continue;
        for (const push of pushes.values()) {
          if (race.t - push.t < 0.7) continue;
          const front = race.cars[push.front], rear = race.cars[push.back];
          if (front.v - push.speed > 0.1 && Math.abs(front.progress - rear.progress) < 6) gains++;
          pushes.delete(push.front);
        }
        while (pending.length && race.t - pending[0].t >= 3) {
          const event = pending.shift()!;
          const [a, b] = event.cars;
          const attacker = race.cars[a], defender = race.cars[b];
          if (attacker.progress - defender.progress < 5.1 || attacker.state !== 'drive' || defender.state !== 'drive') continue;
          held++;
          const time = tow.get(key(a, b)) ?? -99;
          if (time < event.t && event.t - time <= 5 && Math.abs(attacker.d - defender.d) > 1.9) slingshots++;
        }
        const leader = race.cars[race.order[0]];
        if (leader.finished || leader.lap < 2) continue;
        samples++;
        const pack = race.cars.filter(c => c.state === 'drive' && leader.progress - c.progress <= 100);
        if (pack.length >= 12) packs++;
        for (const a of race.cars) {
          if (a.ext.overtaking.tow < 0.03 || a.state !== 'drive') continue;
          for (const b of race.cars) {
            const gap = b.progress - a.progress;
            if (gap >= 5 && gap < 32 && Math.abs(a.d - b.d) < 1.2 && b.state === 'drive') tow.set(key(a.idx, b.idx), race.t);
          }
        }
      }
      const result = stockResult(race);
      assert.equal(result.classification.length, 24);
      assert.equal(result.classification[0].status, 'finished');
      const count = (kind: string) => race.events.filter(e => e.type === kind);
      const runs = count('bump-run').filter(e => count('overtake').some(p => p.t > e.t && p.t - e.t < 6 &&
        p.cars[0] === e.cars[0] && p.cars[1] === e.cars[1]));
      const crashes = count('bad-bump').map(e => {
        const hit = new Set(e.cars);
        for (const p of count('contact')) if (p.t >= e.t && p.t - e.t < 6 && p.cars.some(i => hit.has(i)))
          for (const i of p.cars) hit.add(i);
        return { t: +e.t.toFixed(2), kind: e.note, cars: e.cars, involved: hit.size };
      });
      const pack = Math.round(100 * packs / samples);
      if (trial.laps === 5) {
        assert.ok(held > 0, 'No clear post-opening passes at ' + track);
        if (track === 'daytona-oval' || track === 'talladega-oval') {
          assert.ok(pack > 50 && gains >= 5 && slingshots > 0, 'Pack, effective push or slingshot missing at ' + track);
          if (track === 'daytona-oval' && seed === 27) assert.equal(crashes.length, 0, 'Clean reference pack lost');
          if (track === 'daytona-oval' && seed === 83)
            assert.ok(crashes.some(e => e.kind === 'turn' && e.involved >= 3), 'Missing corner contact chain');
        }
        if (track === 'bristol-oval' && seed === 51) assert.ok(runs.length, 'No completed bump and run');
      }
      console.log(JSON.stringify({ track, seed, gains, checksum: result.checksum, laps: trial.laps, pack, held, slingshots,
        pushes: count('bump-draft').length, taps: count('bump-run').length, runs: runs.length, crashes,
        spins: count('spin').length, contacts: count('contact').length, walls: count('barrier').length, dnf: count('failure').filter(e => e.note === 'retired').length }));
    } finally { race.dispose(); }
  }
}
