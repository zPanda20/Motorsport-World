import { driversOf } from '../../universe/api.ts';
import { tripleCrown } from '../../universe/owner/views.ts';
import type { Entry, Id, StaffRole, World, WorldData, WorldDate } from '../../universe/types.ts';
import { crownMini } from './art.ts';
import { html, none, type Html } from './html.ts';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** Week 1 to 52 as the Sunday of that week in a calendar that is the same every year. */
export function dateText(d: WorldDate, withYear = true) {
  const day = new Date(Date.UTC(2001, 0, d.week * 7));
  return day.getUTCDate() + ' ' + months[day.getUTCMonth()] + (withYear ? ' ' + d.year : '');
}

/** Money is kept in thousands. */
export function money(thousands: number) {
  const n = Math.abs(thousands), sign = thousands < 0 ? '−' : '';
  if (n >= 1000) return sign + '$' + (n / 1000).toFixed(n >= 100000 ? 0 : n >= 10000 ? 1 : 2) + 'm';
  return sign + '$' + Math.round(n) + 'k';
}

export function raceTime(ms: number) {
  const s = ms / 1000, h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  const rest = (s % 60).toFixed(3).padStart(6, '0');
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + rest : m + ':' + rest;
}

export const roleNames: Record<StaffRole, string> = {
  driver: 'Driver', principal: 'Team principal', engineer: 'Race engineer', technical: 'Technical boss', scout: 'Scout',
};
export const regionNames = { europe: 'Europe', americas: 'The Americas', 'asia-pacific': 'Africa, Asia and Pacific' };

export const plural = (n: number, one: string, many = one + 's') => n + ' ' + (n === 1 ? one : many);

export const link = (route: string, text: string | Html) => html`<a href="#${route}">${text}</a>`;
/** Everybody who has won all three races of the Triple Crown, worked out again only after another of them was run. */
const crowned = new WeakMap<World, { races: number; ids: Set<Id> }>();
/** The small emblem beside the name of a person or team that has won the Triple Crown. */
export function crownMark(world: World, id: Id): Html {
  const races = world.history.crowns.length;
  let known = crowned.get(world);
  if (known?.races !== races) {
    const ids = tripleCrown(world, { makes: [] as WorldData['makes'] } as WorldData).rows.filter(r => r.complete && r.kind !== 'make').map(r => r.id);
    crowned.set(world, known = { races, ids: new Set(ids) });
  }
  return known.ids.has(id) ? crownMini : none;
}
export function personLink(world: World, id: Id | undefined) {
  const p = id && world.people[id];
  return p ? link('person/' + id, html`${p.name}${crownMark(world, p.id)}`) : html`<span class="quiet">Nobody</span>`;
}
export function teamLink(world: World, id: Id | undefined) {
  const o = id && world.orgs[id];
  if (!o) return html`<span class="quiet">No team</span>`;
  return html`<a href="#team/${id}" class="${o.owner === 'player' ? 'own' : ''}">${chip(o.colours)}${o.name}${crownMark(world, o.id)}</a>`;
}
export const chip = (colours: [string, string]) => {
  const safe = colours.map(c => /^#[0-9a-f]{3,8}$/i.test(c) ? c : '#888');
  return html`<i class="chip" style="background:linear-gradient(115deg,${safe[0]} 55%,${safe[1]} 55%)"></i>`;
};
export const teamsOfPlayer = (world: World) => world.player.orgIds.map(id => world.orgs[id]).filter(Boolean);
/** The number a car races with: in some series it belongs to the driver. */
export const numberOf = ({ world, data }: { world: World; data: WorldData }, e: Entry) =>
  (data.series.find(s => s.id === e.seriesId)?.numberOwner === 'driver' && driversOf(world, e.id)[0]?.number) || e.number;
