// Hip checks, after VoltX's rules/street/lean.ts and slides.ts (voltx 48cf448), for heavier cars on wider roads.
// A driver who is alongside leans on the other car until the bodies touch, and one of them comes off worse: the
// other car is pushed off its line, or the push comes back at the one who tried. Often nobody gives way.
//
// Events: `lean` [leaner, other] when it starts; `hip-check` [leaner, other] when the push lands, value the speed they came
// together at (m/s), note 'works', 'backfires' or 'stands'; `lean-over` [leaner, other], value the seconds of touching, note
// 'gained' (it came out ahead of a car it was behind), 'kept' (it held off one that was behind), 'cost' or 'held';
// `slide` [car], value the angle, note 'hit', when a push is hard enough for the tail to step out.
import { dmath, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import type { OpenWheelCar, OpenWheelRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/index.ts';
import { spinRisk } from '../../content/generated/parc-ferme-gen4/rules/openwheel/drivers.ts';

export const HIP = {
  /** Tries a second by an average driver (aggression 75) who is stuck beside a car, and the share of that for one who defends. */
  perSecond: 0.5, defends: 0.35,
  /** Bodies no further apart than this (m), overlapping by at least 1 - `overlap` of a car's length. */
  room: 1.2, overlap: 0.7,
  /** How far into the other car they steer (m), the touching it takes (s), and when they give up (s). */
  by: 0.8, touch: 0.35, longest: 2.5,
  /** After the push: seconds until it counts as over, and until that driver tries again. */
  settle: 5, pause: 8,
  /** Chances that it works, and that it backfires. The rest is a stand-off. A better racer has more of the first. */
  works: 0.62, backfires: 0.24,
  /** What the loser gives up: this share of its speed, about, for `knock` seconds. */
  loss: 0.09, knock: 0.8,
  /** Coming together at `soft` m/s is only a lean; at `hard` it is a blow. */
  soft: 1.7, hard: 3.1,
  /** The tail's angle after a lean and after a blow (rad), and how far the car is carried (m). */
  twitch: 0.07, big: [0.4, 0.65], metres: 1.8, metresHard: 3.4,
  /** The loss of speed comes a moment after the jump. */
  slowsAfter: 0.2,
  /** How often an average driver doesn't catch a big slide, how long after the blow, and how fast it goes round. */
  lost: 0.16, losesAfter: 0.45, spin: [3, 4.5], outward: 3,
  /** No leaning before this long after the start (s). */
  after: 12,
};
export type HipNumbers = typeof HIP;

type Leaning = { car: number; since: number; touch: number; force: number; done: boolean; behind: boolean; place: number };
type Sliding = { dir: number; since: number; from: number; until: number; metres: number; loss: number; tail: number; losesAt: number | null };
export type HipState = { leaning: Leaning | null; slide: Sliding | null; calm: number };
export type HipCar = OpenWheelCar & { hip: HipState };
type R = Race<HipCar, OpenWheelRace>;
type C = Car<HipCar>;

export const newHip = (): HipState => ({ leaning: null, slide: null, calm: 0 });

/** The engine's snap lasts this long. It starts a little way in, so that it shows while the other car is still there. */
const SNAP = 1.5, QUICK = 0.3;
const EDGE = 1.1;
const between = ([a, b]: readonly number[], share: number) => a + (b - a) * share;

const fit = (c: C) => c.path === 'main' && c.state === 'drive' && !c.finished && c.phaseT <= 0 && c.off <= 0 && c.ext.limp === 1 && c.mistakeTimer <= 0;

/** The other car seen from this one: metres ahead and metres to the right. */
export function seenFrom(car: Pick<Car, 'x' | 'z' | 'tx' | 'tz'>, other: Pick<Car, 'x' | 'z'>) {
  const x = other.x - car.x, z = other.z - car.z;
  return { along: x * car.tx + z * car.tz, across: x * -car.tz + z * car.tx };
}

export function hipChecks(H: HipNumbers = HIP) {
  function alongside(race: R, car: C, other: C, room: number) {
    const { length, width } = race.rules.vehicle;
    const { along, across } = seenFrom(car, other);
    const gap = Math.abs(across) - width;
    return Math.abs(along) < length * H.overlap && gap > -0.3 && gap < room;
  }

  /** The nearest car it could lean on. Not a teammate, nor a car with a third one on its other side. */
  function mark(race: R, car: C): C | null {
    if (car.ext.hip.slide || car.ext.battle.left + car.ext.battle.right === 0 || !fit(car) || car.ext.driver.traits.includes('cautious')) return null;
    let best: C | null = null, least = Infinity;
    for (const other of race.cars) {
      if (other === car || other.ext.hip.slide || !fit(other) || other.entry.driver.team === car.entry.driver.team || !alongside(race, car, other, H.room)) continue;
      const { across } = seenFrom(car, other);
      if ((across > 0 ? other.ext.battle.right : other.ext.battle.left) > 0 || Math.abs(across) >= least) continue;
      [best, least] = [other, Math.abs(across)];
    }
    return best;
  }

  const hardness = (force: number) => Math.max(0, Math.min(1, (force - H.soft) / (H.hard - H.soft)));

  /** Pushed off its line: it jumps sideways, the tail steps out, and the driver lifts to catch it, or doesn't. */
  function knock(race: R, car: C, dir: number, force: number) {
    const share = hardness(force), big = share >= 1;
    const lost = big && race.rng() < H.lost * spinRisk(car);
    const angle = big ? between(H.big, race.rng()) : H.twitch + (H.big[0] - H.twitch) * share * share;
    const from = race.t + H.slowsAfter;
    car.ext.hip.slide = { dir, since: race.t, from, until: from + H.knock, metres: H.metres + (H.metresHard - H.metres) * share,
      loss: H.loss * (0.7 + 0.6 * race.rng()), tail: angle, losesAt: lost ? race.t + H.losesAfter : null };
    car.snapT = SNAP - QUICK;
    // The tail goes the way the car is pushed, so the nose points the other way.
    car.snapAngle = dir * angle;
    car.passSide = 0;
    if (big) race.event('slide', [car.idx], angle, 'hit');
  }

  /** Who comes off worse? `side`: +1 if the other car is on the right. */
  function decide(race: R, car: C, other: C, side: number, force: number) {
    const edge = (car.entry.driver.ratings.racecraft - other.entry.driver.ratings.racecraft) / 100;
    const luck = race.rng();
    const works = luck < H.works + edge, backfires = !works && luck > 1 - H.backfires + edge;
    race.event('hip-check', [car.idx, other.idx], force, works ? 'works' : backfires ? 'backfires' : 'stands');
    if (works) knock(race, other, side, force);
    else if (backfires) knock(race, car, -side, force);
  }

  function follow(race: R, car: C, own: Leaning) {
    const other = race.cars[own.car];
    if (!own.done) {
      const { length, width } = race.rules.vehicle;
      const { along, across } = seenFrom(car, other);
      // Each car's own speed across the road: side by side round a bend they point in different directions, and that is no hit.
      own.force = Math.max(own.force, (car.dDot - other.dDot) * Math.sign(across));
      if (Math.abs(across) < width + 0.12 && Math.abs(along) < length) own.touch += 1 / 60;
      const off = !fit(car) || !fit(other);
      if (!off && own.touch >= H.touch) decide(race, car, other, across > 0 ? 1 : -1, own.force);
      if (off || own.touch >= H.touch || race.t - own.since > H.longest || !alongside(race, car, other, H.room + 1)) own.done = true;
      return;
    }
    if (race.t - own.since < H.settle && !car.finished && !other.finished) return;
    const ahead = race.racing(car) && (!race.racing(other) || car.progress > other.progress);
    race.event('lean-over', [car.idx, other.idx], own.touch,
      own.behind && ahead ? 'gained' : !ahead && (!own.behind || race.positionOf(car.idx) > own.place) ? 'cost' : !own.behind && own.touch >= H.touch ? 'kept' : 'held');
    car.ext.hip.leaning = null;
    car.ext.hip.calm = race.t + H.pause;
  }

  return {
    /** In `beforeTick`: tries in progress go on, and drivers who are stuck beside someone may start one. */
    tick(race: R) {
      for (const car of race.cars) {
        const { hip } = car.ext;
        const { slide } = hip;
        if (slide) {
          if (car.state !== 'drive' || car.finished || race.t >= slide.until) hip.slide = null;
          else if (slide.losesAt !== null && race.t >= slide.losesAt) {
            // Round it goes, still moving the way it was pushed.
            hip.slide = null;
            race.startSpin(car, slide.dir * between(H.spin, race.rng()));
            car.vx += -car.tz * slide.dir * H.outward;
            car.vz += car.tx * slide.dir * H.outward;
            race.event('spin', [car.idx], car.lap, 'lean');
          }
        }
        if (hip.leaning) { follow(race, car, hip.leaning); continue; }
        if (race.t < race.startTime + H.after || race.t < hip.calm) continue;
        const other = mark(race, car);
        if (!other) continue;
        // Behind and not getting past by itself, or ahead with a quicker car beside it.
        const behind = other.progress > car.progress;
        if (behind ? car.v > other.v + 1.5 : other.v < car.v) continue;
        if (race.rng() >= H.perSecond * (behind ? 1 : H.defends) * (car.aggr / 75) / 60) continue;
        hip.leaning = { car: other.idx, since: race.t, touch: 0, force: 0, done: false, behind, place: race.positionOf(car.idx) };
        race.event('lean', [car.idx, other.idx], car.lap);
      }
    },
    /** Last in `drive`: steer into the other car, or go where the push sends it. */
    drive(race: R, car: C, target: DriveTarget) {
      const { leaning, slide } = car.ext.hip;
      if (slide && car.path === 'main' && car.state === 'drive') {
        const half = race.pathOf(car).halfAt(car.s);
        const { length, width } = race.rules.vehicle;
        // The tail needs its room too.
        const reach = Math.max(EDGE, dmath.hypot(length / 2, width / 2) * dmath.sin(slide.tail * 0.75 + dmath.atan2(width, length)));
        target.d = slide.dir * Math.min(half - reach, slide.dir * target.d + slide.metres);
        target.d = Math.max(EDGE - half, Math.min(half - EDGE, target.d));
        if (race.t >= slide.from) target.v = Math.min(target.v, car.v) * (1 - slide.loss);
      } else if (leaning && !leaning.done) target.lean = { car: leaning.car, by: H.by };
    },
    /** Are these two leaning on each other? Then their touches are part of the game. */
    between: (a: C, b: C) => (a.ext.hip.leaning?.car === b.idx && !a.ext.hip.leaning.done) || (b.ext.hip.leaning?.car === a.idx && !b.ext.hip.leaning.done),
  };
}
