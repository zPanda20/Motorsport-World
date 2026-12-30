import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRace, step, type RaceEvent } from 'race-manager-3d-engine';
import type { StockCar } from '../content/generated/parc-ferme-gen4/rules/stock/index.ts';
import { cautionRules, slot, type CautionRace } from '../src/rules/caution.ts';
import { stockField } from '../src/race/stockField.ts';
import { stockContext, stockResult } from '../src/race/stockSession.ts';
import { stockTracks, type StockTrack } from '../src/race/stockTracks.ts';
import type { StockTrial } from '../src/race/stock.ts';

// npm run cautions -- [track…] [--laps=12] [--seeds=27,51] [--twin] [--no-overtime]
// --twin also runs each race without cautions and compares everything before the first yellow or stop.
const args = process.argv.slice(2);
const option = (name: string, fallback: string) => args.find(a => a.startsWith('--' + name + '='))?.split('=')[1] ?? fallback;
const laps = Number(option('laps', '12')) as StockTrial['laps'];
const seeds = option('seeds', '27').split(',').map(Number);
const ids = args.filter(a => !a.startsWith('--'));
const tracks = (ids.length ? ids : ['daytona-oval', 'charlotte-oval', 'bristol-oval']) as StockTrack[];
const key = (e: RaceEvent) => [e.tick, e.type, e.cars, e.value, e.note].join();

for (const track of tracks) {
  assert.ok(Object.hasOwn(stockTracks, track));
  const folder = track.endsWith('-oval') ? 'parc-ferme-gen4' : 'parc-ferme';
  const def = JSON.parse(await readFile('content/generated/' + folder + '/tracks/' + track + '.json', 'utf8'));
  const trial = { format: 'stock', track, laps, seed: 27, cautions: true, overtime: !args.includes('--no-overtime') } as StockTrial;
  const ctx = await stockContext(trial, def);
  assert.ok(ctx.rules.version === cautionRules(track, { overtime: !!trial.overtime }).version);
  for (const seed of seeds) {
    const race = createRace<StockCar, CautionRace>(ctx, stockField({ ...trial, seed }), { frames: 'none' });
    const cautions: Record<string, unknown>[] = [];
    let now: Record<string, any> | undefined, spin = 0, firstYellow = Infinity, longestStop = 0;
    try {
      while (!race.finished) {
        const { events } = step(race);
        const { caution } = race.state;
        for (const e of events) {
          if (e.type === 'spin' && !now && race.t - spin > 20) spin = e.t;
          if (e.type === 'caution') {
            firstYellow = Math.min(firstYellow, e.tick);
            const down = race.cars.map(c => Math.floor((race.cars[caution.queue[0]].progress - c.progress) / race.lapLength));
            now = { at: +e.t.toFixed(1), lap: race.cars[race.order[0]].lap, afterSpin: +(e.t - spin).toFixed(1), involved: e.cars.length,
              stops: 0, contacts: 0, hard: 0, spins: 0, walls: 0, dnf: 0, phases: {} as Record<string, number>, down };
            cautions.push(now);
          }
          if (!now) continue;
          if (['pace-car', 'pits-open', 'one-to-go', 'pace-car-in', 'restart'].includes(e.type)) now.phases[e.type] = +(e.t - now.at).toFixed(0);
          if (e.type === 'free-pass') now.freePass = e.cars[0];
          if (e.type === 'pit-stop') { now.stops++; longestStop = Math.max(longestStop, e.value!); }
          if (e.type === 'contact') { now.contacts++; if ((e.value ?? 0) > 6) now.hard++; }
          if (e.type === 'spin') now.spins++;
          if (e.type === 'barrier') now.walls++;
          if (e.type === 'failure' && e.note === 'retired') now.dnf++;
          if (e.type === 'restart') {
            const lead = race.cars[caution.queue[0]];
            const line = caution.queue.map(i => race.cars[i]);
            const gaps = line.map((c, place) => {
              const back = lead.progress - c.progress;
              return Math.abs(back % race.lapLength - (slot(place, true).back - slot(0, true).back));
            });
            now.seconds = +(e.t - now.at).toFixed(0);
            now.laps = lead.lap - now.lap;
            now.worst = +Math.max(...gaps.filter((_, i) => line[i].ext.limp === 1)).toFixed(1);
            now.outOfPlace = gaps.filter(g => g > 8).length;
            now.columns = [line.filter((c, i) => i % 2 === 0 && c.d < 0).length, line.filter((c, i) => i % 2 && c.d > 0).length];
            now.speed = +lead.v.toFixed(0);
            const later = race.cars.map(c => Math.floor((lead.progress - c.progress) / race.lapLength));
            now.lost = race.cars.filter(c => race.racing(c) && later[c.idx] > Math.max(0, now!.down[c.idx])).length;
            if (now.freePass !== undefined) now.regained = now.down[now.freePass] - later[now.freePass];
            delete now.down;
            now = undefined;
          }
        }
      }
      for (const c of cautions) delete c.down;
      const result = stockResult(race);
      assert.equal(result.classification.length, 24);
      if (args.includes('--twin')) {
        const plain = { ...trial, cautions: false };
        const twin = createRace<StockCar>(await stockContext(plain, def), stockField({ ...plain, seed }), { frames: 'none' });
        const events: RaceEvent[] = [];
        try { while (!twin.finished && twin.tick < firstYellow) events.push(...step(twin).events); } finally { twin.dispose(); }
        // With cautions on, each car has a pit box of its own and stops take longer, so a stop ends the comparison too.
        const stop = race.events.find(e => e.type === 'pit-in')?.tick ?? Infinity;
        const until = Math.min(firstYellow, stop, twin.tick) - 1;
        const early = (list: RaceEvent[]) => list.filter(e => e.tick <= until).map(key).join('\n');
        const mine = early(race.events).split('\n'), plainRace = early(events).split('\n');
        const first = mine.findIndex((line, i) => line !== plainRace[i]);
        assert.ok(first < 0 && mine.length === plainRace.length, 'Cautions changed the race before the first yellow: ' + mine[first] + ' / ' + plainRace[first < 0 ? mine.length : first]);
      }
      console.log(JSON.stringify({ track, seed, laps, seconds: Math.round(race.t), checksum: result.checksum, dnf: result.classification.filter(c => c.status === 'dnf').length,
        ran: race.setup.laps, overtimes: race.state.caution.overtimes, endsUnder: race.state.caution.phase ? 'yellow' : 'green',
        finish: result.classification.slice(0, 2).map(c => c.totalTime && +c.totalTime.toFixed(2)), lapped: result.classification.filter(c => c.lapsDown).length, longestStop: +longestStop.toFixed(1), cautions }));
    } finally { race.dispose(); }
  }
}
