// Stock cars on an oval: the wider the row, the looser the cars in it (Luke, January 2027). Two abreast is
// as safe as single file. From the third lane on a tail may step out although there is a car beside it, and
// it carries the car up the track into its neighbour. The outside lanes carry most of the risk. Drivers know:
// they open a fourth or fifth lane only late in the race, when they still need places. A step-out in a wide
// row is also how "the big one" starts.
import type { Car, DriveTarget, Race } from 'race-manager-3d-engine';
import type { StockCar } from '../../content/generated/parc-ferme-gen4/rules/stock/index.ts';
import type { OpenWheelRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/index.ts';

type R = Race<StockCar, OpenWheelRace>;
type C = Car<StockCar>;

export const LANES = {
  /** Step-outs per second in a turn, for the outside car of a row this wide (index: cars in the row). */
  loose: [0, 0, 0, 0.0015, 0.005, 0.014],
  /** The inside car of a row has this share of the outside car's risk. */
  inside: 0.35,
  /** Of those step-outs, the share that ends in a spin, and in a huge crash, by the width of the row. */
  spin: [0, 0, 0, 0.05, 0.08, 0.12],
  crash: [0, 0, 0, 0, 0.007, 0.018],
  /** A step-out: the tail's angle (rad), how long it lasts (s) and how far the car is carried up the track (m). */
  angle: [0.14, 0.3], lasts: 1.5, wide: 1.3,
  /** After one, a car is left alone for this long (s). */
  rest: 6,
  /** Rows a driver will make: always, and with the race's urgency (0 to 1) above these marks. */
  always: 3, fourth: 0.45, fifth: 0.8,
  /** A driver a lane too far out slows by this much (m/s²) to drop back, once the start has settled (s). */
  lift: 1.2, settle: 12,
  /** The race gets urgent from this share of its distance on, and is as urgent as it gets at this one. */
  late: [0.65, 0.92],
  /** Or with this many laps to go. */
  dash: 3,
};
/** A turn of an oval is sharper than this (1/m): Parc Fermé's own mark. */
const TURN = 1 / 700;
/** Cars further apart across the road than this (m) are in different lanes. */
const LANE = 1.3;

type Loose = { looseUntil: number; looseWay: number; looseRest: number };
const sides = new WeakMap<ArrayLike<number>, number>();
/** Which way an oval turns: +1 to the right. */
function insideOf(k: ArrayLike<number>) {
  let side = sides.get(k);
  if (side === undefined) {
    let sum = 0;
    for (let i = 0; i < k.length; i++) sum += k[i]!;
    sides.set(k, side = Math.sign(sum) || 1);
  }
  return side;
}
const own = (car: C) => car.ext.packing as StockCar['packing'] & Partial<Loose>;
const fit = (race: R, c: C) => c.path === 'main' && c.state === 'drive' && !c.finished && race.racing(c) && c.off <= 0 && c.phaseT <= 0;

/** The lanes abreast of `car`: how many with its own, how many of them to its right, and the nearest car on each side. */
export function row(race: R, car: C) {
  const reach = race.rules.vehicle.length * 0.6;
  const offsets: number[] = [];
  let nearRight: C | null = null, nearLeft: C | null = null, dr = Infinity, dl = Infinity;
  for (const o of race.cars) {
    if (o === car || !fit(race, o)) continue;
    const [x, z] = [o.x - car.x, o.z - car.z];
    if (Math.abs(x * car.tx + z * car.tz) > reach) continue;
    const across = z * car.tx - x * car.tz;
    if (Math.abs(across) < LANE || Math.abs(across) > 14) continue;
    offsets.push(across);
    if (across > 0 && across < dr) [dr, nearRight] = [across, o];
    if (across < 0 && -across < dl) [dl, nearLeft] = [-across, o];
  }
  // Two cars nose to tail in the next lane are one lane, not two.
  offsets.sort((a, b) => a - b);
  let right = 0, left = 0, last = -Infinity;
  for (const across of offsets) {
    if (across - last < LANE) continue;
    last = across;
    if (across > 0) right++; else left++;
  }
  return { cars: 1 + right + left, right, left, nearRight, nearLeft };
}

/** How badly this driver needs places now, 0 to 1: late in the race, and not leading it. */
export function urgency(race: R, car: C) {
  const { laps } = race.setup;
  const done = car.progress / (laps * race.lapLength);
  const [from, to] = LANES.late;
  const late = Math.max((done - from) / (to - from), laps - car.progress / race.lapLength <= LANES.dash ? 1 : 0);
  if (race.order[0] === car.idx) return 0;
  // Elbows-out drivers feel it sooner, careful ones later.
  return Math.min(1, Math.max(0, late)) * (0.75 + car.aggr / 200) * (car.ext.driver.traits.includes('cautious') ? 0.8 : 1);
}

/** How many abreast this driver is ready to run now. */
export function lanesFor(race: R, car: C) {
  const u = urgency(race, car);
  if (u >= LANES.fifth) return 5;
  if (u >= LANES.fourth) return 4;
  return LANES.always;
}

/** For `mayPass`: pulling out beside `ahead` makes its row one wider. */
export const mayWiden = (race: R, car: C, ahead: C) => row(race, ahead).cars < lanesFor(race, car);

/** In `drive`, after Parc Fermé's own: the risk of the row, and a loose car on its way up the track. */
export function looseInRow(race: R, car: C, aim: DriveTarget) {
  const mine = own(car);
  if ((mine.looseUntil ?? 0) > race.t) {
    if (car.state !== 'drive') return void (mine.looseUntil = 0);
    const half = race.pathOf(car).halfAt(car.s) - race.rules.vehicle.width / 2 - 0.3;
    const share = Math.sin(Math.PI * (1 - (mine.looseUntil! - race.t) / LANES.lasts));
    aim.d = Math.max(-half, Math.min(half, car.d + mine.looseWay! * LANES.wide * share));
    aim.follow = false;
    aim.v = Math.min(aim.v, car.v - 1 / 60);
    car.passSide = 0;
    return;
  }
  if (!fit(race, car) || car.ext.limp !== 1) return;
  const around = row(race, car);
  const line = race.line(car);
  const bend = line.k[car.i]!;
  // An oval turns one way: k > 0 is a right-hander, and the inside is then the car's right.
  const inside = insideOf(line.k) > 0 ? around.right : around.left;
  // One lane further out than this driver wants to be, for now: breathe, and tuck in behind.
  if (around.cars > LANES.always - 1 && inside + 1 > lanesFor(race, car) && race.t > race.startTime + LANES.settle) {
    aim.v = Math.min(aim.v, car.v - LANES.lift / 60);
    car.passSide = 0;
    car.passTarget = -1;
  }
  if (Math.abs(bend) < TURN || car.snapT > 0 || (mine.looseRest ?? 0) > race.t) return;
  const wide = Math.min(5, around.cars);
  if (LANES.loose[wide] <= 0) return;
  const place = wide > 1 ? inside / (wide - 1) : 0;
  const { tyre, driver } = car.ext;
  const chance = LANES.loose[wide] * (LANES.inside + (1 - LANES.inside) * place) *
    (1 + 0.6 * Math.min(1, tyre.wear)) * (1 + (15 - driver.skills.control) / 15) / 60;
  if (race.rng() >= chance) return;
  mine.looseRest = race.t + LANES.rest;
  const way = Math.sign(bend);
  const [how, fate] = [race.rng(), race.rng()];
  const beside = (bend > 0 ? around.nearLeft : around.nearRight) ?? (bend > 0 ? around.nearRight : around.nearLeft);
  const huge = race.rules.bigCrashes;
  if (huge && car.v >= huge.minSpeed && fate < LANES.crash[wide]) {
    race.event('slide', [car.idx], wide, 'row');
    return race.bigCrash(car, beside, 'contact');
  }
  if (fate < LANES.crash[wide] + LANES.spin[wide]) {
    race.startSpin(car, -way * (3 + how * 2));
    race.event('spin', [car.idx], car.lap, 'row');
    return;
  }
  car.snapT = LANES.lasts;
  car.snapAngle = -way * (LANES.angle[0] + how * (LANES.angle[1] - LANES.angle[0]));
  Object.assign(mine, { looseUntil: race.t + LANES.lasts, looseWay: -way });
  race.event('slide', [car.idx], wide, 'row');
}
