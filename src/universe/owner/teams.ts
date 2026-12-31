// Buying and founding teams, and entering and leaving series.
import type { CarModelDef, Ctx, Entry, Id, Org, SeriesDef, Verdict, World, WorldData } from '../types.ts';
import type { BuyTeam, EnterSeries, FoundTeam, LeaveSeries, SeriesOption, SetCars, TeamForSale } from './types.ts';
import { TUNE } from './config.ts';
import { charge, covers, cycleFor, def, entriesIn, entriesOf, isPlayers, money, peek, playerFamilies, season, seriesOf, st } from './state.ts';
import { activeEffects, effectsOn } from '../effects.ts';
import { available } from '../build.ts';
import { badgeFor } from '../data/gt3Cars.ts';
import { overBudget } from './books.ts';
import { debtBlock, trustBlock } from './debt.ts';

export type Step = { verdict: Verdict; run?: (ctx: Ctx) => void };
export const no = (reason: string): Step => ({ verdict: { ok: false, reason } });
const COUNTRY = { europe: 'GB', americas: 'US', 'asia-pacific': 'JP' };

export function priceOf(w: World, d: WorldData, org: Org): number {
  const cars = entriesOf(w, org.id).reduce((n, e) => n + (def(d, e.seriesId)?.money.carCost ?? 0), 0);
  return Math.round((Math.max(0, org.money) + cars * TUNE.teamValuePerCar * (0.6 + org.reputation / 100 * 0.8)) / 10) * 10;
}
function buyBlock(w: World, d: WorldData, target: Org, payerId?: Id): string | null {
  if (w.player.mode !== 'owner') return 'A spectator owns no teams';
  if (target.folded) return `${target.name} has folded`;
  if (target.owner === 'player') return `${target.name} is already yours`;
  if (target.kind === 'factory') return `${target.name} is run by its make and is not for sale`;
  const racing = seriesOf(w, target.id).map(s => def(d, s));
  if (racing.length && racing.every(s => s && !s.ownable)) return `${target.name} only races in ${racing[0]!.name}, which runs as results only`;
  const mine = playerFamilies(w, d);
  const clash = seriesOf(w, target.id).map(s => def(d, s)).find(s => s && mine.has(s.family));
  if (clash) return `You already own a team in ${clash.name}. One team per series.`;
  if (!w.player.orgIds.length) return trustBlock(w, target);
  const payer = payerId ? w.orgs[payerId] : undefined;
  if (!payer || !isPlayers(w, payer)) return 'Pick which of your teams pays';
  const price = priceOf(w, d, target);
  return payer.money < price ? `${target.name} costs ${money(price)} and ${payer.short} has ${money(payer.money)}` : null;
}
export function buyTeam(w: World, d: WorldData, x: BuyTeam): Step {
  const target = w.orgs[x.orgId];
  if (!target) return no('No such team');
  const blocked = buyBlock(w, d, target, x.payerId);
  if (blocked) return no(blocked);
  const first = !w.player.orgIds.length, price = first ? 0 : priceOf(w, d, target);
  return { verdict: { ok: true, cost: price, note: !first ? undefined : peek(w).lost.length ? 'Costs nothing' : 'Your first team' }, run: ctx => {
    if (price) charge(w, x.payerId!, 'teams', price);
    const t = w.orgs[x.orgId]; t.owner = 'player'; w.player.orgIds.push(t.id);
    st(w).mood[t.id] ??= 40 + t.reputation * 0.3;
    ctx.news({ type: 'owner/team-bought', weight: 3, refs: { orgId: t.id, otherOrgId: x.payerId }, values: { price } });
  } };
}
export function teamsForSale(w: World, d: WorldData, payerId?: Id): TeamForSale[] {
  const first = !w.player.orgIds.length;
  return Object.values(w.orgs).filter(o => !o.folded && o.owner === 'ai' && o.kind === 'team').map(o => {
    const series = seriesOf(w, o.id).flatMap(sid => [...new Set(entriesOf(w, o.id, sid).map(e => e.classId))].map(classId => {
      const last = [...w.history.seasons].reverse().find(r => r.seriesId === sid && r.classId === classId);
      const pos = last ? last.teams.findIndex(t => t.id === o.id) + 1 : 0;
      return { seriesId: sid, classId, cars: entriesOf(w, o.id, sid, classId).length, lastPosition: pos || undefined, teams: new Set(entriesIn(w, sid, classId).map(e => e.orgId)).size };
    }));
    const difficulty = o.reputation >= 65 ? 'easy' : o.reputation >= 40 ? 'medium' : 'hard';
    const biggest = series.map(s => def(d, s.seriesId)).sort((a, b) => (b?.money.carCost ?? 0) - (a?.money.carCost ?? 0))[0];
    const place = o.reputation >= 65 ? 'Front runner' : o.reputation >= 40 ? 'Midfield team' : 'Backmarker';
    const why = `${place}${biggest ? ` in ${biggest.short}` : ' without a series'}${o.money > (biggest?.money.carCost ?? 0) ? ' with money in the bank' : o.money < 0 ? ' and in debt' : ''}`;
    return { orgId: o.id, name: o.name, price: first ? 0 : priceOf(w, d, o), free: first, series, money: o.money, reputation: o.reputation, difficulty, why, blocked: buyBlock(w, d, o, payerId) ?? undefined } as TeamForSale;
  }).sort((a, b) => priceOf(w, d, w.orgs[a.orgId]) - priceOf(w, d, w.orgs[b.orgId]));
}

export function foundTeam(w: World, d: WorldData, x: FoundTeam & { seriesId?: Id }): Step {
  if (w.player.mode !== 'owner') return no('A spectator owns no teams');
  const name = (x.name ?? '').trim(), short = (x.short ?? '').trim();
  if (name.length < 2) return no('Give the team a name');
  if (short.length < 2 || short.length > 5) return no('The short name needs 2 to 5 letters');
  if (Object.values(w.orgs).some(o => !o.folded && o.name.toLowerCase() === name.toLowerCase())) return no(`There is already a team called ${name}`);
  if (!x.colours || x.colours.length !== 2) return no('Pick two colours');
  const first = !w.player.orgIds.length;
  const sd = x.seriesId ? def(d, x.seriesId) : undefined;
  const capital = Math.round(sd ? sd.money.carCost * TUNE.foundingCapital : TUNE.foundingDefault);
  if (!first) {
    const payer = x.payerId ? w.orgs[x.payerId] : undefined;
    if (!payer || !isPlayers(w, payer)) return no('Pick which of your teams funds the new one');
    if (payer.money < capital) return no(`A new team needs ${money(capital)} and ${payer.short} has ${money(payer.money)}`);
  }
  return { verdict: { ok: true, cost: first ? 0 : capital, note: `Starts with ${money(capital)}` }, run: ctx => {
    if (!first) charge(w, x.payerId!, 'teams', capital);
    const id = ctx.id('org');
    w.orgs[id] = { id, name, short, region: x.region, country: x.country ?? COUNTRY[x.region], colours: x.colours, kind: 'team', owner: 'player', money: capital, reputation: TUNE.foundedReputation, founded: season(w) };
    w.player.orgIds.push(id); st(w).mood[id] = 40;
    ctx.news({ type: 'owner/team-founded', weight: 3, refs: { orgId: id } });
  } };
}

// ───────────────────────── series ─────────────────────────

/** Cars a customer can buy for a class in a season: the newest of each make. */
export function modelsFor(w: World, d: WorldData, classId: Id, year: number, region: Org['region']): CarModelDef[] {
  const out = d.models.filter(m => m.classId === classId && available(w, m, year) && badgeFor(classId, m.makeId, region) === m.makeId);
  return out.filter(m => !out.some(o => o.evoOf === m.id));
}
export const carPrice = (w: World, sd: SeriesDef, m: CarModelDef, orgId: Id, fx = activeEffects(w)) =>
  Math.round(sd.money.carCost * TUNE.carPrice * effectsOn(w, { kind: 'make', id: m.makeId }, 'carCost', fx).mul * effectsOn(w, { kind: 'org', id: orgId }, 'carCost', fx).mul);

function started(w: World, seriesId: Id) { return w.phase === 'season' && w.calendar.some(e => e.seriesId === seriesId && e.year === w.date.year && e.status === 'done'); }
function seriesBlock(w: World, d: WorldData, org: Org, sd: SeriesDef): string | null {
  const year = season(w), state = w.series[sd.id];
  if (!sd.ownable) return `You can't own a team in ${sd.name} yet: it runs as results only`;
  if (!state || !cycleFor(w, d, sd.id, year)) return state && state.opens > year ? `${sd.name} has not started yet` : `${sd.name} is not running`;
  if (sd.closes && sd.closes < year) return `${sd.name} has closed`;
  if (started(w, sd.id)) return `Entries for ${sd.name} open again in the winter`;
  if (sd.qualifies) return `Nobody enters ${sd.name}: drivers qualify for it in the regional series`;
  if (sd.kind === 'world' && sd.feeders?.length) return `New teams start in a regional series and are promoted into ${sd.name}`;
  if (sd.region && sd.region !== org.region) return `${sd.name} is for teams from its own region`;
  if (isPlayers(w, org) && playerFamilies(w, d, org.id).has(sd.family)) return `Another team of yours already races in ${sd.name}. One team per series.`;
  return null;
}
/** Whose grid places a new entry would take when the grid is full: the weakest independent AI teams. */
function makeRoom(w: World, d: WorldData, sd: SeriesDef, classId: Id, need: number): { orgs: Org[]; cars: number } | null {
  if (need <= 0) return { orgs: [], cars: 0 };
  const teams = [...new Set(entriesIn(w, sd.id, classId).filter(e => e.status === 'independent').map(e => e.orgId))]
    .map(id => w.orgs[id]).filter(o => o && o.owner === 'ai' && o.kind === 'team').sort((a, b) => a.reputation - b.reputation || a.id.localeCompare(b.id));
  const orgs: Org[] = []; let cars = 0;
  for (const o of teams) { if (cars >= need) break; orgs.push(o); cars += entriesOf(w, o.id, sd.id, classId).length; }
  return cars >= need ? { orgs, cars } : null;
}
function nextNumber(w: World, seriesId: Id): string {
  const used = new Set(entriesIn(w, seriesId).map(e => e.number));
  for (let n = 2; ; n++) if (!used.has(String(n))) return String(n);
}
/** Take cars out of a series: their people are paid off (by the player) or simply freed (a team that sold its places). */
export function dropEntries(w: World, entries: Entry[], how: 'released' | 'folded', payer?: Id) {
  const ids = new Set(entries.map(e => e.id));
  for (const c of Object.values(w.contracts)) if (c.entryId && ids.has(c.entryId) && !c.ended && c.until >= w.date.year) {
    if (payer) charge(w, payer, 'payoffs', payoffOf(w, c.salary, c.from, c.until), c.kind === 'driver' ? 'drivers' : 'staff');
    c.ended = { ...w.date }; c.endedBy = how;
    w.history.transfers.push({ date: { ...w.date }, personId: c.personId, role: c.role, fromOrgId: c.orgId, seriesId: c.seriesId, kind: 'released' });
  }
  // The car itself goes too, with the make's support for it: one left behind would go on costing its team money.
  for (const e of entries) {
    const s = w.series[e.seriesId]; if (s) s.entryIds = s.entryIds.filter(id => id !== e.id);
    delete w.entries[e.id]; delete w.deals['support/' + e.id];
  }
}
export const payoffOf = (w: World, salary: number, from: number, until: number) => Math.round(salary * TUNE.payoff * Math.max(1, until - Math.max(from, season(w)) + 1));

function addCars(w: World, d: WorldData, org: Org, sd: SeriesDef, classId: Id, model: CarModelDef, cars: number, firstCar: number): Step {
  const year = season(w), cc = cycleFor(w, d, sd.id, year)!.classes.find(c => c.classId === classId)!;
  const free = cc.cars - entriesIn(w, sd.id, classId).length;
  const room = makeRoom(w, d, sd, classId, cars - free);
  if (!room) return no(`The ${sd.short} grid is full (${cc.cars} cars) and no team will sell its places`);
  const price = carPrice(w, sd, model, org.id) * cars, fee = Math.round(sd.money.carCost * TUNE.entryFee) * cars;
  const places = Math.round(sd.money.carCost * TUNE.gridPlace) * room.cars;
  const cost = price + fee + places, owes = debtBlock(w, d, org);
  if (owes) return no(owes);
  if (cost > org.money) return no(`That costs ${money(cost)} and ${org.short} has ${money(org.money)}`);
  const over = overBudget(w, d, org.id, 'car', cost + sd.money.carCost * cars, year);
  if (over) return no(over);
  const note = room.orgs.length ? `The grid is full, so this buys the places of ${room.orgs.map(o => o.name).join(' and ')} for ${money(places)}. ` : '';
  return { verdict: { ok: true, cost, note: `${note}Running ${cars} car${cars > 1 ? 's' : ''} then costs about ${money(sd.money.carCost * cars)} a season` }, run: ctx => {
    for (const o of room.orgs) {
      const theirs = entriesOf(w, o.id, sd.id, classId);
      w.orgs[o.id].money += Math.round(sd.money.carCost * TUNE.gridPlace) * theirs.length;
      dropEntries(w, theirs, 'folded');
      ctx.news({ type: 'owner/grid-places-sold', weight: 2, refs: { orgId: o.id, otherOrgId: org.id, seriesId: sd.id } });
    }
    charge(w, org.id, 'cars', price, 'car', year); charge(w, org.id, 'fees', fee + places, 'car', year);
    for (let i = 0; i < cars; i++) {
      const id = ctx.id('entry');
      w.entries[id] = { id, orgId: org.id, seriesId: sd.id, classId, car: firstCar + i, number: nextNumber(w, sd.id), makeId: model.makeId, modelId: model.id,
        status: 'independent', support: 0, since: year, development: 1 };
      w.series[sd.id].entryIds.push(id);
    }
    ctx.news({ type: 'owner/series-entered', weight: 2, refs: { orgId: org.id, seriesId: sd.id, makeId: model.makeId }, values: { cars } });
  } };
}

export function enterSeries(w: World, d: WorldData, x: EnterSeries): Step {
  const org = w.orgs[x.orgId], sd = def(d, x.seriesId);
  if (!org || org.folded) return no('No such team');
  if (!sd) return no('No such series');
  const blocked = seriesBlock(w, d, org, sd);
  if (blocked) return no(blocked);
  if (entriesOf(w, org.id, sd.id).length) return no(`${org.short} is already in ${sd.name}. Change the number of cars instead.`);
  const year = season(w), cycle = cycleFor(w, d, sd.id, year)!;
  const cc = cycle.classes.find(c => c.classId === (x.classId ?? cycle.classes[0].classId));
  if (!cc) return no(`${sd.name} has no such class`);
  const cars = x.cars ?? Math.min(2, cc.carsPerTeam);
  if (!Number.isInteger(cars) || cars < 1 || cars > cc.carsPerTeam) return no(`A team may enter 1 to ${cc.carsPerTeam} cars in ${sd.short}`);
  const models = modelsFor(w, d, cc.classId, year, org.region).sort((a, b) => carPrice(w, sd, a, org.id) - carPrice(w, sd, b, org.id) || a.id.localeCompare(b.id));
  const model = x.modelId ? models.find(m => m.id === x.modelId) : models[0];
  if (!model) return no(x.modelId ? 'That car is not for sale in this class' : 'No car is for sale in this class yet');
  return addCars(w, d, org, sd, cc.classId, model, cars, 1);
}

export function setCars(w: World, d: WorldData, x: SetCars): Step {
  const org = w.orgs[x.orgId], sd = def(d, x.seriesId);
  if (!org || !sd) return no('No such team or series');
  const mine = entriesOf(w, org.id, sd.id, x.classId).sort((a, b) => a.car - b.car);
  if (!mine.length) return no(`${org.short} is not in ${sd.name}`);
  if (started(w, sd.id)) return no(`The number of cars in ${sd.name} can change again in the winter`);
  const cc = cycleFor(w, d, sd.id, season(w))?.classes.find(c => c.classId === x.classId);
  if (!cc || !Number.isInteger(x.cars) || x.cars < 1 || x.cars > cc.carsPerTeam) return no(`A team may run 1 to ${cc?.carsPerTeam ?? 1} cars in ${sd.short}. To stop, leave the series.`);
  if (x.cars === mine.length) return no(`${org.short} already runs ${x.cars}`);
  if (x.cars > mine.length) {
    const model = d.models.find(m => m.id === mine[0].modelId);
    return model ? addCars(w, d, org, sd, x.classId, model, x.cars - mine.length, mine[mine.length - 1].car + 1) : no('That car is no longer for sale');
  }
  const gone = mine.slice(x.cars), ids = new Set(gone.map(e => e.id));
  const cost = Object.values(w.contracts).filter(c => c.entryId && ids.has(c.entryId) && !c.ended && c.until >= w.date.year).reduce((n, c) => n + payoffOf(w, c.salary, c.from, c.until), 0);
  // Cutting costs is always allowed, also by a team without money: it is the way out of debt.
  return { verdict: { ok: true, cost, note: cost ? 'The cost is paying off the contracts tied to those cars' : undefined }, run: () => dropEntries(w, gone, 'released', org.id) };
}

export function leaveSeries(w: World, d: WorldData, x: LeaveSeries): Step {
  const org = w.orgs[x.orgId], sd = def(d, x.seriesId);
  if (!org || !sd) return no('No such team or series');
  const mine = entriesOf(w, org.id, sd.id);
  if (!mine.length) return no(`${org.short} is not in ${sd.name}`);
  const s = st(w);
  if (s.leaving.some(l => l.orgId === org.id && l.seriesId === sd.id)) return no(`${org.short} is already leaving ${sd.name} after this season`);
  const ids = new Set(mine.map(e => e.id)), later = started(w, sd.id);
  const cost = Object.values(w.contracts).filter(c => c.entryId && ids.has(c.entryId) && !c.ended && c.until >= season(w) + (later ? 1 : 0))
    .reduce((n, c) => n + payoffOf(w, c.salary, Math.max(c.from, season(w) + (later ? 1 : 0)), c.until), 0);
  return { verdict: { ok: true, cost, note: later ? `${org.short} sees the season out and leaves in the winter` : undefined }, run: ctx => {
    if (later) s.leaving.push({ orgId: org.id, seriesId: sd.id, year: w.date.year });
    else { dropEntries(w, mine, 'released', org.id); ctx.news({ type: 'owner/series-left', weight: 2, refs: { orgId: org.id, seriesId: sd.id } }); }
  } };
}
/** In the winter, teams that said they would leave do. */
export function leaveNow(w: World, ctx: Ctx) {
  const s = st(w);
  for (const l of s.leaving) {
    // Contracts that ran out with the season cost nothing; the rest are paid off.
    for (const c of Object.values(w.contracts)) if (c.until <= w.date.year && c.orgId === l.orgId && c.seriesId === l.seriesId && !c.ended) { c.ended = { ...w.date }; c.endedBy = 'expired'; }
    dropEntries(w, entriesOf(w, l.orgId, l.seriesId), 'released', l.orgId);
    ctx.news({ type: 'owner/series-left', weight: 2, refs: { orgId: l.orgId, seriesId: l.seriesId } });
  }
  s.leaving = [];
}

/** The series a team founded in this region could race in from the first season on. */
export function firstSeries(w: World, d: WorldData, region: Org['region']): SeriesDef[] {
  const org = { id: '', region } as Org;
  return d.series.filter(sd => {
    if (seriesBlock(w, d, org, sd)) return false;
    const cc = cycleFor(w, d, sd.id, season(w))!.classes[0];
    return makeRoom(w, d, sd, cc.classId, Math.min(2, cc.carsPerTeam) - cc.cars + entriesIn(w, sd.id, cc.classId).length) !== null;
  });
}

export function seriesOptions(w: World, d: WorldData, orgId: Id): SeriesOption[] {
  const org = w.orgs[orgId], year = season(w);
  if (!org) return [];
  const fx = activeEffects(w);
  return d.series.filter(sd => sd.ownable && w.series[sd.id]).flatMap(sd => {
    const cycle = cycleFor(w, d, sd.id, year) ?? (w.series[sd.id].opens > year ? sd.cycles[0] : null);
    if (!cycle) return [];
    const already = entriesOf(w, orgId, sd.id).length > 0;
    return cycle.classes.map(cc => ({
      seriesId: sd.id, classId: cc.classId, opensIn: w.series[sd.id].opens > year ? w.series[sd.id].opens : undefined,
      maxCars: cc.carsPerTeam, free: Math.max(0, cc.cars - entriesIn(w, sd.id, cc.classId).length),
      entryFee: Math.round(sd.money.carCost * TUNE.entryFee),
      models: modelsFor(w, d, cc.classId, year, org.region).map(m => ({ modelId: m.id, makeId: m.makeId, price: carPrice(w, sd, m, orgId, fx), support: effectsOn(w, { kind: 'make', id: m.makeId }, 'carCost', fx).mul < 1 })),
      seasonCost: sd.money.carCost, development: sd.development,
      blocked: (already ? `${org.short} is already in ${sd.name}` : seriesBlock(w, d, org, sd)) ?? undefined,
    }) as SeriesOption);
  });
}
