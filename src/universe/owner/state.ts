// Small helpers every part of the owner module shares. Nothing here knows about screens.
import type { Contract, Entry, Id, Org, Person, RulesCycleDef, SeriesDef, World, WorldData, WorldDate } from '../types.ts';
import { OWNER, type Heading, type MoneyLine, type OwnerState } from './types.ts';

export function st(w: World): OwnerState {
  const s = (w.modules[OWNER] ??= {}) as Partial<OwnerState>;
  s.budgets ??= {}; s.ledger ??= []; s.offers ??= []; s.mood ??= {}; s.upgrades ??= [];
  s.answers ??= []; s.crowns ??= []; s.seen ??= {}; s.leaving ??= []; s.debt ??= {}; s.lost ??= [];
  return s as OwnerState;
}
/** Read the state without creating it, for views of a world that must not change. */
export function peek(w: World): OwnerState {
  const s = (w.modules[OWNER] ?? {}) as Partial<OwnerState>;
  return { budgets: s.budgets ?? {}, ledger: s.ledger ?? [], offers: s.offers ?? [], mood: s.mood ?? {}, upgrades: s.upgrades ?? [],
    answers: s.answers ?? [], crowns: s.crowns ?? [], seen: s.seen ?? {}, leaving: s.leaving ?? [], debt: s.debt ?? {}, lost: s.lost ?? [] };
}

/** The season a decision made now is for: in the winter that is the coming one. */
export const season = (w: World) => w.phase === 'winter' ? w.date.year + 1 : w.date.year;
export const thousands = (n: number) => Math.round(n);
/** Money as the screens write it: $850k, $1.25m, $17.5m, $120m. `n` is in thousands. */
export const money = (n: number) => { const a = Math.abs(Math.round(n)), sign = n < 0 ? '-' : '';
  return a < 1000 ? `${sign}$${a}k` : `${sign}$${(a / 1000).toFixed(a < 10000 ? 2 : a < 100000 ? 1 : 0)}m`; };
export const weeksOn = (d: WorldDate, n: number): WorldDate => { const w = d.week + n; return w > 52 ? { year: d.year + 1, week: w - 52 } : { year: d.year, week: w }; };
export const reached = (now: WorldDate, d: WorldDate) => now.year > d.year || (now.year === d.year && now.week >= d.week);

export const def = (d: WorldData, seriesId: Id) => d.series.find(s => s.id === seriesId);
/** The rules a series runs under in `year`: its current cycle, or the announced one once it starts. */
export function cycleFor(w: World, d: WorldData, seriesId: Id, year: number): RulesCycleDef | null {
  const s = def(d, seriesId), state = w.series[seriesId];
  if (!s || !state) return null;
  const id = state.next && state.next.year <= year ? state.next.cycleId : state.cycleId;
  if (id) return s.cycles.find(c => c.id === id) ?? null;
  return state.opens <= year ? s.cycles[0] ?? null : null;
}
export const entriesIn = (w: World, seriesId: Id, classId?: Id): Entry[] =>
  (w.series[seriesId]?.entryIds ?? []).map(id => w.entries[id]).filter(e => e && (!classId || e.classId === classId));
export const entriesOf = (w: World, orgId: Id, seriesId?: Id, classId?: Id): Entry[] => seriesId ? entriesIn(w, seriesId, classId).filter(e => e.orgId === orgId) :
  Object.values(w.series).filter(s => !seriesId || s.id === seriesId).flatMap(s => entriesIn(w, s.id, classId)).filter(e => e.orgId === orgId);
export const seriesOf = (w: World, orgId: Id): Id[] => Object.values(w.series).filter(s => entriesIn(w, s.id).some(e => e.orgId === orgId)).map(s => s.id);
/** Families of series the player's teams race in, leaving one team out. */
export function playerFamilies(w: World, d: WorldData, except?: Id): Set<Id> {
  const out = new Set<Id>();
  for (const id of w.player.orgIds) if (id !== except) for (const s of seriesOf(w, id)) out.add(def(d, s)?.family ?? s);
  return out;
}
/** The biggest series a team races in sets what its people cost. */
export function scaleOf(w: World, d: WorldData, orgId: Id): number {
  const costs = seriesOf(w, orgId).map(s => def(d, s)?.money.carCost ?? 0);
  return costs.length ? Math.max(...costs) : 4000;
}

export const covers = (c: Contract, year: number) => !c.ended && c.from <= year && c.until >= year;
export const contractsOf = (w: World, orgId: Id, year: number) => Object.values(w.contracts).filter(c => c.orgId === orgId && covers(c, year));
// Questions about thousands of people at once (the hiring page) look their contracts up in a list made
// once. It only holds while `read` runs, and `read` must not change the world.
let lent: { world: World; of: Map<Id, Contract[]>; at: Map<Id, Contract[]> } | null = null;
export function reading<T>(w: World, read: () => T): T {
  if (lent?.world === w) return read();
  const of = new Map<Id, Contract[]>(), at = new Map<Id, Contract[]>(), before = lent;
  const put = (map: typeof of, key: Id, c: Contract) => { const list = map.get(key); if (list) list.push(c); else map.set(key, [c]); };
  for (const c of Object.values(w.contracts)) { put(of, c.personId, c); put(at, c.orgId, c); }
  lent = { world: w, of, at };
  try { return read(); } finally { lent = before; }
}
export const contractsWith = (w: World, personId: Id): Contract[] => lent?.world === w ? lent.of.get(personId) ?? [] : Object.values(w.contracts).filter(c => c.personId === personId);
export const mainDrive = (w: World, personId: Id, year: number) => contractsWith(w, personId).find(c => c.kind === 'driver' && !c.guest && covers(c, year));
export const jobOf = (w: World, personId: Id, year: number) => contractsWith(w, personId).find(c => c.kind === 'staff' && covers(c, year));
export const staffOf = (w: World, orgId: Id, role: Contract['role'], year: number, entryId?: Id) =>
  (lent?.world === w ? lent.at.get(orgId) ?? [] : Object.values(w.contracts)).find(c => c.orgId === orgId && c.kind === 'staff' && c.role === role && covers(c, year) && (!entryId || c.entryId === entryId));
export const skillOf = (w: World, c?: Contract) => c ? w.people[c.personId]?.skill ?? 50 : undefined;

/** One number for how good a driver is this season. */
export function value(p: Person, discipline?: string): number {
  const r = p.ratings;
  const base = 0.55 * r.pace + 0.15 * r.racecraft + 0.15 * r.consistency + 0.15 * r.starts;
  if (!discipline) return base;
  return base - (100 - Math.min(100, p.experience[discipline] ?? 0)) * 0.04;
}
export const age = (w: World, p: Person) => w.date.year - p.born;

/** Take money from a team for something the owner decided, and write it in the books. */
export function charge(w: World, orgId: Id, key: MoneyLine['key'], amount: number, heading?: Heading, year = w.date.year) {
  if (!amount) return;
  w.orgs[orgId].money -= amount;
  st(w).ledger.push({ year, orgId, key, heading, amount: -amount });
}
export const isPlayers = (w: World, org: Org | Id) => w.player.orgIds.includes(typeof org === 'string' ? org : org.id);
