// Promotion and relegation between a world championship and its regional series, per class.
// The bottom teams of the worlds go down to their home region. Each region offers its place to
// its champion first; a refusal costs nothing and the offer passes to the next team.
import type { Ctx, Entry, Id, Org, SeasonSummary, SeriesDef, World, WorldData } from '../types.ts';
import { answerKey, stateOf, TUNING } from './state.ts';
import { activeIn, alive, carCost, classSpec, cycleOf, defOf, entriesIn, freeNumber, isOpen, link, record, seasonCost, teamOrder } from './util.ts';

export type Offer = { orgId: Id; seriesId: Id; classId: Id; from: Id };

const carsOf = (world: World, orgId: Id, seriesId: Id, classId: Id) =>
  entriesIn(world, seriesId, classId).filter(e => e.orgId === orgId).length;

/** A class of a world series takes part when both it and at least one feeder run that class now. */
export function tiersOf(world: World, data: WorldData): { top: SeriesDef; classId: Id; feeders: SeriesDef[] }[] {
  const out: { top: SeriesDef; classId: Id; feeders: SeriesDef[] }[] = [];
  for (const top of data.series) {
    if (top.kind !== 'world' || !top.feeders?.length || !isOpen(world, data, top.id)) continue;
    for (const c of cycleOf(world, data, top.id)?.classes ?? []) {
      if (top.promotionOff?.includes(c.classId)) continue;
      const feeders = top.feeders.map(id => defOf(data, id)).filter((f): f is SeriesDef => !!f && !!classSpec(world, data, f.id, c.classId));
      if (feeders.length) out.push({ top, classId: c.classId, feeders });
    }
  }
  return out;
}

/** The team each region would offer its place to first: what the player may be asked about. */
export function firstInLine(world: World, data: WorldData, year: number): Offer[] {
  return tiersOf(world, data).flatMap(t => t.feeders.flatMap(f => {
    const first = teamOrder(world, f.id, t.classId, year)[0];
    return first ? [{ orgId: first, seriesId: t.top.id, classId: t.classId, from: f.id }] : [];
  }));
}

function accepts(world: World, data: WorldData, org: Org, o: Offer, year: number, ctx: Ctx): boolean {
  if (org.owner === 'player') return stateOf(world).answers[answerKey(year, org.id, o.seriesId, o.classId)] !== 'refuse';
  const rng = ctx.rng('tiers', 'offer', year, o.seriesId, o.classId, org.id);
  const top = defOf(data, o.seriesId)!, from = defOf(data, o.from)!;
  const cars = carsOf(world, org.id, o.from, o.classId);
  // The step up has to be affordable: a season at the higher cost, on top of everything else it runs.
  const next = seasonCost(world, data, org.id) + cars * (carCost(top) - carCost(from));
  if (org.money < next * 0.25) return false;
  // Some factories are content to race at home.
  if (org.kind === 'factory' && rng.next() < TUNING.factoryContentInRegion * (1 - org.reputation / 150)) return false;
  return rng.next() < TUNING.acceptPromotion;
}

function move(world: World, data: WorldData, orgId: Id, from: Id, to: Id, classId: Id, year: number) {
  const moved: Entry[] = entriesIn(world, from, classId).filter(e => e.orgId === orgId);
  for (const e of moved) {
    link(world, e, to);
    e.number = freeNumber(world, to, e.number, e.id);
    for (const c of Object.values(world.contracts)) if (c.entryId === e.id && activeIn(c, year + 1)) c.seriesId = to;
  }
}

/**
 * Work out and carry out every promotion and relegation of the finished season.
 * The worlds never shrink through this: when fewer teams come up, fewer go down.
 */
export function runTiers(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  const year = summary.year;
  for (const { top, classId, feeders } of tiersOf(world, data)) {
    const spec = classSpec(world, data, top.id, classId)!;
    const order = teamOrder(world, top.id, classId, year);
    const carsNow = entriesIn(world, top.id, classId).length;

    // 1. Each region's offer.
    const up: Offer[] = [];
    for (const f of feeders) {
      const line = teamOrder(world, f.id, classId, year).slice(0, TUNING.offerDepth);
      for (const orgId of line) {
        const org = world.orgs[orgId];
        if (!alive(org)) continue;
        const offer = { orgId, seriesId: top.id, classId, from: f.id };
        if (accepts(world, data, org, offer, year, ctx)) { up.push(offer); break; }
        record(world, summary, { orgId, classId, from: f.id, to: top.id, kind: 'refused' });
        ctx.news({ type: 'tiers/refused', weight: 1, refs: { orgId, seriesId: top.id }, values: { classId, from: f.id } });
      }
    }
    const carsUp = up.reduce((n, o) => n + carsOf(world, o.orgId, o.from, classId), 0);

    // 2. Who goes down. Locked factories stay; a team only goes to an open series of its own region.
    const home = (org: Org) => feeders.find(f => f.region === org.region) ?? feeders[0]!;
    const atRisk = [...order].reverse().filter(id => {
      const org = world.orgs[id];
      const locked = (spec as typeof spec & { factoryLocked?: boolean }).factoryLocked ?? TUNING.lockedFactories.includes(classId);
      return alive(org) && !(org.kind === 'factory' && locked);
    });
    const down: Id[] = [];
    let cars = carsNow + carsUp;
    const keep = Math.min(carsNow, spec.cars);
    for (const id of atRisk) {
      const n = carsOf(world, id, top.id, classId);
      const wanted = down.length < (top.relegated ?? 0);
      if ((wanted && cars - n >= keep) || cars > spec.cars) { down.push(id); cars -= n; }
    }

    // 3. Carry it out: down first, so numbers freed in the worlds can be taken by the teams coming up.
    for (const id of down) {
      const to = home(world.orgs[id]!);
      move(world, data, id, top.id, to.id, classId, year);
      record(world, summary, { orgId: id, classId, from: top.id, to: to.id, kind: 'relegated' });
      ctx.news({ type: 'tiers/relegated', weight: world.orgs[id]!.kind === 'factory' ? 3 : 2, refs: { orgId: id, seriesId: top.id }, values: { classId, to: to.id } });
    }
    for (const o of up) {
      move(world, data, o.orgId, o.from, top.id, classId, year);
      record(world, summary, { orgId: o.orgId, classId, from: o.from, to: top.id, kind: 'promoted' });
      ctx.news({ type: 'tiers/promoted', weight: 2, refs: { orgId: o.orgId, seriesId: top.id }, values: { classId, from: o.from } });
    }
  }
}
