import test from 'node:test';
import assert from 'node:assert/strict';
import { check, ctxFor, data, decide, owned, world } from './ownerFixture.ts';
import { ownerModule } from '../src/universe/owner/index.ts';
import { newWorld } from '../src/universe/api.ts';
import { DATA } from '../src/universe/data/index.ts';
import * as views from '../src/universe/owner/views.ts';
import type { OwnerState } from '../src/universe/owner/types.ts';
import { effectsOn } from '../src/universe/effects.ts';
import type { RaceResult, World } from '../src/universe/types.ts';

const state = (w: World) => w.modules.owner as OwnerState;
const reason = (w: World, x: Parameters<typeof check>[1]) => { const v = check(w, x); return v.ok ? '' : v.reason; };

test('the first team is free, a second one is paid for, and never two in one series', () => {
  const sale = views.teamsForSale(world(), data);
  assert.ok(sale.every(t => t.free && t.price === 0));
  assert.ok(!sale.some(t => t.orgId === 'alfa-works'), 'a factory team is not for sale');
  let w = owned();
  assert.deepEqual(w.player.orgIds, ['mid']);
  assert.equal(w.orgs.mid.owner, 'player');
  assert.match(reason(w, { type: 'owner/buy-team', orgId: 'small', payerId: 'mid' }), /One team per series/);
  assert.match(reason(w, { type: 'owner/buy-team', orgId: 'speedway', payerId: 'mid' }), /costs/);
  w.orgs.mid.money = 60000;
  const price = check(w, { type: 'owner/buy-team', orgId: 'speedway', payerId: 'mid' });
  assert.ok(price.ok && price.cost! > 12000);
  const before = w.orgs.mid.money;
  w = decide(w, { type: 'owner/buy-team', orgId: 'speedway', payerId: 'mid' });
  assert.equal(w.orgs.mid.money, before - (price.ok ? price.cost! : 0));
  assert.deepEqual(w.player.orgIds, ['mid', 'speedway']);
  assert.equal(reason(world('spectator'), { type: 'owner/buy-team', orgId: 'mid' }), 'A spectator owns no teams');
});

test('a founded team gets money, enters a series and takes grid places when the grid is full', () => {
  let w = decide(world(), { type: 'owner/found-team', name: 'Panda Racing', short: 'PAN', colours: ['#000', '#fff'], region: 'europe', seriesId: 'r500' });
  const id = w.player.orgIds[0];
  assert.equal(w.orgs[id].money, 14400);
  assert.match(reason(w, { type: 'owner/enter-series', orgId: id, seriesId: 'gp3' }), /results only/);
  const options = views.seriesOptions(w, data, id);
  assert.deepEqual(options.find(o => o.seriesId === 'r500')!.models.map(m => m.modelId).sort(), ['r5-a', 'r5-f'], 'only the newest car of each make');
  const v = check(w, { type: 'owner/enter-series', orgId: id, seriesId: 'r500' });
  assert.ok(v.ok && /buys the places of oval-three/.test(v.note!), 'the weakest team sells its places');
  w = decide(w, { type: 'owner/enter-series', orgId: id, seriesId: 'r500' });
  assert.equal(w.series.r500.entryIds.length, 6);
  assert.equal(w.series.r500.entryIds.filter(e => w.entries[e].orgId === id).length, 2);
  assert.ok(w.contracts['c-oval-three-driver-1'].ended, 'its drivers are free');
  assert.ok(!Object.values(w.entries).some(e => e.orgId === 'oval-three'), 'its cars are gone, so they cost it nothing');
  assert.equal(new Set(w.series.r500.entryIds).size + w.series.gp1.entryIds.length, Object.keys(w.entries).length, 'every car is in a series');
  assert.equal(w.orgs[id].money, 14400 - 2 * (2000 + 400 + 1600));
  assert.equal(new Set(w.series.r500.entryIds.map(e => w.entries[e].number)).size, 6);
  assert.ok(state(w).offers.length > 0, 'sponsors make offers to a new entrant');
  // Once a round has been run, entries are closed until the winter.
  w.calendar.find(e => e.seriesId === 'gp1')!.status = 'done';
  assert.match(reason(w, { type: 'owner/enter-series', orgId: id, seriesId: 'gp1' }), /open again in the winter/);
});

test('a free driver signs at once, a contracted one costs the buyout and comes next season, and anyone can say no', () => {
  let w = owned();
  assert.match(reason(w, { type: 'owner/offer-driver', orgId: 'mid', personId: 'free-good', entryId: 'mid-1', salary: 2000, years: 2 }), /Car .* is full|has that seat/);
  w = decide(w, { type: 'owner/release', orgId: 'mid', contractId: 'c-mid-driver-2' });
  assert.equal(w.orgs.mid.money, 20000 - 500, 'half of two seasons at 500');
  const row = views.marketRow(w, data, 'mid', 'free-good', 'driver', 'mid-2')!;
  assert.equal(row.status, 'free');
  assert.ok(row.rating.low <= 70 && row.rating.high >= 70 && row.rating.high - row.rating.low >= 20, 'no scout: a wide range that holds the truth');
  const low = check(w, { type: 'owner/offer-driver', orgId: 'mid', personId: 'free-good', entryId: 'mid-2', salary: row.asking.salary * 0.3, years: 2 });
  assert.ok(low.ok && /Not interested|Reluctant/.test(low.note!));
  w = decide(w, { type: 'owner/offer-driver', orgId: 'mid', personId: 'free-good', entryId: 'mid-2', salary: row.asking.salary * 1.4, years: 2 });
  const signed = Object.values(w.contracts).find(c => c.personId === 'free-good')!;
  assert.deepEqual([signed.from, signed.until, signed.entryId, signed.seat], [2000, 2001, 'mid-2', 1]);
  assert.equal(state(w).answers[0].accepted, true);

  w.contracts['c-mid-driver-1'].until = 2000;
  // The star of a bigger team will not come to a midfield team, even at the full buyout.
  const star = views.marketRow(w, data, 'mid', 'big-driver-1', 'driver', 'mid-1')!;
  assert.equal(star.fee, 1500); assert.equal(star.startsNextSeason, true); assert.equal(star.willing, 'no');
  const refused = decide(w, { type: 'owner/offer-driver', orgId: 'mid', personId: 'big-driver-1', entryId: 'mid-1', salary: star.asking.salary, years: 2 });
  assert.equal(state(refused).answers[0].accepted, false);
  assert.equal(refused.orgs.mid.money, w.orgs.mid.money, 'a refusal costs nothing');
  assert.match(reason(refused, { type: 'owner/offer-driver', orgId: 'mid', personId: 'big-driver-1', entryId: 'mid-1', salary: star.asking.salary * 2, years: 2 }), /Ask again in 4 weeks/);

  // A driver of a smaller team comes for good money: buyout paid, he sees the season out there.
  const small = views.marketRow(w, data, 'mid', 'small-driver-1', 'driver', 'mid-1')!;
  const cash = w.orgs.mid.money, theirs = w.orgs.small.money;
  w = decide(w, { type: 'owner/offer-driver', orgId: 'mid', personId: 'small-driver-1', entryId: 'mid-1', salary: small.asking.salary * 1.5, years: 3 });
  assert.equal(state(w).answers[0].accepted, true);
  assert.equal(w.orgs.mid.money, cash - 1500); assert.equal(w.orgs.small.money, theirs + 1500);
  assert.equal(w.contracts['c-small-driver-1'].until, 2000);
  const next = Object.values(w.contracts).find(c => c.personId === 'small-driver-1' && c.orgId === 'mid')!;
  assert.deepEqual([next.from, next.until], [2001, 2003]);
  assert.equal(w.history.transfers.at(-1)!.kind, 'bought-out');
});

test('staff: one of each, they change what the team gets, and a scout sees people better', () => {
  let w = owned();
  const hire = (personId: string, role: 'technical' | 'engineer' | 'principal' | 'scout', entryId?: string) => {
    const r = views.marketRow(w, data, 'mid', personId, role, entryId)!;
    w = decide(w, { type: 'owner/offer-staff', orgId: 'mid', personId, role, entryId, salary: r.asking.salary * 1.6, years: 2 });
    assert.equal(state(w).answers[0].accepted, true, `${personId} signs`);
  };
  assert.match(reason(w, { type: 'owner/offer-staff', orgId: 'mid', personId: 'eng-top', role: 'engineer', salary: 100, years: 1 }), /which of your cars/);
  assert.match(reason(w, { type: 'owner/offer-staff', orgId: 'mid', personId: 'eng-top', role: 'technical', salary: 100, years: 1 }), /does not work as/);
  const before = views.cars(w, data, 'mid')[0].offers.find(o => o.id === 'step')!;
  hire('tech-top', 'technical'); hire('eng-top', 'engineer', 'mid-1'); hire('boss-top', 'principal'); hire('scout-top', 'scout');
  assert.match(reason(w, { type: 'owner/offer-staff', orgId: 'mid', personId: 'tech-ok', role: 'technical', salary: 900, years: 1 }), /is your technical boss until/);
  assert.ok(effectsOn(w, { kind: 'entry', id: 'mid-1' }, 'pace').mul > 1.002);
  assert.equal(effectsOn(w, { kind: 'entry', id: 'mid-2' }, 'pace').mul, 1);
  assert.ok(effectsOn(w, { kind: 'org', id: 'mid' }, 'income').mul > 1.02);
  const after = views.cars(w, data, 'mid')[0].offers.find(o => o.id === 'step')!;
  assert.ok(after.gain.high > before.gain.high * 2 && after.risk < before.risk, 'a top technical boss gets far more out of an upgrade');
  const seen = views.marketRow(w, data, 'mid', 'free-star', 'driver', 'mid-1')!.rating;
  assert.ok(seen.high - seen.low <= 6 && seen.low <= 88 && seen.high >= 88);
  // Releasing the engineer takes the effect away again.
  const eng = Object.values(w.contracts).find(c => c.personId === 'eng-top')!;
  w = decide(w, { type: 'owner/release', orgId: 'mid', contractId: eng.id });
  assert.equal(effectsOn(w, { kind: 'entry', id: 'mid-1' }, 'pace').mul, 1);
});

test('the budget caps each heading and the books add up', () => {
  let w = owned();
  const m = views.money(w, data, 'mid');
  assert.equal(m.budgetSet, false);
  assert.equal(m.lines.find(l => l.key === 'driver-pay')!.forecast, -1000);
  assert.equal(m.lines.find(l => l.key === 'cars')!.forecast, -40000);
  assert.equal(m.lines.find(l => l.key === 'prize')!.forecast, 24000, 'two of ten cars: a fifth of the fund');
  w.orgs.mid.money = 30000;
  assert.match(reason(w, { type: 'owner/set-budget', orgId: 'mid', drivers: 500, car: 40000, staff: 0 }), /already committed to drivers/);
  assert.match(reason(w, { type: 'owner/set-budget', orgId: 'mid', drivers: 50000, car: 50000, staff: 5000 }), /more than the team can expect/);
  w = decide(w, { type: 'owner/set-budget', orgId: 'mid', drivers: 1000, car: 41000, staff: 500 });
  assert.match(reason(w, { type: 'owner/offer-staff', orgId: 'mid', personId: 'tech-top', role: 'technical', salary: 1200, years: 1 }), /700k over the staff budget/);
  assert.match(reason(w, { type: 'owner/develop', orgId: 'mid', seriesId: 'gp1', classId: 'gp1', upgradeId: 'step' }), /over the car budget/);
  w = decide(w, { type: 'owner/set-budget', orgId: 'mid', drivers: 1000, car: 46000, staff: 1500 });
  assert.equal(check(w, { type: 'owner/develop', orgId: 'mid', seriesId: 'gp1', classId: 'gp1', upgradeId: 'step' }).ok, true);
});

test('sponsors: steady or ambitious offers, one title sponsor, and missed goals cost goodwill', () => {
  let w = owned();
  const v = views.sponsors(w, data, 'mid');
  assert.equal(v.offers.length, 6); assert.deepEqual(v.slots, { title: 1, sponsor: 2 });
  const steady = v.offers.find(o => o.role === 'title' && o.style === 'steady')!, bold = v.offers.find(o => o.role === 'title' && o.style === 'ambitious')!;
  assert.ok(steady.goals[0].value > bold.goals[0].value && bold.goals[0].bonus > steady.goals[0].bonus * 3);
  assert.equal(w.inbox.length, 6);
  assert.deepEqual(views.inboxActions(w, data, w.inbox.find(i => i.values?.offerId === bold.id)!)[0].decision, { type: 'owner/sign-sponsor', orgId: 'mid', offerId: bold.id });
  w = decide(w, { type: 'owner/sign-sponsor', orgId: 'mid', offerId: bold.id });
  assert.equal(reason(w, { type: 'owner/sign-sponsor', orgId: 'mid', offerId: steady.id }), 'That offer is no longer on the table');
  const deal = Object.values(w.deals)[0];
  assert.deepEqual([deal.role, deal.from, deal.pay], ['title', 2000, bold.pay]);
  assert.equal(views.money(w, data, 'mid').lines.find(l => l.key === 'sponsors')!.forecast, bold.pay);
  // Fourth of five teams misses a top-two goal.
  w.standings = [{ seriesId: 'gp1', classId: 'gp1', year: 2000, round: 4, drivers: [], makes: [], teams: ['alfa-works', 'big', 'small', 'mid', 'tiny'].map(id => ({ id, points: 0, wins: 0, podiums: 0, poles: 0, starts: 4, best: 1, places: [] })) }];
  const goal = views.sponsors(w, data, 'mid').signed[0].goals[0];
  assert.deepEqual([goal.now, goal.onTrack], [4, false]);
  const mood = state(w).mood.mid;
  ownerModule.seasonEnd!(w, { year: 2000 } as never, ctxFor(w));
  assert.equal(state(w).mood.mid, mood - 6);
});

test('upgrades follow the series: steps in the season, winter projects for next year, little in a spec or partly spec series', () => {
  let w = owned();
  const gp = views.cars(w, data, 'mid')[0];
  assert.equal(gp.mode, 'season'); assert.deepEqual(gp.offers.map(o => o.id), ['step', 'engine', 'chassis', 'reliability']);
  const oval = decide(world(), { type: 'owner/buy-team', orgId: 'speedway' });
  assert.deepEqual(views.cars(oval, data, 'speedway')[0].offers.map(o => o.id), ['prep', 'dampers', 'engine-lease']);
  w.orgs.mid.money = 30000;
  w = decide(w, { type: 'owner/develop', orgId: 'mid', seriesId: 'gp1', classId: 'gp1', upgradeId: 'step' });
  w = decide(w, { type: 'owner/develop', orgId: 'mid', seriesId: 'gp1', classId: 'gp1', upgradeId: 'engine' });
  assert.equal(w.orgs.mid.money, 30000 - 3200 - 4800);
  assert.match(reason(w, { type: 'owner/develop', orgId: 'mid', seriesId: 'gp1', classId: 'gp1', upgradeId: 'engine' }), /Already done/);
  w.date.week = 6; ownerModule.week!(w, ctxFor(w));
  assert.equal(w.entries['mid-1'].development, 1, 'not yet');
  w.date.week = 7; ownerModule.week!(w, ctxFor(w));
  const step = w.entries['mid-1'].development;
  assert.ok(step > 1 && step < 1.005 && w.entries['mid-2'].development === step);
  w.date = { year: 2001, week: 1 }; ownerModule.seasonStart!(w, ctxFor(w));
  assert.ok(w.entries['mid-1'].development > step, 'the winter project is on the car for the new season');
  assert.equal(views.cars(w, data, 'mid')[0].done.length, 2);
});

test('the Triple Crown counts for owner, team, drivers, engineer and make', () => {
  let w = owned();
  w.contracts['e'] = { id: 'e', kind: 'staff', personId: 'eng-top', orgId: 'mid', role: 'engineer', entryId: 'mid-1', from: 2000, until: 2002, salary: 100, buyout: 100 };
  const win = (eventId: string, entryId: string): RaceResult => ({ setupId: `${eventId}/race`, eventId, session: 'race', source: 'quick', engine: { runner: 'quick', rules: 1, engine: '0' }, incidents: [], orders: [],
    rows: [{ entryId, classId: 'gp1', driverIds: [`${w.entries[entryId].orgId}-driver-${w.entries[entryId].car}`], position: 1, classPosition: 1, status: 'finished', laps: 10, timeMs: 1 }] });
  const monaco = w.calendar.find(e => e.crown === 'monaco')!, indy = w.calendar.find(e => e.crown === 'indy-500')!;
  ownerModule.beforeEvent!(w, monaco, ctxFor(w)); w.orgs.mid.money += 900;
  ownerModule.afterEvent!(w, monaco, win(monaco.id, 'mid-1'), ctxFor(w));
  assert.equal(views.money(w, data, 'mid').lines.find(l => l.key === 'prize')!.soFar, 900, 'prize money is read from what the core paid');
  ownerModule.afterEvent!(w, indy, win(indy.id, 'speedway-1'), ctxFor(w));
  w.history.crowns.push({ year: 1999, crown: 'le-mans', eventId: '1999-lm', entryId: 'mid-1', orgId: 'mid', makeId: 'alfa', driverIds: ['mid-driver-1'], classId: 'gp1' });
  const crown = views.tripleCrown(w, data);
  assert.deepEqual(crown.player!.won, { 'le-mans': [], 'indy-500': [], monaco: [2000] });
  const row = (kind: string, id: string) => crown.rows.find(r => r.kind === kind && r.id === id)!;
  assert.equal(row('team', 'mid').count, 2); assert.equal(row('driver', 'mid-driver-1').count, 2);
  assert.equal(row('engineer', 'eng-top').count, 1); assert.equal(row('make', 'alfa').count, 2); assert.equal(row('make', 'ford').count, 1);
});

test('leaving a series in the season happens in the winter, and nothing in a check changes the world', () => {
  let w = owned();
  const copy = JSON.stringify(w);
  for (const t of Object.keys(ownerModule.check!)) check(w, { type: t, orgId: 'mid', seriesId: 'gp1', classId: 'gp1', cars: 1, contractId: 'c-mid-driver-1', personId: 'free-kid', entryId: 'mid-1', salary: 100, years: 1, upgradeId: 'step', drivers: 1000, car: 40000, staff: 0, name: 'New', short: 'NEW', colours: ['#000', '#111'], region: 'europe', payerId: 'mid', role: 'scout', offerId: 'x' });
  assert.equal(JSON.stringify(w), copy);
  w.calendar[0].status = 'done';
  w = decide(w, { type: 'owner/leave-series', orgId: 'mid', seriesId: 'gp1' });
  assert.equal(w.series.gp1.entryIds.filter(e => w.entries[e].orgId === 'mid').length, 2);
  w.phase = 'winter'; w.date.week = 50; const cash = w.orgs.mid.money;
  ownerModule.winter!(w, { year: 2000 } as never, ctxFor(w));
  assert.equal(w.series.gp1.entryIds.filter(e => w.entries[e].orgId === 'mid').length, 0);
  assert.equal(w.orgs.mid.money, cash - 500, 'the contracts that ran into 2001 are paid off');
});

test('automated owners: every decision of a plan passes the check, and good and bad differ where it matters', async () => {
  const { plan } = await import('../src/universe/owner/policy.ts');
  const run = (style: 'good' | 'bad') => {
    let w = owned();
    w.orgs.mid.money = 30000;
    w = decide(w, { type: 'owner/release', orgId: 'mid', contractId: 'c-mid-driver-2' });
    const made = plan(w, data, 'mid', style);
    for (const x of made) { const v = check(w, x); assert.ok(v.ok, `${style}: ${x.type} ${v.ok ? '' : v.reason}`); w = decide(w, x); }
    return { w, made };
  };
  const good = run('good'), bad = run('bad');
  const types = (r: typeof good) => r.made.map(x => x.type);
  assert.ok(types(good).includes('owner/offer-staff') && types(good).includes('owner/develop') && types(good).includes('owner/offer-driver'));
  assert.ok(!types(bad).includes('owner/offer-staff') && !types(bad).includes('owner/develop'));
  const driver = (r: typeof good) => Object.values(r.w.contracts).find(c => c.orgId === 'mid' && c.entryId === 'mid-2' && !c.ended)!;
  assert.equal(driver(bad).until, 2004, 'the bad owner ties a driver down for five seasons');
  assert.ok(driver(bad).salary > driver(good).salary);
  assert.ok(views.money(good.w, data, 'mid').endOfSeason > 0, 'the good owner stays in the black');
  assert.ok(!plan(good.w, data, 'mid', 'good').some(x => x.type === 'owner/sign-sponsor'), 'no sponsor is signed twice');
  for (const x of plan(good.w, data, 'mid', 'good')) assert.ok(check(good.w, x).ok, 'a second plan is still allowed');
  const spent = views.money(good.w, data, 'mid').lines.find(l => l.key === 'upgrades')!.soFar;
  assert.ok(-spent <= 0.3 * 40000, 'the good owner keeps the upgrade bill within its limit');
});

test('AI teams develop their own cars, and the words for news and money read like the screens', async () => {
  const { ownerModule, ownerText } = await import('../src/universe/owner/index.ts');
  const { money } = await import('../src/universe/owner/state.ts');
  const w = world();
  w.date.week = 8;
  const before = Object.fromEntries(Object.values(w.orgs).map(o => [o.id, o.money]));
  ownerModule.week!(w, ctxFor(w));
  const runs = (w.modules.owner as { upgrades: { orgId: string }[] }).upgrades;
  assert.ok(runs.length > 0, 'some AI team started an upgrade');
  for (const o of Object.values(w.orgs)) assert.ok(o.money >= 0 && o.money <= before[o.id]);
  assert.ok(runs.every(u => !w.player.orgIds.includes(u.orgId)));
  assert.deepEqual([850, 1250, 17470, 120400, -500].map(money), ['$850k', '$1.25m', '$17.5m', '$120m', '-$500k']);
  const t = ownerText(w, { type: 'owner/series-left', refs: { orgId: 'mid', seriesId: 'gp1' } }, data)!;
  assert.match(t.text, /leave/);
  assert.equal(t.links.length, 2);
  assert.equal(ownerText(w, { type: 'tiers/promoted', refs: {} }, data), null);
});

test('nobody ends up with two people in a seat or two seats for one person', () => {
  let w = owned();
  w.orgs.mid.money = 90000; w.orgs.mid.reputation = 90;
  w.contracts['c-mid-driver-1'].until = 2000; w.contracts['c-mid-driver-2'].until = 2000;
  const offer = (personId: string, entryId: string) => ({ type: 'owner/offer-driver', orgId: 'mid', personId, entryId, salary: 9000, years: 3 }) as const;
  // The small team's driver signs for next season, so the one who has the seat now can't renew it.
  w = decide(w, offer('small-driver-1', 'mid-1'));
  assert.ok(Object.values(w.contracts).some(c => c.personId === 'small-driver-1' && c.orgId === 'mid' && c.from === 2001));
  const renew = (contractId: string) => ({ type: 'owner/renew', orgId: 'mid', contractId, salary: 9000, years: 2 }) as const;
  assert.match(reason(w, renew('c-mid-driver-1')), /already has that seat from 2001/);
  assert.match(reason(w, offer('small-driver-1', 'mid-2')), /has already signed with MID/, 'one yes is enough');
  // The other one renews, once.
  w = decide(w, renew('c-mid-driver-2'));
  assert.match(reason(w, renew('c-mid-driver-2')), /already signed on until 2002/);
  assert.match(reason(w, offer('small-driver-2', 'mid-2')), /is full for 2001|has that seat/);
  assert.match(reason(w, { type: 'owner/move-driver', orgId: 'mid', contractId: 'c-mid-driver-2', entryId: 'mid-1' }), /has that seat|no free seat/);
  for (const year of [2000, 2001, 2002]) {
    const live = Object.values(w.contracts).filter(c => c.orgId === 'mid' && c.kind === 'driver' && !c.ended && c.from <= year && c.until >= year);
    assert.equal(new Set(live.map(c => c.entryId)).size, live.length); assert.equal(new Set(live.map(c => c.personId)).size, live.length);
  }
});

test('teams that only race a results-only series are not for sale, and nobody buys into a series drivers qualify for', () => {
  const w = world();
  w.series.gp1.entryIds = w.series.gp1.entryIds.filter(e => !e.startsWith('small'));
  for (const id of ['small-1', 'small-2']) { w.entries[id].seriesId = w.entries[id].classId = 'gp3'; w.series.gp3.entryIds.push(id); }
  assert.match(reason(w, { type: 'owner/buy-team', orgId: 'small' }), /results only/);
  assert.match(views.teamsForSale(w, data).find(t => t.orgId === 'small')!.blocked!, /results only/);
  const mine = owned(), gp = data.series.find(s => s.id === 'r500')!;
  gp.qualifies = { from: ['gp1'], drivers: 4 };
  try { assert.match(reason(mine, { type: 'owner/enter-series', orgId: 'mid', seriesId: 'r500' }), /qualify/); } finally { delete gp.qualifies; }
});

test('a founded team races in its first series, whatever region and series the start page offers', () => {
  for (const start of [2000, 2015]) {
    const fresh = newWorld({ seed: 11, name: 'Founder', mode: 'owner', start });
    const offer = (['europe', 'americas', 'asia-pacific'] as const).flatMap(region => views.firstSeries(fresh, DATA, region).map(sd => [region, sd.id] as const));
    assert.ok(new Set(offer.map(o => o[1])).size >= (start === 2000 ? 5 : 8), offer.join(' '));
    assert.ok(!offer.some(o => o[1] === 'endurance-world' || o[1] === 'rallyx-world'));
    for (const [region, seriesId] of offer.filter((_, i) => i % 3 === start % 2)) {
      const world = newWorld({ seed: 11, name: 'Founder', mode: 'owner', start, found: { name: 'New Team', short: 'NEW', colours: ['#112233', '#ffffff'], region, seriesId } });
      assert.ok(Object.values(world.entries).some(e => e.orgId === world.player.orgIds[0] && e.seriesId === seriesId), region + ' ' + seriesId + ' ' + start);
    }
  }
});

test('debt: past the limit no hiring or buying, a warning after one season, and a backer after the second', () => {
  const end = (w: World, year: number) => { const copy = structuredClone(w); copy.date = { year, week: 48 }; ownerModule.seasonEnd!(copy, { year } as never, ctxFor(copy)); copy.phase = 'winter'; return copy; };
  let w = owned();
  const { limit } = views.money(w, data, 'mid').debt;
  assert.equal(limit, 0.75 * 20000 * Object.values(w.entries).filter(e => e.orgId === 'mid').length);
  const free = views.market(w, data, 'mid', 'scout').find(r => r.status === 'free')!;
  const hire = { type: 'owner/offer-staff', orgId: 'mid', personId: free.personId, role: 'scout', salary: free.asking.salary, years: 1 } as const;
  w.orgs.mid.money = -limit;
  assert.equal(reason(w, hire), '', 'at the limit everything still works');
  w.orgs.mid.money = -limit - 1;
  assert.match(reason(w, hire), /can't hire or buy/);
  assert.ok(views.cars(w, data, 'mid').every(c => c.offers.every(o => /can't hire or buy/.test(o.blocked ?? ''))));
  // The ways out stay open.
  const mine = Object.values(w.contracts).find(c => c.orgId === 'mid' && !c.ended)!;
  assert.equal(reason(w, { type: 'owner/release', orgId: 'mid', contractId: mine.id }), '');
  assert.equal(reason(w, { type: 'owner/leave-series', orgId: 'mid', seriesId: 'gp1' }), '');

  w = end(w, 2000);
  assert.deepEqual(w.player.orgIds, ['mid'], 'one bad season is a warning');
  assert.ok(w.news.some(n => n.type === 'owner/debt-warning'));
  assert.equal(views.money(w, data, 'mid').debt.lastChance, 2001);
  // A team that climbs out starts with a clean sheet.
  const saved = structuredClone(w); saved.orgs.mid.money = -limit;
  assert.equal(views.money(end(saved, 2001), data, 'mid').debt.lastChance, undefined);

  w = end(w, 2001);
  assert.deepEqual(w.player.orgIds, []);
  assert.equal(w.orgs.mid.owner, 'ai');
  assert.ok(w.orgs.mid.money > 0, 'the backer pays the debts');
  assert.ok(w.news.some(n => n.type === 'owner/taken-over'));
  // The career goes on with a smaller team, not with the old one or a front runner.
  const sale = views.teamsForSale(w, data);
  assert.match(sale.find(t => t.orgId === 'mid')!.blocked!, /backer keeps/);
  assert.ok(sale.some(t => !t.blocked) && sale.filter(t => !t.blocked).every(t => t.free && t.reputation <= 45));
});

test('a save from before the debt rule warns first', () => {
  const w = owned(); w.orgs.mid.money = -90000;
  delete (w.modules.owner as Partial<OwnerState>).debt; delete (w.modules.owner as Partial<OwnerState>).lost;
  assert.equal(views.money(w, data, 'mid').debt.lastChance, undefined);
  ownerModule.seasonEnd!(w, { year: 2000 } as never, ctxFor(w));
  assert.deepEqual(w.player.orgIds, ['mid']);
});

test('moving a driver by the extension moves the deal that runs now too', () => {
  let w = owned();
  const now = Object.values(w.contracts).find(c => c.orgId === 'mid' && c.kind === 'driver' && !c.ended)!;
  const other = Object.values(w.entries).find(e => e.orgId === 'mid' && e.id !== now.entryId)!;
  for (const c of Object.values(w.contracts)) if (c.entryId === other.id && c.kind === 'driver') c.ended = { ...w.date };
  w.contracts.next = { ...now, id: 'next', from: now.until + 1, until: now.until + 2 };
  w = decide(w, { type: 'owner/move-driver', orgId: 'mid', contractId: 'next', entryId: other.id });
  assert.deepEqual([w.contracts[now.id].entryId, w.contracts.next.entryId], [other.id, other.id]);
});

test('a team in the red can still sign somebody who costs no buyout', () => {
  const w = owned(); w.orgs.mid.money = -1;
  const free = views.market(w, data, 'mid', 'scout').find(r => r.status === 'free')!;
  assert.equal(reason(w, { type: 'owner/offer-staff', orgId: 'mid', personId: free.personId, role: 'scout', salary: free.asking.salary, years: 1 }), '');
});
