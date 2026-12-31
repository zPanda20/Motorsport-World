// A long career played by a stand-in owner, with everything checked on the way:
//   npm run playtest -- --seed 1 --style good --seasons 25 [--start 2000] [--buy <team>] [--found gp1] [--difficulty hard] [--out world.json]
// Styles: good, thrifty, bad, idle (src/universe/owner/policy.ts), fuzz (random decisions of every kind) and
// builder (good, and buys teams and enters series whenever there is money). It prints one line a season and every fault once.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { advanceNow, check, data, decide, finishRace, headline, newWorld, openRace } from '../src/universe/api.ts';
import type { AdvanceTo, Decision, RaceTicket, StopReason, World } from '../src/universe/types.ts';
import { quickRace } from '../src/universe/race.ts';
import { ownerPlan } from '../src/universe/owner/index.ts';
import { seriesOptions, teamsForSale, inboxActions } from '../src/universe/owner/views.ts';
import { memorySaves } from '../src/storage/careers.ts';
import { faultsIn } from './worldFaults.ts';
import { tour } from './careerTour.ts';

const arg = (name: string, fallback: string) => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : fallback; };
const seed = Number(arg('seed', '1')), style = arg('style', 'good'), start = Number(arg('start', '2000')), seasons = Number(arg('seasons', '25'));
let roll = seed * 7919 + 17;
const random = () => { roll = (roll * 1103515245 + 12345) % 2147483648; return roll / 2147483648; };
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];

const seen = new Map<string, number>();
const fault = (key: string, detail: string) => {
  const n = seen.get(key) ?? 0; seen.set(key, n + 1);
  if (n < 2) console.log('  ! ' + key + ': ' + detail);
};
let world!: World;
const when = () => world.date.year + ' w' + world.date.week;
const inspect = () => { for (const [key, detail] of faultsIn(world, data)) fault(key, when() + ' ' + detail); };

function send(d: Decision): boolean {
  let verdict;
  try { verdict = check(world, d); } catch (e) { fault('check threw ' + d.type, when() + ' ' + (e as Error).message + ' ' + JSON.stringify(d)); return false; }
  if (!verdict.ok) { if (/undefined|NaN|\[object/.test(verdict.reason)) fault('odd reason', verdict.reason); return false; }
  if (verdict.note && /undefined|NaN|\[object/.test(verdict.note)) fault('odd note', d.type + ': ' + verdict.note);
  try { world = decide(world, d); return true; } catch (e) { fault('decide threw ' + d.type, when() + ' ' + (e as Error).message + ' ' + JSON.stringify(d)); return false; }
}
function fuzz() {
  const org = pick(world.player.orgIds);
  if (!org) return;
  const entries = Object.values(world.entries).filter(e => e.orgId === org), contracts = Object.values(world.contracts).filter(c => c.orgId === org && !c.ended);
  const people = Object.values(world.people).filter(p => !p.retired), options = seriesOptions(world, data, org).filter(o => !o.blocked);
  const n = (a: number, b: number) => Math.round(a + random() * (b - a));
  const makers: (() => Decision | undefined)[] = [
    () => { const o = pick(options); return o && { type: 'owner/enter-series', orgId: org, seriesId: o.seriesId, classId: o.classId, cars: n(1, o.maxCars), modelId: pick(o.models)?.modelId }; },
    () => { const e = pick(entries); return e && { type: 'owner/set-cars', orgId: org, seriesId: e.seriesId, classId: e.classId, cars: n(1, 4) }; },
    () => { const e = pick(entries); return e && random() < 0.15 ? { type: 'owner/leave-series', orgId: org, seriesId: e.seriesId } : undefined; },
    ...[0, 1, 2, 3].map(() => () => { const e = pick(entries), p = pick(people.filter(x => x.roles.includes('driver'))); return e && { type: 'owner/offer-driver', orgId: org, personId: p.id, entryId: e.id, salary: n(5, 3000), years: n(1, 5) }; }),
    ...['principal', 'technical', 'scout', 'engineer'].map(role => () => { const e = pick(entries), p = pick(people.filter(x => x.roles.includes(role as 'scout'))); return p && { type: 'owner/offer-staff', orgId: org, personId: p.id, role, ...(role === 'engineer' ? { entryId: e?.id } : {}), salary: n(5, 900), years: n(1, 5) }; }),
    () => { const c = pick(contracts); return c && { type: 'owner/renew', orgId: org, contractId: c.id, salary: Math.max(5, Math.round(c.salary * (0.8 + random()))), years: n(1, 4) }; },
    () => { const c = pick(contracts); return c && random() < 0.4 ? { type: 'owner/release', orgId: org, contractId: c.id } : undefined; },
    () => { const c = pick(contracts), e = pick(entries); return c && e && { type: 'owner/move-driver', orgId: org, contractId: c.id, entryId: e.id }; },
    () => ({ type: 'owner/set-budget', orgId: org, drivers: n(0, 9000), car: n(0, 60000), staff: n(0, 6000) }),
    () => { const t = pick(teamsForSale(world, data, org).filter(x => !x.blocked)); return t && random() < 0.3 ? { type: 'owner/buy-team', orgId: t.orgId, payerId: org } : undefined; },
    () => random() < 0.05 ? { type: 'owner/found-team', name: 'Fuzz ' + n(1, 9999), short: 'FZ' + n(1, 9), colours: ['#112233', '#ffeedd'], region: pick(['europe', 'americas', 'asia-pacific'] as const), payerId: org } : undefined,
  ];
  for (let i = 0; i < 4; i++) { const d = pick(makers)(); if (d) send(d as Decision); }
}
let lastBuild = 0;
function act() {
  // A backer took the last team over: go on with a new one, as a player would.
  if (mode === 'owner' && !world.player.orgIds.length) {
    console.log('  ' + when() + ' no team left');
    const free = teamsForSale(world, data).filter(t => !t.blocked && t.series.some(s => data.series.find(d => d.id === s.seriesId)?.ownable));
    if (!free.length) return fault('no team to go on with', when());
    send({ type: 'owner/buy-team', orgId: pick(free).orgId });
    console.log('  ' + free.length + ' teams on offer, picked ' + world.orgs[world.player.orgIds[0]]?.name);
  }
  for (const i of world.inbox.filter(x => !x.answered)) {
    if (i.type === 'tiers/promotion-offer') send({ type: 'tiers/answer-promotion', orgId: i.refs.orgId, seriesId: i.refs.seriesId, classId: i.values?.classId, accept: style === 'fuzz' ? random() < 0.5 : true });
    else for (const a of inboxActions(world, data, i)) if (a.decision) check(world, a.decision);
  }
  if (style === 'fuzz') { fuzz(); for (const id of world.player.orgIds) for (const d of ownerPlan(world, data, id, 'good').filter(() => random() < 0.3)) send(d as Decision); return; }
  for (const id of [...world.player.orgIds]) for (const d of ownerPlan(world, data, id, style === 'builder' ? 'good' : style as 'good')) send(d as Decision);
  if (style === 'builder' && world.phase === 'winter' && lastBuild !== world.date.year && world.date.week >= 50) {
    lastBuild = world.date.year;
    for (const id of [...world.player.orgIds]) {
      const spare = world.orgs[id].money;
      const o = seriesOptions(world, data, id).filter(x => !x.blocked && x.seasonCost * 2 * 1.4 < spare).sort((a, b) => b.seasonCost - a.seasonCost)[0];
      if (o) send({ type: 'owner/enter-series', orgId: id, seriesId: o.seriesId, classId: o.classId });
      const t = teamsForSale(world, data, id).filter(x => !x.blocked && x.price < world.orgs[id].money * 0.4 && x.series.length).sort((a, b) => b.reputation - a.reputation)[0];
      if (t && world.player.orgIds.length < 7) send({ type: 'owner/buy-team', orgId: t.orgId, payerId: id });
    }
  }
}

const mode = style === 'spectator' ? 'spectator' : 'owner';
const base = { seed, name: 'Play Tester', start, mode, difficulty: arg('difficulty', 'medium') as 'medium' } as const;
if (arg('found', '')) world = newWorld({ ...base, found: { name: 'Tester Racing', short: 'TST', colours: ['#1d4f91', '#f2c230'], region: arg('region', 'europe') as 'europe', seriesId: arg('found', '') } });
else if (mode === 'owner') {
  const sale = teamsForSale(newWorld({ ...base }), data).filter(t => t.series.some(s => data.series.find(d => d.id === s.seriesId)?.ownable));
  world = newWorld({ ...base, buy: arg('buy', pick(sale).orgId) });
} else world = newWorld(base);
console.log(`seed ${seed}, ${style}, from ${start}: ${world.player.orgIds.map(i => world.orgs[i].name + ' (' + teamSeries(i) + ')').join(', ') || 'spectator'}`);
function teamSeries(id: string) { return [...new Set(Object.values(world.entries).filter(e => e.orgId === id).map(e => e.seriesId))].join(' '); }
inspect();
const store = memorySaves(), t0 = Date.now(), save = await store.create('play', world);
let races = 0, tYear = Date.now(), slowest = 0, stuck = 0;
const stops = new Map<string, number>();
const money = new Map<string, number>(world.player.orgIds.map(i => [i, world.orgs[i].money]));
while (world.date.year < start + seasons) {
  const { year, week } = world.date;
  try { act(); } catch (e) { fault('playing threw', when() + ' ' + (e as Error).stack); }
  const to: AdvanceTo = random() < 0.6 ? { until: 'next-event' } : { until: 'stop' };
  const t = Date.now();
  let r: { world: World; stopped: StopReason; ticket?: RaceTicket };
  try { r = advanceNow(world, to); } catch (e) { fault('TIME STOPPED', when() + ' ' + (e as Error).stack); break; }
  slowest = Math.max(slowest, Date.now() - t);
  world = r.world; stops.set(r.stopped.kind, (stops.get(r.stopped.kind) ?? 0) + 1);
  if (r.ticket) {
    races++;
    // A few are left alone, as a player may.
    if (random() < 0.9) try {
      const ticket = openRace(world, r.ticket.setup.eventId, 'calls');
      world = finishRace(world, ticket, quickRace(ticket.setup, data));
    } catch (e) { fault('race threw', when() + ' ' + (e as Error).stack); }
  }
  stuck = world.date.year === year && world.date.week === week ? stuck + 1 : 0;
  if (stuck > 30) { fault('STUCK', when() + ' stopped by ' + JSON.stringify(r.stopped)); break; }
  if (week !== world.date.week && (world.date.week % 6 === 0 || world.date.week > 47)) inspect();
  if (world.date.year !== year) {
    inspect();
    for (const item of [...world.news, ...world.inbox]) { const { text } = headline(world, item); if (/undefined|NaN|Someone|\[object/.test(text) || text === item.type.replace(/[/-]/g, ' ')) fault('news ' + item.type, text); }
    if ((year - start) % 4 === 0 || world.date.year >= start + seasons) for (const f of tour(world, data)) fault('page ' + f.page.split('/')[0], f.page + ' ' + f.problem);
    await store.write(save.id, world);
    const back = await store.load(save.id);
    if (JSON.stringify(back) !== JSON.stringify(world)) fault('save', 'changed on the way');
    if ((world.revision & 7) === 0) world = back;
    const text = JSON.stringify(world);
    const mine = world.player.orgIds.map(i => { const o = world.orgs[i], was = money.get(i) ?? o.money; money.set(i, o.money); return `${o.name}${o.folded ? ' FOLDED' : ''} [${teamSeries(i)}] ${(o.money / 1000).toFixed(1)}M (${o.money >= was ? '+' : ''}${((o.money - was) / 1000).toFixed(1)}) rep ${Math.round(o.reputation)}`; });
    const all = Object.values(world.orgs).filter(o => !o.folded), cash = all.map(o => o.money).sort((a, b) => a - b);
    console.log(`${year}: ${races} own races, ${((Date.now() - tYear) / 1000).toFixed(1)} s, save ${(text.length / 1e6).toFixed(1)} MB (${(gzipSync(text, { level: 1 }).length / 1e6).toFixed(1)} gz), ${Object.keys(world.people).length} people, ${all.length} teams, money ${[0, 0.25, 0.5, 0.75, 1].map(q => (cash[Math.round((cash.length - 1) * q)] / 1000).toFixed(0)).join('/')} | ${mine.join('; ')}`);
    races = 0; tYear = Date.now();
  }
}
console.log(`${((Date.now() - t0) / 1000).toFixed(0)} s, longest skip ${slowest} ms, stops: ${[...stops].map(([k, n]) => k + ' ' + n).join(', ')}`);
if (arg('out', '')) writeFileSync(arg('out', ''), JSON.stringify(world));
console.log(seen.size ? 'FAULTS: ' + [...seen].map(([k, n]) => k + ' x' + n).join('; ') : 'No faults.');
if (seen.size) process.exitCode = 1;
