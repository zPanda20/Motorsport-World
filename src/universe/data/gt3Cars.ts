// GT3's second generation of cars. GT3 is one long set of rules: each make brings its new car in a year of its own,
// drawn once for every save. A make that is not in this list goes on with the car it has.
import type { CarModelDef, Id, RegionId } from '../types.ts';
import { rngOf, shuffled } from '../rng.ts';

/** The new cars by make. The NSX is one car with two badges, so it arrives for both on the same day. */
const LATE_2010S: Id[][] = [['gt3/porsche-991-gt3'], ['gt3/mercedes-amg-gt3'], ['gt3/lamborghini-huracan-gt3'], ['gt3/audi-r8-2015-gt3'],
  ['gt3/nissan-gtr-nismo-gt3'], ['gt3/emil-frey-jaguar'], ['gt3/cadillac-ats-v-gt3'], ['gt3/honda-nsx', 'gt3/acura-nsx']];
export const NEW_GT3 = new Set(LATE_2010S.flat());
/** The first and last season in which one of them can first race. */
export const LATE_WINDOW = [2015, 2019] as const;

/** Each new car's first season on the grid. At least one car arrives in every year of the window. */
export function drawGt3Cars(seed: number): Record<Id, number> {
  const rng = rngOf(seed, 'gt3-cars', 'late-2010s');
  const [from, to] = LATE_WINDOW, years = Array.from({ length: to - from + 1 }, (_, i) => from + i);
  while (years.length < LATE_2010S.length) years.push(from + rng.int(to - from + 1));
  const drawn = shuffled(years, rng);
  return Object.fromEntries(LATE_2010S.flatMap((ids, i) => ids.map(id => [id, drawn[i]])));
}

/** Teams from the Americas run the NSX as an Acura, everyone else as a Honda. */
export const badgeFor = (classId: Id, makeId: Id, region: RegionId): Id =>
  classId === 'gt3' && (makeId === 'honda' || makeId === 'acura') ? (region === 'americas' ? 'acura' : 'honda') : makeId;
/** A second badge on another make's car: not a make of its own when teams choose. */
export const isTwin = (m: Pick<CarModelDef, 'id'>) => m.id === 'gt3/acura-nsx';
