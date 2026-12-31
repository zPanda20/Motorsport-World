// Rivals, and owners who run their own team. The facts are in data/stories.ts; this file works out
// what they mean in a world. Its state, world.modules.stories, only says which person an owner is.
import type { Ctx, Id, Org, Person, World, WorldModule } from './types.ts';
import { addPerson, covers, endContract, seasonOf, signStaff } from './build.ts';
import { familyNames, owners, rivals } from './data/stories.ts';
import { teams as seeds } from './data/teams.ts';

type StoriesState = { owners: Record<string, Id> };
const peek = (world: World): StoriesState => ({ owners: {}, ...world.modules.stories as Partial<StoriesState> | undefined });

/** A team's rivals that are in the world now, with where they are rivals if it isn't everywhere. */
export function rivalsOf(world: World, orgId: Id): { org: Org; family?: string; where?: string }[] {
  return rivals.filter(([a, b]) => a === orgId || b === orgId).flatMap(([a, b, family]) => {
    const org = world.orgs[a === orgId ? b : a];
    return org && !org.folded ? [{ org, ...(family ? { family, where: familyNames[family] } : {}) }] : [];
  });
}
/** Are these two teams rivals in this family of series? Without a family: anywhere. */
export const areRivals = (a: Id, b: Id, family?: string) =>
  rivals.some(([x, y, only]) => (x === a && y === b || x === b && y === a) && (!only || !family || only === family));

/** Who owns a team, where the world knows. A team the player has bought is the player's. */
export function ownerOf(world: World, orgId: Id): Person | undefined {
  const org = world.orgs[orgId], known = peek(world).owners;
  const seed = owners.find(o => o.orgId === orgId && known[o.id]);
  const person = seed && world.people[known[seed.id]];
  return org && !org.folded && org.owner === 'ai' && person && !person.retired ? person : undefined;
}
/** The team this person owns, also while it is closed: it may come back. Owners don't retire, and nobody can hire them away. */
export const ownsTeam = (world: World, personId: Id): Org | undefined => {
  const known = peek(world).owners, seed = owners.find(o => known[o.id] === personId);
  const org = seed && world.orgs[seed.orgId];
  return org?.owner === 'ai' ? org : undefined;
};

/** Which of the people in data/stories.ts this is, whoever owns their team now. */
export const storyOf = (world: World, personId: Id): string | undefined => Object.entries(peek(world).owners).find(([, id]) => id === personId)?.[0];

/** Put every owner in charge of their team: when the team first appears, and again if the job is ever open. */
export function seatOwners(world: World, ctx: Ctx): void {
  const state = (world.modules.stories ??= { owners: {} }) as StoriesState;
  state.owners ??= {};
  const year = seasonOf(world);
  for (const seed of owners) {
    const org = world.orgs[seed.orgId];
    if (!org || org.folded || org.owner !== 'ai') continue;
    let person = world.people[state.owners[seed.id]];
    if (!person) {
      person = addPerson(world, ctx, { age: world.date.year - seed.born, role: 'principal', name: seed.name, code: seed.code, gender: seed.gender });
      person.country = seed.country; person.skill = seed.skill;
      state.owners[seed.id] = person.id;
    }
    if (person.retired) continue;
    const jobs = Object.values(world.contracts).filter(c => c.kind === 'staff' && covers(c, year));
    if (jobs.some(c => c.personId === person.id && c.orgId === org.id)) continue;
    for (const c of jobs) if (c.orgId === org.id && c.role === 'principal') endContract(world, c.id, 'released');
    signStaff(world, ctx, { personId: person.id, orgId: org.id, role: 'principal', years: 3 });
  }
}

/** Careers from before Luke's answers: the team's own country, and its region unless it races in the old one. */
function settleHomes(world: World, ctx: Ctx) {
  for (const id of ['phantom-talon', 'insurgent-motorsport', 'monarch-works']) {
    const org = world.orgs[id], seed = seeds.find(s => s.id === id)!;
    if (!org) continue;
    org.country = seed.country;
    const regional = Object.values(world.entries).some(e => e.orgId === id && ctx.data.series.find(s => s.id === e.seriesId)?.region === org.region);
    if (!regional) org.region = seed.region;
  }
}

export const storiesModule: WorldModule = {
  id: 'stories',
  // New careers have their owners already (core.ts, fillStaff); this is for older saves.
  init(world, ctx) { settleHomes(world, ctx); seatOwners(world, ctx); },
  // Rivals who raced each other at the front, or against the player, make the news.
  seasonEnd(world, _summary, ctx) {
    for (const table of world.standings) {
      const def = ctx.data.series.find(s => s.id === table.seriesId);
      if (!def || def.kind === 'junior') continue;
      const place = (id: Id) => table.teams.findIndex(t => t.id === id) + 1;
      for (const [a, b, only] of rivals) {
        if (only && only !== def.family || !place(a) || !place(b)) continue;
        const [first, second] = place(a) < place(b) ? [a, b] : [b, a];
        const players = [a, b].some(id => world.player.orgIds.includes(id));
        if (place(first) > 5 && !players) continue;
        ctx.news({ type: 'stories/rivals', weight: players || place(first) === 1 && place(second) <= 3 ? 2 : 1, refs: { orgId: first, otherOrgId: second, seriesId: def.id },
          values: { classId: table.classId, first: place(first), second: place(second) } });
      }
    }
  },
};
