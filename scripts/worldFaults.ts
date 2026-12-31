// What must hold in any world, at any time. Each fault is [kind, detail].
import type { World, WorldData } from '../src/universe/types.ts';

export function* faultsIn(w: World, data: WorldData): Generator<[string, string]> {
  // Numbers that JSON would lose.
  const walk = function* (x: unknown, path: string, depth: number): Generator<[string, string]> {
    if (typeof x === 'number') { if (!Number.isFinite(x)) yield ['number', path + ' is ' + x]; }
    else if (x && typeof x === 'object' && depth < 9) for (const [k, v] of Object.entries(x)) yield* walk(v, path + '.' + k, depth + 1);
  };
  for (const part of ['people', 'orgs', 'contracts', 'deals', 'entries', 'standings', 'effects', 'inbox', 'series'] as const) yield* walk(w[part], part, 0);
  yield* walk(w.modules.owner, 'owner', 0);
  const year = w.phase === 'winter' ? w.date.year + 1 : w.date.year, live = (c: World['contracts'][string]) => !c.ended && !c.guest && c.from <= year && c.until >= year;
  const inSeries = new Set<string>();
  for (const s of Object.values(w.series)) {
    const def = data.series.find(x => x.id === s.id);
    if (!def) { yield ['series', s.id + ' is unknown']; continue; }
    const cycle = def.cycles.find(c => c.id === s.cycleId);
    if (new Set(s.entryIds).size !== s.entryIds.length) yield ['entry twice', s.id];
    const numbers = new Map<string, string>(), cars = new Map<string, number>();
    for (const id of s.entryIds) {
      const e = w.entries[id];
      inSeries.add(id);
      if (!e) { yield ['entry missing', id + ' in ' + s.id]; continue; }
      const org = w.orgs[e.orgId];
      if (!org) yield ['entry without team', id];
      else if (org.folded) yield ['closed team still races', org.name + ' in ' + s.id];
      if (!cycle?.classes.some(c => c.classId === e.classId)) yield ['wrong class', id + ' ' + e.classId + ' in ' + s.id + '/' + s.cycleId];
      const model = data.models.find(m => m.id === e.modelId);
      if (!model) yield ['no model', id + ' ' + e.modelId];
      else if (model.classId !== e.classId || model.makeId !== e.makeId) yield ['wrong model', id + ' ' + e.modelId + ' for ' + e.classId + ' ' + e.makeId];
      if (def.numberOwner === 'team') { const other = numbers.get(e.number); if (other) yield ['same number', def.short + ' no. ' + e.number + ': ' + other + ' and ' + org?.name]; numbers.set(e.number, org?.name ?? id); }
      cars.set(e.classId, (cars.get(e.classId) ?? 0) + 1);
      const key = e.classId + '|' + e.orgId; cars.set(key, (cars.get(key) ?? 0) + 1);
    }
    if (cycle && !def.qualifies && w.date.week !== 49 && w.date.week < 47) for (const c of cycle.classes) {
      const n = cars.get(c.classId) ?? 0;
      const jewel = Math.max(0, ...(def.jewels ?? []).map(j => j.cars ?? 0));
      if (n > c.cars && s.entryIds.length > jewel) yield ['grid too full', s.id + ' ' + c.classId + ' ' + n + ' of ' + c.cars];
      if (n < c.cars * 0.5) yield ['grid empty', s.id + ' ' + c.classId + ' ' + n + ' of ' + c.cars];
    }
  }
  for (const e of Object.values(w.entries)) if (!inSeries.has(e.id)) yield ['entry in no series', e.id + ' ' + w.orgs[e.orgId]?.name + ' ' + e.seriesId];
  // Contracts.
  const seats = new Map<string, string>(), drives = new Map<string, string>(), jobs = new Map<string, string>();
  for (const c of Object.values(w.contracts)) {
    const p = w.people[c.personId];
    if (!p) yield ['contract without person', c.id];
    if (!w.orgs[c.orgId]) yield ['contract without team', c.id];
    if (!live(c)) continue;
    if (p?.retired) yield ['retired but under contract', p.name + ' ' + c.id];
    if (w.orgs[c.orgId]?.folded) yield ['contract at a closed team', p?.name + ' at ' + w.orgs[c.orgId].name];
    if (c.until < c.from || c.salary < 0) yield ['odd contract', JSON.stringify(c)];
    if (c.entryId && !w.entries[c.entryId]) yield ['contract for a car that is gone', p?.name + ' ' + c.role + ' ' + c.entryId];
    if (c.entryId && w.entries[c.entryId] && w.entries[c.entryId].orgId !== c.orgId) yield ['contract with another team’s car', c.id];
    if (c.kind === 'driver') {
      if (drives.has(c.personId)) yield ['driver with two seats', p?.name + ': ' + drives.get(c.personId) + ' and ' + c.entryId];
      drives.set(c.personId, c.entryId ?? '?');
      const seat = c.entryId + '#' + (c.seat ?? 1);
      if (seats.has(seat)) yield ['two drivers in one seat', seat + ': ' + seats.get(seat) + ' and ' + p?.name];
      seats.set(seat, p?.name ?? '?');
      const e = c.entryId ? w.entries[c.entryId] : undefined, per = data.classes.find(k => k.id === e?.classId)?.driversPerCar ?? 1;
      if (e && (c.seat ?? 1) > per) yield ['seat too many', seat];
    } else {
      if (jobs.has(c.personId)) yield ['staff with two jobs', p?.name + ' ' + c.role];
      jobs.set(c.personId, c.id);
    }
  }
  if (w.date.week < 47 && w.phase === 'season') for (const e of Object.values(w.entries)) {
    if (!seats.has(e.id + '#1') && !Object.values(w.contracts).some(c => c.entryId === e.id && c.kind === 'driver' && !c.ended)) yield [w.orgs[e.orgId]?.owner === 'player' ? 'player car without driver' : 'car without driver', e.id + ' ' + w.orgs[e.orgId]?.name + ' ' + e.seriesId];
  }
  // Teams and people.
  const names = new Map<string, string>();
  for (const o of Object.values(w.orgs)) {
    if (o.folded) { if (w.player.orgIds.includes(o.id)) yield ['player’s team is closed', o.name]; continue; }
    if (names.has(o.name)) yield ['same team name', o.name];
    names.set(o.name, o.id);
    if (o.money > 1e6) yield ['very rich team', o.name + ' ' + (o.money / 1000).toFixed(0) + 'M'];
    if (o.money < -2e5) yield ['very poor team', o.name + ' ' + (o.money / 1000).toFixed(0) + 'M'];
    if (o.reputation < 0 || o.reputation > 100) yield ['reputation', o.name + ' ' + o.reputation];
    if ((o.owner === 'player') !== w.player.orgIds.includes(o.id)) yield ['owner mismatch', o.name];
  }
  for (const p of Object.values(w.people)) {
    if (p.retired) continue;
    const age = w.date.year - p.born;
    if (age < 16 || age > (p.roles.includes('driver') ? p.externalIds?.rallyx ? 62 : 52 : 80) && p.id !== w.player.personId) yield ['age', p.name + ' ' + age + ' ' + p.roles[0]];
    for (const [k, v] of Object.entries(p.ratings)) if (v < 0 || v > 100) yield ['rating', p.name + ' ' + k + ' ' + v];
  }
  // The calendar.
  const slots = new Set<string>();
  for (const e of w.calendar) {
    if (!data.tracks.some(t => t.id === e.trackId)) yield ['unknown track', e.id + ' ' + e.trackId];
    if (e.week < 1 || e.week > 47) yield ['week', e.id + ' ' + e.week];
    if (e.year === w.date.year && e.week < w.date.week && e.status !== 'done' && e.status !== 'cancelled') yield ['race never ran', e.id + ' ' + e.status];
    if (slots.has(e.id)) yield ['event twice', e.id];
    slots.add(e.id);
  }
  for (const r of Object.values(w.races)) if (r.setup.entries.length < 2) yield ['tiny field', r.setup.id + ' ' + r.setup.entries.length];
  for (const def of data.series) if (w.phase === 'season' && w.series[def.id]?.cycleId && w.calendar.length && !w.calendar.some(e => e.seriesId === def.id)) yield ['series without races', def.id];
}
