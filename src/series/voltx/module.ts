// VoltX in the world: its own field when the series opens, and the rules its races run under.
// No engine and no fetched content in here: the world loads this file.
import { addEntry, addOrg, addPerson, signDriver } from '../../universe/build.ts';
import type { Ctx, Id, Person, RaceSetup, World, WorldModule } from '../../universe/types.ts';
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
 * The core calls this in the winter before the first season.
 */
function open(world: World, ctx: Ctx): void {
  const first = world.phase === 'winter' ? world.date.year + 1 : world.date.year;
  const people = new Map<string, Person>();
  for (const [id, name, code, country, age, gender, [pace]] of DRIVERS) {
    let person = find(world.people, p => p.externalIds?.voltx === id);
    if (!person) {
      // The world makes the other ratings from talent and age, as for everyone. VoltX's racing was tuned with its own
      // numbers, a few points apart: docs/voltx.md has what the world's numbers do to it.
      person = addPerson(world, ctx, { age: age - (first - world.date.year), country, gender, name, code, ratings: { pace }, externalIds: { voltx: id } });
      person.country = country;
      person.experience[DISCIPLINE] = 50;
    }
    people.set(id, person);
  }

  for (const team of TEAMS) {
    const org = find(world.orgs, o => !o.folded && (o.externalIds?.voltx === team.id || o.name === team.name))
      ?? addOrg(world, ctx, { name: team.name, short: team.short, region: team.region, country: team.country, colours: team.colours, kind: 'factory', makeId: team.makeId, reputation: 60, money: 12000 });
    org.externalIds = { ...org.externalIds, voltx: team.id };
    for (const [number, driver] of team.cars) {
      const entry = addEntry(world, ctx, { orgId: org.id, seriesId: SERIES, classId: CLASS, makeId: team.makeId, status: 'factory', number });
      // The painted liveries are VoltX's own, by team and number.
      entry.liveryId = `voltx/${team.id}-${entry.car}`;
      signDriver(world, ctx, { personId: people.get(driver)!.id, entryId: entry.id, years: 1 + ctx.rng('voltx', 'contract', driver).int(3) });
    }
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
