import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { eventFor, simulate } from '../src/race/championship.ts';
import { entrants, lockPlan, needsPlan, resolve, restore, snapshot, type Season } from '../src/world/season.ts';
import { balances, newTour, transition } from '../src/world/years.ts';
import { auditMarket, marketOptions } from '../src/world/market.ts';
import { roster } from '../src/world/roster.ts';

await mkdir('captures', { recursive: true });
const reload = (s: Season) => restore(JSON.parse(JSON.stringify(snapshot(s))));
const grid = roster(54);
const log = [];
let s = newTour('independent', 'medium', 27);
for (let year = 1; year <= 10; year++) {
  const m = s.tour!.market;
  auditMarket(m);
  assert.equal(m.season, year);
  assert.deepEqual(s.standings.payments, []);
  const field = entrants(s);
  assert.equal(new Set(field.map(e => e.driver.id)).size, 54);
  field.forEach((e, i) => {
    assert.equal(e.seatId, grid[i].seatId);
    assert.equal(e.livery, grid[i].livery);
    assert.equal(e.driver.number, grid[i].driver.number);
    if (!e.independent) assert.equal(e.model, grid[i].model);
  });
  while (s.next) {
    if (needsPlan(s)) s = lockPlan(s, {});
    const event = eventFor(s, s.weekends.at(-1)!, s.next!);
    const report = await simulate(event);
    s = resolve(s, report);
    assert.equal(resolve(s, report), s);
    if (event.stage === 'feature') console.error(year, event.track, event.field.seed, report.checksum);
  }
  assert.equal(s.log.length, 15);
  assert.equal(new Set(s.standings.payments.map(p => p.roundId + '/' + p.entryId)).size, 162);
  assert.equal(s.standings.drivers.length, 54);
  assert.equal(s.standings.teams.length, 22);
  assert.equal(s.standings.independents.length, 12);
  assert.equal(s.standings.manufacturers.length, new Set(field.map(e => e.make)).size);
  assert.ok(Object.values(balances(s)).every(n => Number.isFinite(n) && n >= 0));
  assert.deepEqual(reload(s), s);
  if (year === 1) await writeFile('captures/m5-opening.json', JSON.stringify(s.log));
  const champions = [s.standings.drivers, s.standings.teams, s.standings.manufacturers, s.standings.independents]
    .map(table => [table[0].id, table[0].points]);
  log.push({ year, seed: 27 + 1000 * (year - 1), champions, features: s.log.filter(r => r.stage === 'feature').map(r => r.checksum),
    minTeamCash: Math.min(...Object.values(balances(s))), contracts: m.contracts.length, moves: m.moves.length });
  await writeFile('captures/m5-decade.json', JSON.stringify(log, null, 2));
  s = transition(s, { type: 'open', plan: {} });
  const deal = marketOptions(s.tour!.winter!.state, 'independent').find(o => o.decision.type === 'manufacturer' &&
    o.decision.manufacturer === (year % 2 ? 'mazda' : 'bmw'));
  assert.ok(deal);
  s = transition(s, { type: 'step', decision: deal.decision });
  const next = transition(s, { type: 'delegate' });
  s = transition(reload(s), { type: 'delegate' });
  assert.deepEqual(s, next);
  assert.deepEqual(entrants(s), entrants(next));
  auditMarket(s.tour!.market);
}
console.log('Verified 10 full seasons, 150 sessions and 10 off-season reloads through year 11.');
