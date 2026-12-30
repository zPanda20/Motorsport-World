// VoltX in the world: its own field when the series opens, and the rules its races run under.
// No engine and no fetched content in here: the world loads this file.
import type { Contract, Ctx, Entry, Id, Org, Person, RaceSetup, World, WorldModule } from '../../universe/types.ts';
import { CLASS, DISCIPLINE, DRIVERS, SERIES, TEAMS } from './field.ts';

/** What a race has switched on. The same shape as VoltX's own `series` and `conditions`. */
export type VoltxRules = {
  series: { attackMode?: boolean; pitBoost?: boolean; carSwap?: boolean };
  conditions: { yellows?: boolean; safetyCar?: boolean; wear?: boolean };
};
/** The series' rules by its rules cycle. Car swaps and pit boost are never on together. Rain comes from the race's weather. */
const BY_CYCLE: Record<Id, VoltxRules['series']> = {
  'voltx-car-swap': { carSwap: true },
  'voltx-attack-mode': { attackMode: true },
};
const CONDITIONS: VoltxRules['conditions'] = { yellows: true, safetyCar: true, wear: true };

const find = <T>(all: Record<Id, T>, test: (item: T) => boolean): T | undefined => Object.values(all).find(test);

/**
 * VoltX's first season: its 12 teams of two cars and its 34 drivers, 10 of them without a seat. A team or a driver the
 * world already has (by VoltX's id, or a team by its name) is the same one, and joins with what it is there.
 */
function open(world: World, ctx: Ctx): void {
  const year = world.date.year;
  const state = world.series[SERIES]!;
  const rng = ctx.rng('voltx', 'field', year);

  const people = new Map<string, Person>();
  for (const [id, name, code, country, age, gender, [pace, starts, racecraft, consistency, aggression]] of DRIVERS) {
    let person = find(world.people, p => p.externalIds?.voltx === id);
    if (!person) {
      person = {
        id: ctx.id('person'), name, code, born: year - age, country, gender, roles: ['driver'],
        // VoltX's drivers are within a few points of each other, and its racing is tuned for that.
        talent: pace, peak: 29, ratings: { pace, starts, racecraft, consistency, aggression },
        experience: { [DISCIPLINE]: 50 }, debut: year, externalIds: { voltx: id },
      };
      world.people[person.id] = person;
    }
    people.set(id, person);
  }

  for (const team of TEAMS) {
    let org = find(world.orgs, o => !o.folded && (o.externalIds?.voltx === team.id || o.name === team.name));
    if (!org) {
      org = {
        id: ctx.id('org'), name: team.name, short: team.short, region: team.region, country: team.country, colours: team.colours,
        kind: 'factory', makeId: team.makeId, owner: 'ai', money: 8000, reputation: 60, founded: year,
      } satisfies Org;
      world.orgs[org.id] = org;
    }
    org.externalIds = { ...org.externalIds, voltx: team.id };

    team.cars.forEach(([number, driver], i) => {
      const entry: Entry = {
        id: ctx.id('entry'), orgId: org.id, seriesId: SERIES, classId: CLASS, car: i + 1, number,
        makeId: team.makeId, modelId: `voltx-${team.chassis}`, status: 'factory', support: 0,
        // The painted liveries are VoltX's own, by team and number.
        liveryId: `voltx/${team.id}-${i + 1}`, since: year, development: 1,
      };
      world.entries[entry.id] = entry;
      state.entryIds.push(entry.id);
      const person = people.get(driver)!;
      const until = year + rng.int(3);
      const contract: Contract = {
        id: ctx.id('contract'), kind: 'driver', personId: person.id, orgId: org.id, role: 'driver', seriesId: SERIES, entryId: entry.id, seat: 1,
        from: year, until, salary: 150 + (person.ratings.pace - 78) * 40, buyout: 300,
      };
      world.contracts[contract.id] = contract;
      world.history.transfers.push({ date: world.date, personId: person.id, role: 'driver', toOrgId: org.id, seriesId: SERIES, kind: 'signed' });
    });
  }
}

/** The switches go into the setup, so a saved race says what it ran under. */
function setup(_world: World, race: RaceSetup): void {
  if (race.seriesId !== SERIES) return;
  race.rules.voltx = { series: BY_CYCLE[race.cycleId] ?? {}, conditions: CONDITIONS } satisfies VoltxRules;
}

export const voltxModule: WorldModule = {
  id: 'voltx',
  seriesOpens(world, seriesId, ctx) {
    if (seriesId !== SERIES) return;
    open(world, ctx);
    return true;
  },
  setup,
};
