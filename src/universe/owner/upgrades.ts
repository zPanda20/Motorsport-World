// Upgrades, by Luke's four modes: nothing but preparation in a spec series, a few parts in a
// partly spec one, winter projects where development is frozen, and steps during the season where it is open.
import type { Ctx, Id, World, WorldData } from '../types.ts';
import type { CarView, Develop, UpgradeOffer, UpgradeRun } from './types.ts';
import { MODE_TEXT, TUNE, UPGRADES } from './config.ts';
import { charge, def, entriesIn, entriesOf, isPlayers, money, peek, reached, season, skillOf, st, staffOf, weeksOn } from './state.ts';
import { activeEffects, effectsOn } from '../effects.ts';
import { overBudget } from './books.ts';
import { debtBlock } from './debt.ts';
import { no, type Step } from './teams.ts';

const devOf = (w: World, orgId: Id, seriesId: Id, classId: Id) => { const e = entriesOf(w, orgId, seriesId, classId); return e.length ? e.reduce((n, x) => n + x.development, 0) / e.length : 1; };
/** How much of an upgrade's gain a team gets: its technical boss, and less the further the car has already come. */
function yieldOf(w: World, orgId: Id, seriesId: Id, classId: Id, known?: { boss: number | undefined }) {
  const boss = known ? known.boss : skillOf(w, staffOf(w, orgId, 'technical', w.date.year));
  const tech = boss === undefined ? TUNE.technical.none : TUNE.technical.low + (TUNE.technical.high - TUNE.technical.low) * boss / 100;
  // The easy gains go first, and the car at the front of its class finds the least: catching up is cheaper than pulling away.
  const field = entriesIn(w, seriesId, classId), mine = devOf(w, orgId, seriesId, classId);
  const average = field.length ? field.reduce((n, e) => n + e.development, 0) / field.length : 1;
  const worn = 1 / (1 + Math.max(0, mine - 1) * TUNE.wearOff + Math.max(0, mine - average) * TUNE.leadCost);
  const risk = boss === undefined ? TUNE.flop.none : TUNE.flop.none - (TUNE.flop.none - TUNE.flop.best) * boss / 100;
  return { pace: tech * worn, reliability: tech, risk };
}
const usedThisSeason = (w: World, orgId: Id, seriesId: Id, classId: Id, upgradeId: Id) =>
  peek(w).upgrades.filter(u => u.orgId === orgId && u.seriesId === seriesId && u.classId === classId && u.upgradeId === upgradeId && u.started.year === w.date.year).length;

export function upgradeOffers(w: World, d: WorldData, orgId: Id, seriesId: Id, classId: Id, known?: { boss: number | undefined }): UpgradeOffer[] {
  const sd = def(d, seriesId), cars = entriesOf(w, orgId, seriesId, classId).length;
  if (!sd || !cars) return [];
  const y = yieldOf(w, orgId, seriesId, classId, known), owes = isPlayers(w, orgId) ? debtBlock(w, d, w.orgs[orgId]) : null;
  return UPGRADES[sd.development].map(u => {
    const k = y[u.stat];
    const cost = Math.round(sd.money.carCost * u.cost * cars / 5) * 5;
    const left = u.perSeason - usedThisSeason(w, orgId, seriesId, classId, u.id);
    const blocked = left <= 0 ? (u.perSeason === 1 ? 'Already done this season' : `Only ${u.perSeason} a season`)
      : owes ? owes
      : cost > w.orgs[orgId].money ? `Costs ${money(cost)} and the team has ${money(w.orgs[orgId].money)}`
      : overBudget(w, d, orgId, 'car', cost, w.date.year) ?? undefined;
    return { id: u.id, seriesId, classId, name: u.name, area: u.area, cost, gain: { stat: u.stat, low: u.low * k, high: u.high * k },
      arrives: u.weeks === 'next-season' ? 'next-season' : weeksOn(w.date, u.weeks), risk: y.risk, blocked };
  });
}

export function develop(w: World, d: WorldData, x: Develop): Step {
  const org = w.orgs[x.orgId], sd = def(d, x.seriesId);
  if (!org || !sd) return no('No such team or series');
  if (!entriesOf(w, org.id, sd.id, x.classId).length) return no(`${org.short} has no cars in that class`);
  const offer = upgradeOffers(w, d, org.id, sd.id, x.classId).find(o => o.id === x.upgradeId);
  if (!offer) return no(`${sd.name} does not allow that: ${MODE_TEXT[sd.development].toLowerCase()}`);
  if (offer.blocked) return no(offer.blocked);
  const when = offer.arrives === 'next-season' ? 'for next season' : `in week ${offer.arrives.week}`;
  const pct = (n: number) => (n * 100).toFixed(2);
  return { verdict: { ok: true, cost: offer.cost, note: `Arrives ${when}. Expect ${pct(offer.gain.low)} to ${pct(offer.gain.high)}% ${offer.gain.stat}.` }, run: ctx => {
    charge(w, org.id, 'upgrades', offer.cost, 'car');
    st(w).upgrades.push({ id: ctx.id('upgrade'), orgId: org.id, seriesId: sd.id, classId: x.classId, upgradeId: offer.id, name: offer.name, cost: offer.cost, started: { ...w.date }, arrives: offer.arrives });
  } };
}

/** Fit every upgrade that is due. `newSeason` also fits the winter projects. */
export function fitUpgrades(w: World, d: WorldData, ctx: Ctx, newSeason = false) {
  for (const run of st(w).upgrades) {
    if (run.done) continue;
    if (run.arrives === 'next-season' ? !(newSeason && run.started.year < w.date.year) : !reached(w.date, run.arrives)) continue;
    const sd = def(d, run.seriesId), spec = sd && UPGRADES[sd.development].find(u => u.id === run.upgradeId);
    const cars = entriesOf(w, run.orgId, run.seriesId, run.classId);
    let gain = 0;
    if (spec && cars.length) {
      const y = yieldOf(w, run.orgId, run.seriesId, run.classId), rng = ctx.rng('owner', 'upgrade', run.id);
      const flop = rng.next() < y.risk;
      gain = (spec.low + (spec.high - spec.low) * rng.next()) * y[spec.stat] * (flop ? TUNE.flop.keeps : 1);
      for (const e of cars) {
        if (spec.stat === 'pace') e.development *= 1 + gain;
        else w.effects.push({ target: { kind: 'entry', id: e.id }, stat: 'reliability', mul: 1 + gain, source: { kind: 'upgrade', id: run.id }, until: { year: w.date.year, week: 52 }, note: 'owner/upgrade' });
      }
      if (isPlayers(w, run.orgId)) ctx.news({ type: 'owner/upgrade-arrived', weight: flop ? 2 : 1, refs: { orgId: run.orgId, seriesId: run.seriesId }, values: { name: run.name, gain: Math.round(gain * 10000) / 100, stat: spec.stat, flop: flop ? 1 : 0 } });
    }
    run.done = { gain, stat: spec?.stat ?? 'pace', date: { ...w.date } };
  }
  const s = st(w); s.upgrades = s.upgrades.filter(u => !u.done || u.done.date.year >= w.date.year - 1);
}

export function carsView(w: World, d: WorldData, orgId: Id): CarView[] {
  const s = peek(w), keys = new Map<string, { seriesId: Id; classId: Id }>(), fx = activeEffects(w);
  for (const e of entriesOf(w, orgId)) keys.set(`${e.seriesId}/${e.classId}`, { seriesId: e.seriesId, classId: e.classId });
  return [...keys.values()].map(({ seriesId, classId }) => {
    const sd = def(d, seriesId)!, mine = (u: UpgradeRun) => u.orgId === orgId && u.seriesId === seriesId && u.classId === classId;
    const sum = new Map<Id, { total: number; cars: number }>();
    for (const e of entriesIn(w, seriesId, classId)) { const t = sum.get(e.orgId) ?? { total: 0, cars: 0 }; t.total += e.development * effectsOn(w, { kind: 'entry', id: e.id }, 'pace', fx).mul; t.cars++; sum.set(e.orgId, t); }
    const pace = (id: Id) => { const t = sum.get(id)!; return t.total / t.cars; };
    const teams = [...sum.keys()].sort((a, b) => pace(b) - pace(a) || a.localeCompare(b));
    return { orgId, seriesId, classId, mode: sd.development, modeText: MODE_TEXT[sd.development], development: devOf(w, orgId, seriesId, classId),
      rank: { position: teams.indexOf(orgId) + 1, of: teams.length },
      offers: upgradeOffers(w, d, orgId, seriesId, classId), running: s.upgrades.filter(u => mine(u) && !u.done), done: s.upgrades.filter(u => mine(u) && u.done) };
  });
}
export { season };
