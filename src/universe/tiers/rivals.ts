// What the other teams do each winter: fail, leave, enter, expand, and what factories do
// after a bad season. Then every grid is brought back inside its range and each series'
// health is set. The player's own teams are never touched here.
import type { Ctx, Id, Movement, Org, RegionId, SeasonSummary, SeriesDef, World, WorldData } from '../types.ts';
import { addEntry, addOrg, makesFor, removeEntry, roomIn } from './build.ts';
import { areRivals } from '../stories.ts';
import { stateOf, TUNING } from './state.ts';
import { alive, carCost, classSpec, cycleOf, defOf, entriesIn, entriesOf, finishShare, record, seasonCost, teamOrder, teamsIn } from './util.ts';

const NONE = '';
const ai = (o: Org | undefined): o is Org => alive(o) && o.owner === 'ai';
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));

const REGION_OF: Record<string, RegionId> = {
  US: 'americas', CA: 'americas', BR: 'americas', AR: 'americas', MX: 'americas',
  JP: 'asia-pacific', AU: 'asia-pacific', CN: 'asia-pacific', KR: 'asia-pacific', IN: 'asia-pacific', ZA: 'asia-pacific', NZ: 'asia-pacific', MY: 'asia-pacific',
};
const regionOfMake = (data: WorldData, makeId: Id): RegionId => REGION_OF[data.makes.find(m => m.id === makeId)?.country ?? ''] ?? 'europe';

/** Take a team's cars out of one class of a series, and say so. */
function leave(world: World, summary: SeasonSummary, ctx: Ctx, orgId: Id, seriesId: Id, classId: Id, kind: Movement['kind'], weight: 1 | 2 | 3 = 1) {
  for (const e of entriesIn(world, seriesId, classId).filter(x => x.orgId === orgId)) removeEntry(world, e.id, kind === 'folded' ? 'folded' : 'released');
  record(world, summary, { orgId, classId, from: seriesId, to: NONE, kind });
  if (kind !== 'folded') ctx.news({ type: 'tiers/left', weight, refs: { orgId, seriesId }, values: { classId } });
}

/** Reputation follows results: the top of a table gains, the bottom loses, and the worlds count most. */
export function updateReputation(world: World, data: WorldData, year: number) {
  for (const org of Object.values(world.orgs)) {
    if (!alive(org)) continue;
    let sum = 0, n = 0;
    const seen = new Set<string>();
    for (const e of entriesOf(world, org.id)) {
      const key = `${e.seriesId}:${e.classId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const def = defOf(data, e.seriesId), share = finishShare(world, e.seriesId, e.classId, year, org.id);
      if (!def || share === undefined) continue;
      const level = { world: 78, single: 78, regional: 55, junior: 40 }[def.kind];
      // Where this result says the team belongs: champions of a regional series sit below the worlds' midfield.
      sum += level + (0.5 - share) * 40; n++;
    }
    if (n) org.reputation = Math.round(clamp(org.reputation * 0.75 + (sum / n) * 0.25, 1, 99) * 10) / 10;
  }
}

/** Teams that ran out of money: after two winters in the red, or one far in it, a team finds a backer or ends. */
function failures(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  const st = stateOf(world);
  for (const org of Object.values(world.orgs)) {
    if (!ai(org)) continue;
    const cost = seasonCost(world, data, org.id);
    st.debt[org.id] = org.money < 0 ? (st.debt[org.id] ?? 0) + 1 : 0;
    if (!entriesOf(world, org.id).length) continue;
    const cut = (drop: (cars: number) => boolean) => {
      // The dearest programme goes first.
      const groups = [...new Set(entriesOf(world, org.id).map(e => `${e.seriesId}|${e.classId}`))]
        .sort((a, b) => carCost(defOf(data, b.split('|')[0]!)!) - carCost(defOf(data, a.split('|')[0]!)!) || (a < b ? -1 : 1));
      for (const g of groups) {
        if (!drop(entriesOf(world, org.id).length)) break;
        const [seriesId, classId] = g.split('|') as [Id, Id];
        leave(world, summary, ctx, org.id, seriesId, classId, org.kind === 'factory' ? 'left' : 'left', org.kind === 'factory' ? 3 : 1);
      }
    };
    if (org.kind === 'factory') {
      // A make does not go bankrupt. It closes its dearest programme and covers the loss.
      if (st.debt[org.id]! >= 2) { cut(() => org.money < 0); org.money = Math.max(org.money, 0); st.debt[org.id] = 0; }
      continue;
    }
    const broke = st.debt[org.id]! >= 2 || org.money < -0.6 * cost;
    if (broke && org.money >= -cost && ctx.rng('tiers', 'backer', summary.year, org.id).next() < TUNING.backer) {
      // A new backer pays the debts and a part of next season: the team lives on, poorer in name only.
      org.money = Math.round(0.4 * cost); st.debt[org.id] = 0;
      ctx.news({ type: 'tiers/rescued', weight: 1, refs: { orgId: org.id } });
    } else if (broke) {
      for (const g of new Set(entriesOf(world, org.id).map(e => `${e.seriesId}|${e.classId}`))) {
        const [seriesId, classId] = g.split('|') as [Id, Id];
        leave(world, summary, ctx, org.id, seriesId, classId, 'folded');
      }
      for (const c of Object.values(world.contracts)) if (c.orgId === org.id && !c.ended) { c.ended = { ...world.date }; c.endedBy = 'folded'; }
      org.folded = summary.year;
      ctx.news({ type: 'tiers/folded', weight: 2, refs: { orgId: org.id } });
    } else if (org.money < 0.3 * cost && entriesOf(world, org.id).length > 1) {
      // Can't pay for everything: give up programmes until what is left is affordable.
      cut(cars => cars > 1 && org.money < 0.3 * seasonCost(world, data, org.id));
    }
  }
}

/** Factories: after going down they pull out, spend big to return, or settle; after poor years some leave. */
function factories(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  const st = stateOf(world), year = summary.year;
  for (const m of summary.movements.filter(x => x.kind === 'relegated')) {
    const org = world.orgs[m.orgId];
    if (!ai(org) || org.kind !== 'factory') continue;
    const rng = ctx.rng('tiers', 'factory-down', year, org.id, m.classId);
    const roll = rng.next();
    if (roll < TUNING.factoryPullsOutAfterRelegation) {
      leave(world, summary, ctx, org.id, m.to, m.classId, 'left', 3);
    } else if (roll < TUNING.factoryPullsOutAfterRelegation + 0.45) {
      // Spend big: the make pays for two seasons of extra development in this class.
      const cars = entriesIn(world, m.to, m.classId).filter(e => e.orgId === org.id);
      const top = defOf(data, m.from)!;
      org.money += Math.round(cars.length * carCost(top) * 0.8);
      st.comebacks[org.id] = year + 2;
      for (const e of cars) {
        world.effects.push({ target: { kind: 'entry', id: e.id }, stat: 'pace', mul: 1.004, source: { kind: 'support', id: org.makeId ?? org.id },
          from: { year: year + 1, week: 1 }, until: { year: year + 2, week: 52 }, note: 'factory comeback' });
      }
      ctx.news({ type: 'tiers/comeback', weight: 2, refs: { orgId: org.id, seriesId: m.from, makeId: org.makeId }, values: { classId: m.classId } });
    }
  }
  // Seasons at the back of a table wear a board's patience down.
  for (const org of Object.values(world.orgs)) {
    if (!ai(org) || org.kind !== 'factory') continue;
    for (const g of new Set(entriesOf(world, org.id).map(e => `${e.seriesId}|${e.classId}`))) {
      const [seriesId, classId] = g.split('|') as [Id, Id];
      const share = finishShare(world, seriesId, classId, year, org.id);
      const key = `${org.id}:${seriesId}`;
      if (share === undefined) continue;
      st.poor[key] = share > 0.66 ? (st.poor[key] ?? 0) + 1 : 0;
      if (st.poor[key]! >= TUNING.poorYears && (st.comebacks[org.id] ?? 0) <= year
        && ctx.rng('tiers', 'factory-poor', year, org.id, seriesId).next() < TUNING.factoryLeavesAfterPoorYears) {
        leave(world, summary, ctx, org.id, seriesId, classId, 'left', 3);
        st.poor[key] = 0;
      }
    }
  }
  // New factory programmes, where a series allows them and a make has a car but no team there.
  for (const def of data.series) {
    if (!def.factoryTeams || def.qualifies || def.kind === 'junior' || !cycleOf(world, data, def.id)) continue;
    for (const spec of cycleOf(world, data, def.id)!.classes) {
      const cars = spec.factoryCarsPerTeam ?? spec.carsPerTeam;
      const locked = spec.factoryLocked ?? TUNING.lockedFactories.includes(spec.classId);
      // Where promotion runs, a newcomer starts in its home region; locked classes take factories straight in.
      const tiered = def.kind === 'world' && !!def.feeders?.length && !def.promotionOff?.includes(spec.classId) && !locked;
      if (tiered) continue;
      const family = data.series.filter(s => s.family === def.family).map(s => s.id);
      for (const makeId of makesFor(world, data, spec.classId, year + 1)) {
        if (def.kind === 'regional' && def.region !== regionOfMake(data, makeId)) continue;
        if (roomIn(world, data, def.id, spec.classId) < cars) break;
        const there = Object.values(world.entries).some(e => family.includes(e.seriesId) && e.classId === spec.classId && e.makeId === makeId && e.status === 'factory');
        const health = world.series[def.id]?.health ?? 60;
        if (there || ctx.rng('tiers', 'factory-in', year, def.id, spec.classId, makeId).next() >= TUNING.factoryEnters * (0.5 + health / 100)) continue;
        const make = data.makes.find(x => x.id === makeId);
        const org = Object.values(world.orgs).find(o => ai(o) && o.kind === 'factory' && o.makeId === makeId)
          ?? addOrg(world, ctx, { name: make ? `${make.name} Works` : undefined, region: regionOfMake(data, makeId), country: make?.country, colours: make ? [make.colour, '#101010'] : undefined, kind: 'factory', makeId, money: cars * carCost(def) * 2, reputation: 62 });
        for (let i = 0; i < cars; i++) addEntry(world, ctx, { orgId: org.id, seriesId: def.id, classId: spec.classId, makeId, status: 'factory' });
        record(world, summary, { orgId: org.id, classId: spec.classId, from: NONE, to: def.id, kind: 'entered' });
        ctx.news({ type: 'tiers/factory-enters', weight: 3, refs: { orgId: org.id, seriesId: def.id, makeId }, values: { classId: spec.classId } });
      }
    }
  }
}

/** Can a team walk into this class, or does it have to earn its place from a regional series? */
function openDoor(world: World, data: WorldData, def: SeriesDef, classId: Id): boolean {
  if (def.kind !== 'world' || !def.feeders?.length || def.promotionOff?.includes(classId)) return true;
  return !def.feeders.some(f => classSpec(world, data, f, classId));
}
const related = (data: WorldData, a: string, b: string) => a === b ? 1 : data.disciplines.find(d => d.id === a)?.related[b] ?? 0;

/** Independent teams with money and a name behind them add a car or take on another series. */
function expansion(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  const year = summary.year;
  for (const org of Object.values(world.orgs)) {
    if (!ai(org) || org.kind !== 'team' || org.reputation < 50) continue;
    const mine = entriesOf(world, org.id);
    if (!mine.length) continue;
    const rng = ctx.rng('tiers', 'expand', year, org.id);
    if (rng.next() >= TUNING.expand) continue;
    const cost = seasonCost(world, data, org.id);
    type Option = { def: SeriesDef; classId: Id; makeId: Id; added: boolean };
    const options: Option[] = [];
    for (const def of data.series) {
      if (def.kind === 'junior' || def.resultsOnly || def.qualifies || !cycleOf(world, data, def.id) || (def.region && def.region !== org.region)) continue;
      if ((world.series[def.id]?.health ?? 60) < 35 || def.closes === year + 1) continue;
      for (const spec of cycleOf(world, data, def.id)!.classes) {
        if (roomIn(world, data, def.id, spec.classId) < 1 || org.money < 2.2 * (cost + carCost(def))) continue;
        const here = mine.filter(e => e.seriesId === def.id && e.classId === spec.classId);
        if (here.length) { if (here.length < spec.carsPerTeam) options.push({ def, classId: spec.classId, makeId: here[0]!.makeId, added: true }); continue; }
        if (!openDoor(world, data, def, spec.classId)) continue;
        // One programme per series family and class: no team races itself in two tiers.
        if (mine.some(e => defOf(data, e.seriesId)?.family === def.family && e.classId === spec.classId)) continue;
        const known = Math.max(...mine.map(e => related(data, defOf(data, e.seriesId)?.discipline ?? '', def.discipline)));
        if (known < 0.4 && org.reputation < 72) continue;
        const makes = makesFor(world, data, spec.classId, year + 1);
        if (makes.length) options.push({ def, classId: spec.classId, makeId: mine.find(e => makes.includes(e.makeId))?.makeId ?? rng.pick(makes), added: false });
      }
    }
    if (!options.length) continue;
    const o = rng.pick(options);
    addEntry(world, ctx, { orgId: org.id, seriesId: o.def.id, classId: o.classId, makeId: o.makeId, status: 'independent' });
    if (!o.added) {
      record(world, summary, { orgId: org.id, classId: o.classId, from: NONE, to: o.def.id, kind: 'entered' });
      ctx.news({ type: 'tiers/entered', weight: 1, refs: { orgId: org.id, seriesId: o.def.id }, values: { classId: o.classId } });
    }
  }
}

/** The smallest grid a class may have next season: lower when the series struggles, never under the floor. */
export function gridRange(world: World, data: WorldData, def: SeriesDef, classId: Id): { low: number; high: number } {
  const spec = classSpec(world, data, def.id, classId)!;
  const health = world.series[def.id]?.health ?? 60;
  const share = Math.max(TUNING.floor, TUNING.fill[def.kind] - (health < 40 ? 0.12 : 0));
  return { low: Math.ceil(spec.cars * share), high: spec.cars };
}

/** Bring every class back inside its range: the weakest leave a full grid, new teams fill a thin one. */
function balance(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  const year = summary.year;
  for (const def of data.series) {
    const cycle = cycleOf(world, data, def.id);
    if (!cycle || def.qualifies || def.closes === year + 1) continue;   // who qualifies brings their own car
    for (const spec of cycle.classes) {
      const { low, high } = gridRange(world, data, def, spec.classId);
      const rng = ctx.rng('tiers', 'balance', year, def.id, spec.classId);
      // Too many: the last teams of the table lose a car each until the grid fits. Factories and the player last.
      let cars = entriesIn(world, def.id, spec.classId);
      if (cars.length > high) {
        const order = teamOrder(world, def.id, spec.classId, year).reverse();
        const rank = (id: Id) => (world.orgs[id]?.owner === 'player' ? 2e6 : world.orgs[id]?.kind === 'factory' ? 1e6 : 0) + order.indexOf(id);
        const line = [...order].sort((a, b) => rank(a) - rank(b));
        for (let i = 0; cars.length > high && i < 400; i++) {
          const orgId = line[i % line.length]!;
          if (world.orgs[orgId]?.owner === 'player') continue;
          const own = cars.filter(e => e.orgId === orgId).sort((a, b) => b.car - a.car);
          if (!own.length) continue;
          if (own.length === 1) leave(world, summary, ctx, orgId, def.id, spec.classId, 'left');
          else removeEntry(world, own[0]!.id);
          cars = entriesIn(world, def.id, spec.classId);
        }
      }
      // Too few: new teams. A healthy series also draws the odd newcomer beyond the minimum.
      const health = world.series[def.id]?.health ?? 60;
      const want = cars.length < low ? low + (health >= 50 ? rng.int(3) : 0)
        : cars.length < high && rng.next() < 0.3 * (health / 100) ? cars.length + 1 : cars.length;
      const makes = makesFor(world, data, spec.classId, year + 1);
      for (let guard = 0; makes.length && entriesIn(world, def.id, spec.classId).length < Math.min(want, high) && guard < 60; guard++) {
        const now = entriesIn(world, def.id, spec.classId);
        // Makes with few cars on the grid are the likelier choice, so no make takes a class over.
        const count = (m: Id) => now.filter(e => e.makeId === m).length;
        const fewest = Math.min(...makes.map(count));
        const makeId = rng.pick(makes.filter(m => count(m) <= fewest + 2));
        const n = Math.min(spec.carsPerTeam, high - now.length, def.kind === 'single' ? spec.carsPerTeam : rng.next() < 0.6 ? 1 : spec.carsPerTeam);
        const region = def.region ?? rng.pick(['europe', 'europe', 'americas', 'asia-pacific'] as RegionId[]);
        const org = addOrg(world, ctx, { region, kind: 'team', money: n * carCost(def) * TUNING.newTeamSeasons, reputation: { world: 55, single: 55, regional: 40, junior: 30 }[def.kind] + rng.int(10) });
        for (let i = 0; i < n; i++) addEntry(world, ctx, { orgId: org.id, seriesId: def.id, classId: spec.classId, makeId, status: 'independent' });
        record(world, summary, { orgId: org.id, classId: spec.classId, from: NONE, to: def.id, kind: 'entered' });
        ctx.news({ type: 'tiers/new-team', weight: 1, refs: { orgId: org.id, seriesId: def.id }, values: { classId: spec.classId } });
      }
    }
  }
}

/** A series' health: how full its grids are, how many makes race, and whether the same team always wins. */
export function updateHealth(world: World, data: WorldData, year: number, ctx: Ctx) {
  for (const def of data.series) {
    const cycle = cycleOf(world, data, def.id), st = world.series[def.id];
    if (!cycle || !st) continue;
    let fill = 0, makes = 0;
    for (const spec of cycle.classes) {
      const cars = entriesIn(world, def.id, spec.classId);
      fill += Math.min(1, cars.length / (spec.cars * 0.9));
      makes += Math.min(1, new Set(cars.map(e => e.makeId)).size / Math.min(4, Math.max(1, makesFor(world, data, spec.classId, year + 1).length)));
    }
    fill /= cycle.classes.length; makes /= cycle.classes.length;
    const champs = world.history.seasons.filter(s => s.seriesId === def.id && s.year > year - 5).map(s => `${s.classId}:${s.champion.orgId}`);
    const variety = champs.length ? Math.min(1, new Set(champs).size / Math.max(1, champs.length) + 0.4) : 0.8;
    // Now and then the wider world helps or hurts a series for a year.
    const roll = ctx.rng('tiers', 'climate', year, def.id).next();
    const climate = roll < 0.1 ? -14 : roll > 0.9 ? 8 : 0;
    const now = 100 * (0.55 * fill + 0.25 * makes + 0.2 * variety) + climate;
    st.health = Math.round(clamp(st.health * 0.6 + now * 0.4, 5, 100));
    if (climate < 0) ctx.news({ type: 'tiers/series-struggles', weight: 1, refs: { seriesId: def.id } });
  }
}

/** When one team has won twice running, the teams behind it that can afford it spend to catch it.
 *  A named rival of the champion goes first, and doesn't wait for a second title. */
function challengers(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  const year = summary.year;
  for (const def of data.series) {
    const cycle = cycleOf(world, data, def.id);
    for (const spec of cycle?.classes ?? []) {
      const order = teamOrder(world, def.id, spec.classId, year);
      const champion = order[0];
      if (!champion) continue;
      const twice = teamOrder(world, def.id, spec.classId, year - 1)[0] === champion;
      const rival = (id: Id) => areRivals(id, champion, def.family);
      const behind = order.slice(1, 6), hunters = [...behind.filter(rival), ...(twice ? behind.filter(id => !rival(id)) : [])];
      const isSpec = data.classes.find(c => c.id === spec.classId)?.spec;
      let spent = 0;
      for (const orgId of hunters) {
        const org = world.orgs[orgId];
        const cars = entriesIn(world, def.id, spec.classId).filter(e => e.orgId === orgId);
        const cost = Math.round(cars.length * carCost(def) * TUNING.challenge.cost);
        if (spent >= TUNING.challenge.teams || !ai(org) || !cars.length || org.money - cost < 0.3 * seasonCost(world, data, orgId)) continue;
        org.money -= cost; spent++;
        for (const e of cars) {
          world.effects.push({ target: { kind: 'entry', id: e.id }, stat: 'pace', mul: isSpec ? TUNING.challenge.specPace : TUNING.challenge.pace, source: { kind: 'support', id: org.id },
            from: { year: year + 1, week: 1 }, until: { year: year + 1, week: 52 }, note: 'title challenge' });
        }
        ctx.news({ type: 'tiers/challenge', weight: 1, refs: { orgId, otherOrgId: champion, seriesId: def.id }, values: { classId: spec.classId, cost } });
      }
    }
  }
}

export function runRivals(world: World, data: WorldData, summary: SeasonSummary, ctx: Ctx) {
  failures(world, data, summary, ctx);
  factories(world, data, summary, ctx);
  expansion(world, data, summary, ctx);
  challengers(world, data, summary, ctx);
  balance(world, data, summary, ctx);
  updateHealth(world, data, summary.year, ctx);
  // Organisations without a car keep their name and history; a factory may return later.
  void teamsIn;
}
