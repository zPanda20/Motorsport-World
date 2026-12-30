// People: how they are made, how good they are this season, how they age.
import type { Discipline, Person, Ratings, RegionId, Rng, StaffRole, WorldData } from './types.ts';
import { countriesIn, people as pools, weight } from './data/names.ts';
import { rngOf } from './rng.ts';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

export function drawCountry(rng: Rng, region: RegionId): string {
  const list = countriesIn(region).flatMap(c => Array<string>(weight[c] ?? 2).fill(c));
  return rng.pick(list);
}

export type NewPerson = { id: string; year: number; age: number; region?: RegionId; country?: string; role?: StaffRole; talent?: number; gender?: 'f' | 'm' };
export function makePerson(rng: Rng, o: NewPerson, taken: Set<string>): Person {
  const region = o.region ?? rng.pick(['europe', 'europe', 'americas', 'americas', 'asia-pacific'] as const);
  const country = o.country && pools[o.country] ? o.country : drawCountry(rng, region);
  const pool = pools[country];
  const gender = o.gender ?? (rng.next() < 0.22 ? 'f' : 'm');
  let name = '';
  for (let i = 0; i < 40 && (!name || taken.has(name)); i++) name = rng.pick(pool[gender]) + ' ' + rng.pick(pool.last);
  taken.add(name);
  const last = name.split(' ').slice(1).join('').replace(/[^A-Za-zÀ-ÿ]/g, '');
  const role = o.role ?? 'driver';
  // Talent is fixed for life. Most are ordinary; a few are special.
  const talent = Math.round(clamp(o.talent ?? rng.normal(58, 15), 20, 99));
  const person: Person = {
    id: o.id, name, code: last.normalize('NFD').replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase(), born: o.year - o.age, country, gender,
    roles: [role], talent, peak: Math.round(rng.range(26, 31)),
    ratings: { pace: 0, starts: 0, racecraft: 0, consistency: 0, aggression: 0 }, experience: {},
  };
  if (role !== 'driver') person.skill = Math.round(clamp(talent * 0.55 + (o.age - 25) * 0.9 + 25, 30, 97));
  refreshRatings(person, o.year);
  return person;
}

// What talent and age make of a driver this season. Their own quirks come from their id, so they never change.
export function refreshRatings(p: Person, year: number): Ratings {
  const age = year - p.born;
  const quirk = rngOf(0, 'quirk', p.id);
  const young = Math.max(0, p.peak - 5 - age), old = Math.max(0, age - p.peak - 4);
  const lasting = p.injury?.lasting ?? 0;
  const pace = clamp(50 + p.talent * 0.47 - young * 1.1 - old * 1.25 - lasting, 35, 99);
  const seasoned = clamp((age - 17) / 12, 0, 1);
  p.ratings = {
    pace: Math.round(pace),
    starts: Math.round(clamp(60 + p.talent * 0.2 + quirk.range(-8, 12) + seasoned * 6, 40, 97)),
    racecraft: Math.round(clamp(52 + p.talent * 0.25 + seasoned * 14 + quirk.range(-6, 6), 40, 97)),
    consistency: Math.round(clamp(55 + p.talent * 0.18 + seasoned * 16 + quirk.range(-8, 8) - old * 0.5, 40, 97)),
    aggression: Math.round(clamp(72 + quirk.range(-22, 20) - seasoned * 8, 35, 95)),
  };
  if (p.skill !== undefined && p.roles[0] !== 'driver') p.skill = Math.round(clamp(p.skill + (age < 50 ? quirk.range(0.2, 1.2) : -0.6), 30, 97));
  return p.ratings;
}

// Experience in this discipline, counting what carries over from related ones.
export function experienceIn(p: Person, discipline: Discipline, data: WorldData): number {
  let best = 0;
  for (const d of data.disciplines) best = Math.max(best, (p.experience[d.id] ?? 0) * (d.related[discipline] ?? 0));
  return best;
}

// The ratings a driver actually races with: a newcomer to a discipline gives away up to 7 points of pace.
export function asRaced(p: Person, discipline: Discipline, data: WorldData): Ratings {
  const exp = experienceIn(p, discipline, data) / 100;
  const r = p.ratings;
  return { ...r, pace: Math.round((r.pace - (1 - exp) * 7) * 10) / 10, consistency: Math.round(r.consistency - (1 - exp) * 5), racecraft: Math.round(r.racecraft - (1 - exp) * 4) };
}

export function gain(p: Person, discipline: Discipline, amount: number) {
  p.experience[discipline] = Math.round(clamp((p.experience[discipline] ?? 0) + amount, 0, 100) * 10) / 10;
}

// How much a team wants a driver, for a seat in this discipline.
export function valueOf(p: Person, discipline: Discipline, data: WorldData, year: number): number {
  const age = year - p.born;
  return asRaced(p, discipline, data).pace + p.ratings.consistency * 0.15 + (age < 24 ? (24 - age) * 0.5 : 0) - (age > 36 ? (age - 36) * 1.5 : 0);
}
