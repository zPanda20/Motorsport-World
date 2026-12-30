// The Triple Crown: Le Mans, the Indy 500 and Monaco, for owners, teams, drivers, engineers and makes.
import type { CalendarEvent, CrownJewel, Id, RaceResult, World, WorldData } from '../types.ts';
import type { CrownRow, CrownView } from './types.ts';
import { peek, st, staffOf } from './state.ts';

const JEWELS: CrownJewel[] = ['le-mans', 'indy-500', 'monaco'];

/** After a crown jewel: note who owned the winning car and who engineered it. The core records the rest. */
export function creditCrown(w: World, event: CalendarEvent, result: RaceResult) {
  if (!event.crown || result.session !== 'race') return;
  const row = result.rows.find(r => r.position === 1 && r.status === 'finished');
  const e = row && w.entries[row.entryId];
  if (!row || !e) return;
  const s = st(w);
  if (s.crowns.some(c => c.eventId === event.id)) return;
  s.crowns.push({ year: event.year, crown: event.crown, eventId: event.id, orgId: e.orgId, entryId: e.id, makeId: e.makeId, driverIds: row.driverIds,
    ownerId: w.orgs[e.orgId]?.owner === 'player' ? w.player.personId : undefined,
    engineerId: staffOf(w, e.orgId, 'engineer', event.year, e.id)?.personId, principalId: staffOf(w, e.orgId, 'principal', event.year)?.personId });
}

export function tripleCrown(w: World, d: WorldData): CrownView {
  const rows = new Map<string, CrownRow>();
  const add = (kind: CrownRow['kind'], id: Id | undefined, name: string | undefined, crown: CrownJewel, year: number) => {
    if (!id) return;
    const key = `${kind}/${id}`;
    const row = rows.get(key) ?? { kind, id, name: name ?? id, won: { 'le-mans': [], 'indy-500': [], monaco: [] }, count: 0, complete: false };
    if (!row.won[crown].includes(year)) row.won[crown].push(year);
    rows.set(key, row);
  };
  const credits = peek(w).crowns, seen = new Set(credits.map(c => c.eventId));
  const makeName = (id: Id) => d.makes.find(m => m.id === id)?.name;
  // Wins from before this module kept its own notes come from the core's history.
  const wins = [...credits, ...w.history.crowns.filter(c => !seen.has(c.eventId)).map(c => ({ ...c, ownerId: undefined, engineerId: undefined, principalId: undefined }))];
  for (const c of wins) {
    add('team', c.orgId, w.orgs[c.orgId]?.name, c.crown, c.year);
    add('make', c.makeId, makeName(c.makeId), c.crown, c.year);
    for (const id of c.driverIds) add('driver', id, w.people[id]?.name, c.crown, c.year);
    add('engineer', c.engineerId, c.engineerId && w.people[c.engineerId]?.name, c.crown, c.year);
    add('owner', c.ownerId, w.player.name, c.crown, c.year);
  }
  for (const r of rows.values()) { r.count = JEWELS.filter(j => r.won[j].length).length; r.complete = r.count === 3; }
  const order = ['owner', 'team', 'driver', 'engineer', 'make'];
  const list = [...rows.values()].sort((a, b) => b.count - a.count || order.indexOf(a.kind) - order.indexOf(b.kind) || a.name.localeCompare(b.name));
  const none: CrownRow = { kind: 'owner', id: w.player.personId, name: w.player.name, won: { 'le-mans': [], 'indy-500': [], monaco: [] }, count: 0, complete: false };
  return { rows: list, player: w.player.mode === 'owner' ? list.find(r => r.kind === 'owner') ?? none : null };
}
