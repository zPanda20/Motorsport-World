import assert from 'node:assert/strict';
import { test } from 'node:test';
import { entryEffects, type MarketState } from 'race-manager-3d-engine/market';
import { advanceMarket, auditMarket, beginMarket, config, createMarket, marketEntries, marketOptions } from '../src/world/market.ts';

const winter = (seed = 27) => {
  const s = createMarket(seed, 240);
  return beginMarket(s, s.teams.map(t => t.id));
};
const ai = (s: MarketState) => advanceMarket(s, 'spectator').state;
function finish(s: MarketState) {
  for (let i = 0; s.offSeason && i < 25; i++) s = ai(s);
  auditMarket(s);
  return s;
}

test('ten winters preserve seat identities, solvent contracts and deterministic mid-market reloads', () => {
  for (const seed of [27, 317]) {
    let s = createMarket(seed, 240);
    const sameSeats = (state: MarketState) => marketEntries(state).map(e => [e.seatId, e.livery, e.driver.number]);
    const initial = sameSeats(s);
    for (let year = 1; year <= 10; year++) {
      const ids = s.teams.map(t => t.id);
      const off = beginMarket(s, [...ids.slice(year), ...ids.slice(0, year)]);
      const midway = ai(ai(ai(off)));
      s = finish(midway);
      assert.deepEqual(finish(JSON.parse(JSON.stringify(midway))), s);
      assert.equal(s.season, year + 1);
      assert.equal(new Set(s.contracts.map(c => c.driver)).size, 54);
      assert.deepEqual(sameSeats(s), initial);
      assert.ok(s.teams.every(t => t.money >= 0 && Number.isFinite(t.money)));
    }
    assert.ok(s.moves.some(m => m.from !== m.to));
  }
});

test('Gipfel changes suppliers for one year, returning the BMW loan and inheriting the new setup penalty', () => {
  const off = winter();
  const change = marketOptions(off, 'independent').find(o =>
    o.decision.type === 'manufacturer' && o.decision.manufacturer === 'mazda')!.decision;
  for (const role of ['spectator', 'factory', 'manufacturer'] as const)
    assert.throws(() => advanceMarket(off, role, change), /authority/);
  const step = advanceMarket(off, 'independent', change);
  assert.ok(step.news.some(n => n.type === 'factory-recall' && n.drivers.includes('driver-koc')));
  const oil = marketOptions(step.state, 'independent').find(o =>
    o.decision.type === 'partner' && o.decision.partner === 'Arc')!.decision;
  assert.throws(() => advanceMarket(step.state, 'factory', oil), /authority/);
  const next = finish(advanceMarket(step.state, 'independent', oil).state);
  const customer = next.teams.find(t => t.id === 'gipfel')!;
  assert.equal(customer.manufacturerUntil, 2);
  assert.equal(customer.oil.partner, 'Arc');
  assert.equal(customer.setupKnowledge, 0.4);
  assert.deepEqual(marketEntries(next).filter(e => e.organisationId === 'gipfel').map(e => e.model), ['mazda', 'mazda']);
  assert.deepEqual(entryEffects(next, customer.seats[0].id, config),
    { pace: 1.0015 * 0.997, engineRisk: 1, fuelBurn: 1 });
});

test('director steers a BMW placement, principal negotiates a renewal and driver replies stay autonomous', () => {
  const place = ai(ai(winter()));
  const choice = marketOptions(place, 'manufacturer')[0].decision;
  assert.throws(() => advanceMarket(place, 'factory', choice), /authority/);
  const accept = advanceMarket(place, 'manufacturer', choice);
  assert.equal(accept.state.offSeason!.phase, 'place-answers');
  const works = (s: MarketState) => s.teams.find(t => t.id === 'bmw-works-racing')!;
  assert.equal(works(ai(place)).seats[0].driver, 'driver-koc');
  assert.equal(works(accept.state).seats[1].driver, 'driver-koc');
  assert.equal(marketEntries(finish(accept.state)).find(e => e.driver.number === 2)!.driver.id, 'driver-koc');
  const retain = ai(ai(place));
  const offer = marketOptions(retain, 'factory').find(o => o.decision.type === 'offer')!.decision;
  assert.throws(() => advanceMarket(retain, 'factory', { ...offer, salary: 10000 } as typeof offer), /authority/);
  const answers = advanceMarket(retain, 'factory', offer).state;
  assert.equal(answers.offSeason!.phase, 'retain-answers');
  assert.equal(marketOptions(answers, 'factory').length, 0);
  assert.ok(answers.offSeason!.offers.some(o => offer.type === 'offer' && o.driver === offer.driver && o.seat === offer.seat));
  assert.equal(marketEntries(finish(answers)).find(e => e.driver.number === 1)!.driver.id, 'driver-koc');
});

test('reject changing a works make even if the engine contract still matches the edited team', () => {
  const s = createMarket(91, 240);
  const works = s.teams.find(t => t.id === 'bmw-works-racing')!;
  works.manufacturer = 'mazda';
  for (const c of s.contracts) if (c.placedAt === works.id) c.holder.id = 'mazda';
  assert.throws(() => marketEntries(s), /Invalid C1 team/);
});
