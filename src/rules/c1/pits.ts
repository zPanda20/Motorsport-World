import type { Car, Race, RulesPlugin } from 'race-manager-3d-engine';

// Adapted from Parc Fermé rules/openwheel/pits.ts. The C1 test uses a fixed
// service time, independent queue positions and no ghosting around the stalls.
export const PIT_DECIDE = 500;
const LIMIT = 80 / 3.6;
const GAP = 7;
const SERVICE = 2.5;

export type Pit = {
  stops: number;
  lane: number; // seconds from entry to exit, including queue and service
  queue: number;
  service: number;
  hold: number; // additional wait after service for a safe gap
  phase: 0 | 1 | 2 | 3 | 4; // track, inbound, waiting, service, outbound
  arrival: number;
};

export const newPit = (): Pit => ({ stops: 0, lane: 0, queue: 0, service: 0, hold: 0, phase: 0, arrival: 0 });

type PitCar = { pit: Pit; wear: number; stop: number };
type Boxes = { from: number; spacing: number; count: number; side: number };
export type PitState = {
  boxes: number[];
  side: number;
  from: number;
  to: number;
  split: number;
  merge: number;
  entrySide: number;
  exitSide: number;
};

type R = Race<PitCar, PitState>;
type C = Car<PitCar>;

// Spread assignments over the apron so two waiting teammates can fit.
// If teams outnumber physical boxes, share the stalls in grid order.
export function allocateBoxes(teams: string[], data: Boxes) {
  const order = [...new Set(teams)];
  const used = Math.min(order.length, data.count);
  if (!Number.isSafeInteger(data.count) || data.count < 1 || !(data.spacing >= 2 * GAP))
    throw Error('Invalid pit box layout');
  return teams.map(team => {
    const slot = Math.floor((order.indexOf(team) % used) * data.count / used);
    return data.from + slot * data.spacing;
  });
}

// The AI retries a missed feature stop after a spin. A zero plan stays out.
export function scheduledStop(kind: 'heat' | 'race', lap: number, stop: number, laps: number, retry = false) {
  return kind === 'race' && lap > 0 && lap < laps && stop > 0 && (lap === stop || (retry && lap > stop));
}

function waiting(race: R, car: C) {
  const { boxes } = race.state;
  return race.cars.filter(o => o !== car && o.path === 'pit' && race.racing(o) &&
    boxes[o.idx] === boxes[car.idx] && !o.ext.pit.stops &&
    (o.ext.pit.arrival < car.ext.pit.arrival ||
      (o.ext.pit.arrival === car.ext.pit.arrival && o.idx < car.idx))).length;
}

// Keep the exit clear for fast-lane traffic. A car stopping behind this
// box will not drive through it and must not hold up a ready teammate.
function clear(race: R, car: C) {
  return !race.cars.some(o => {
    if (o === car || o.path !== 'pit' || !race.racing(o)) return false;
    const gap = car.s - o.s;
    // Allow enough distance to accelerate to the limit before the gap
    // closes, plus clearance for a car length. Ignore distant slow cars.
    if (gap < -7 || gap > 7 + 1.55 * o.v) return false;
    return o.ext.pit.stops > 0 || race.state.boxes[o.idx] > race.state.boxes[car.idx];
  });
}

export const pitRules = {
  branches: { pit: { decideAt: PIT_DECIDE, lineUpAt: 180, catches: false } },
  createState({ track, setup }) {
    const def = track.def.data;
    const source = def?.pitBoxes as Boxes;
    // Brno has only 11.7 m for release from the last stall. Reserve that
    // stall so even the last assigned crew retains the full clearance.
    const data = source && track.def.id === 'brno' ? { ...source, count: source.count - 1 } : source;
    const limit = def?.pitLimit as { from: number; to: number };
    const pit = track.branch('pit');
    if (!pit || !data || !limit) throw Error('Missing pit lane');
    if (data.from - 38 < limit.from || data.from + (data.count - 1) * data.spacing + 20 > limit.to ||
        limit.to > pit.path.length) throw Error('Not enough room for pit approach and release');
    const split = pit.out.mainS, merge = pit.in.mainS;
    const side = (s: number, at: number) => {
      const [x, z] = pit.path.pointAt(s);
      return Math.sign(track.paths.main.project(x, z, at, 40).lateral) || 1;
    };
    return {
      boxes: allocateBoxes(setup.entries.map(e => e.driver.team), data),
      side: data.side, ...limit, split, merge, entrySide: side(60, split + 60),
      exitSide: side(pit.path.length - 60, merge - 60),
    };
  },
  mayPass: (_, car, other) => car.path === 'main' && other.path === 'main' && car.branch !== 'pit' && other.branch !== 'pit',
  takeBranch: (race, car) => !car.ext.pit.stops &&
    scheduledStop('race', car.lap, car.ext.stop, race.setup.laps, car.entry.calls.feature === true),
  onBranchIn(race, car) {
    car.ext.pit.arrival = race.tick;
    car.ext.pit.phase = 1;
    car.passSide = car.defendTimer = 0;
    race.event('pit-in', [car.idx], car.lap);
  },
  onBranchOut(race, car) {
    car.ext.pit.phase = 0;
    race.event('pit-out', [car.idx], car.ext.pit.lane);
  },
  drive(race, car, target) {
    const { side, boxes, from, to, split, merge, entrySide, exitSide } = race.state;
    if (car.path !== 'pit') {
      if (car.lap === 0 || car.finished) return;
      const toSplit = split - car.s;
      if (car.branch === 'pit') {
        target.v = Math.min(target.v, race.brakingSpeed(car, toSplit + from, LIMIT));
      } else if (toSplit > 0 && toSplit < 300 && target.d * entrySide > -1.5 &&
          race.cars.some(o => o.branch === 'pit' && o.s - car.s > -5 && o.s - car.s < 150)) {
        target.d = -1.5 * entrySide;
        target.follow = false;
      }
      const past = (car.s - merge + 180 + race.lapLength) % race.lapLength - 180;
      if (car.rejoining === 'pit') {
        target.d = exitSide * (race.pathOf(car).width / 2 - 1.6);
        target.follow = false;
      } else if (past < 150 && target.d * exitSide > -1.5 &&
          race.cars.some(o => (o.path === 'pit' && o.s > to) || o.rejoining === 'pit')) {
        target.d = -1.5 * exitSide;
        target.follow = false;
      }
      return;
    }
    if (car.s > to) {
      if (car.s > race.pathOf(car).length - 180) {
        target.d = exitSide * (race.pathOf(car).width / 2 - 1.6);
        target.follow = false;
      }
      return;
    }
    // Reach the limit before the crossing tick, including the car's nose.
    target.v = Math.min(target.v, race.brakingSpeed(car, from - car.s - race.rules.vehicle.length / 2, LIMIT));
    if (car.s < from) return;
    target.follow = false;
    target.d = -0.5 * side;
    if (car.ext.pit.stops) return;
    const dist = boxes[car.idx] - waiting(race, car) * GAP - car.s;
    if (dist < 38) target.d = side;
    target.v = Math.min(target.v, dist <= 0.25 ? 0 : Math.max(1.5, race.brakingSpeed(car, dist)));
  },
  beforeTick(race, dt) {
    for (const car of race.cars) {
      if (car.path !== 'pit' || !race.racing(car)) continue;
      const pit = car.ext.pit;
      pit.lane += dt;
      if (pit.stops) continue;
      const ahead = waiting(race, car);
      const toBox = race.state.boxes[car.idx] - car.s;
      if (ahead && (toBox < ahead * GAP + 1 || (toBox < 38 && car.v < 1))) {
        car.parked = true;
        pit.phase = 2;
        pit.queue += dt;
        continue;
      }
      if (pit.phase === 2) {
        pit.phase = 1;
        car.parked = false;
      }
      if (ahead || toBox > 0.5 || car.v > 0.2) continue;
      car.parked = true;
      if (pit.phase !== 3) {
        pit.phase = 3;
        race.event('pit-stop', [car.idx], SERVICE);
      }
      if (pit.service < SERVICE - 1e-8) {
        pit.service += dt;
        continue;
      }
      if (!clear(race, car)) {
        pit.hold += dt;
        continue;
      }
      pit.stops++;
      pit.phase = 4;
      car.parked = false;
      car.ext.wear = 0;
      race.event('pit-release', [car.idx], pit.queue);
    }
  },
} satisfies Partial<RulesPlugin<PitCar, PitState>>;
