import { TICK_RATE, type Car, type DriveTarget, type Race, type RulesPlugin } from 'race-manager-3d-engine';
import type { StockCar } from '../../content/generated/parc-ferme-gen4/rules/stock/index.ts';
import type { OpenWheelRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/index.ts';
import { damagedSpeed, damagePace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/damage.ts';
import { driveInPits } from '../../content/generated/parc-ferme-gen4/rules/openwheel/pits.ts';
import { FUEL } from '../../content/generated/parc-ferme-gen4/config/ovals.ts';
import type { StockTrack } from '../race/stockTracks.ts';
import { stockRules } from './stock.ts';

// Full-course cautions for the stock cars. Until the first yellow or tyre
// stop a race is identical to one without them.
export const cautionFlags = ['Green', 'Caution · Field slows down', 'Caution · Pace car leads',
  'Caution · Pit road open', 'One to go · Line up two by two', 'Pace car in · Get ready'] as const;
const green = 0, yellow = 1, pacing = 2, pitting = 3, doubleFile = 4, ready = 5;

/** Metres between car centres in single file and between rows, and from the pace car to the leader. */
const FILE = 10, ROW = 9, LEAD = 22;
/** The crash is over after this long without a spinning car or a new hit (s). Never wait longer than the second. */
const SETTLED = 1.5, LONGEST = 16;
/** A stop for four tyres and fuel (s): at least, spread, and a slow one now and then. */
const SERVICE = { least: 12, spread: 3, fumble: 0.05, lost: 5 };

/** Laps from an overtime restart to the flag, and how often a race can be extended before it ends under yellow. */
const FINISH = 2, ATTEMPTS = 3;

/** What a series can switch on or off. */
export type CautionOptions = {
  /** A caution that would run into the finish adds laps, so that the race ends under green. */
  overtime: boolean;
};

export type Caution = {
  phase: number;
  /** Running count, and when this one started (race time). */
  count: number;
  since: number;
  /** Before the yellow: when the trouble began, when it was last seen to grow, and who is in it. */
  trouble: number;
  /** A huge crash is among the trouble. */
  huge?: boolean;
  lastHit: number;
  involved: number[];
  /** Cars in the order they line up behind the pace car. */
  queue: number[];
  /** The point the line forms behind: the pace car, or at first the leader. Counts like a car's progress. */
  distance: number;
  speed: number;
  /** The pace car on pit road (m along it): waiting for the leader, or after it has pulled off. 0: not there. */
  pit: number;
  /** Close to the finish there is no time for stops. */
  quick: boolean;
  /** Cars that have had their choice of a stop, and the one on its way round to get its lap back. */
  asked: number[];
  freePass: number;
  /** Cautions that added laps, and whether this one did. */
  overtimes: number;
  extended: boolean;
  phaseAt: number;
  restartAt: number;
  /** Row at the last restart, to pull away one after the other. */
  rows: Record<number, number>;
};
export type CautionRace = OpenWheelRace & { caution: Caution };
type Sprint = Race<StockCar, CautionRace>;
type Driver = Car<StockCar>;

const wrap = (s: number, length: number) => ((s % length) + length) % length;
// A wreck is a car in a huge crash: it spins, flies and bounces until it stops.
const troubled = (car: Driver) => car.state === 'spin' || car.state === 'recover' || car.state === 'wreck';

/** Slow enough that a car can stop and still be on the lead lap when it comes out. */
export function paceSpeed(lap: number, pitLane: number, limited: number) {
  const stop = limited / 22.2 + (pitLane - limited) / 38 + SERVICE.least + SERVICE.spread;
  return Math.max(13, Math.min(42, lap / (stop + 18)));
}

/** Double file: the leader low, second beside it. */
export const slot = (place: number, double: boolean) => double
  ? { back: LEAD + Math.floor(place / 2) * ROW, column: place % 2 }
  : { back: LEAD + place * FILE, column: 0 };

/** How keen a crew is on new tyres, 0 to 1. Near the front late in the race track position counts for more. */
export function keenness(wear: number, place: number, laps: number) {
  return Math.max(0, Math.min(0.95, 2.5 * wear + 0.3 * place + 0.02 * Math.min(15, laps) - 0.2));
}

function setPhase(race: Sprint, phase: number, event?: string, cars: number[] = [], value?: number) {
  const { caution } = race.state;
  caution.phase = phase;
  caution.phaseAt = race.t;
  if (event) race.event(event, cars, value);
}

/** Has a crash happened, and has it played out? */
function watch(race: Sprint, road: boolean) {
  const { caution } = race.state;
  const spinning = race.cars.filter(c => race.racing(c) && c.path === 'main' && troubled(c));
  if (caution.trouble < 0) {
    if (!spinning.length) return;
    caution.trouble = caution.lastHit = race.t;
    caution.involved = [];
  }
  for (const { idx } of spinning) if (!caution.involved.includes(idx)) {
    caution.involved.push(idx);
    caution.lastHit = race.t;
  }
  if (spinning.some(c => c.state === 'spin' || c.state === 'wreck')) caution.lastHit = race.t;
  // A huge crash always brings out the yellow, on a road course too.
  if (spinning.some(c => c.state === 'wreck')) caution.huge = true;
  for (let i = race.events.length - 1; i >= 0 && race.t - race.events[i].t < 0.1; i--) {
    const { type, cars } = race.events[i];
    if ((type === 'contact' || type === 'barrier') && cars.some(c => caution.involved.includes(c))) caution.lastHit = race.t;
  }
  const waited = race.t - caution.trouble;
  if (race.t - caution.lastHit < SETTLED && waited < LONGEST) return;
  // On a road course a car that spins alone gets the time to carry on.
  const alone = road && caution.involved.length < 2 && !caution.huge;
  caution.huge = false;
  if (alone && spinning.length && waited < LONGEST) return;
  caution.trouble = -1;
  // On the last lap they race on to the flag.
  const leader = race.cars[race.order[0]];
  if (leader.finished || leader.lap >= race.setup.laps) return;
  const first = race.cars[caution.involved[0]];
  if (alone && race.racing(first) && first.state === 'drive' && first.ext.limp === 1) return;
  throwYellow(race);
}

/** Keep enough laps to race for once it is green again. */
function extend(race: Sprint) {
  const { caution } = race.state;
  const laps = Math.max(...race.cars.filter(c => race.racing(c)).map(c => c.lap)) + FINISH;
  if (laps <= race.setup.laps || (!caution.extended && caution.overtimes >= ATTEMPTS)) return;
  if (!caution.extended) caution.overtimes++;
  caution.extended = true;
  const more = laps - race.setup.laps;
  // The setup belongs to the caller, so this race gets one of its own.
  (race as { setup: Sprint['setup'] }).setup = { ...race.setup, laps };
  // Nobody runs dry because of the extra laps.
  for (const car of race.cars) if (car.ext.fuel !== null) car.ext.fuel = Math.min(FUEL.tank, car.ext.fuel + more);
  race.event('overtime', [], laps);
}

function throwYellow(race: Sprint) {
  const { caution } = race.state;
  const lead = race.order.map(i => race.cars[i]).find(c => race.racing(c) && c.path === 'main' && c.state === 'drive' && c.ext.limp === 1);
  if (!lead) return;
  const behind = (c: Driver) => wrap(lead.progress - c.progress, race.lapLength);
  Object.assign(caution, {
    count: caution.count + 1, since: race.t, distance: lead.progress + LEAD, speed: lead.v, pit: 0,
    quick: race.setup.laps - lead.lap <= 5, asked: [], freePass: -1, rows: {}, extended: false,
    queue: race.cars.filter(c => race.racing(c) && c.path === 'main' && c.state === 'drive')
      .sort((a, b) => behind(a) - behind(b) || a.idx - b.idx).map(c => c.idx),
  });
  setPhase(race, yellow, 'caution', caution.involved, caution.count);
}

/** How far a car is behind the head of the line on the road (m). Negative: it got ahead without being a lap down. */
function behindHead(race: Sprint, car: Driver) {
  const back = race.state.caution.distance - car.progress;
  return back < 0 ? back : back % race.lapLength;
}

function lineUp(race: Sprint) {
  const { caution, pits } = race.state;
  const waiting = (car: Driver) => race.racing(car) && car.state === 'drive' &&
    (car.path === 'main' || (car.path === 'pit' && !!pits && car.s > pits.to));
  caution.queue = caution.queue.filter(i => waiting(race.cars[i]));
  // Out of the pits, or going again after the crash: to the back.
  for (const i of race.order) if (waiting(race.cars[i]) && !caution.queue.includes(i)) caution.queue.push(i);
}

/** In place, give or take `room` metres. Limping cars get there when they can. */
const settled = (race: Sprint, room: number, crashed: boolean) => {
  const { caution } = race.state;
  return caution.queue.every((i, place) => {
    const car = race.cars[i];
    return car.ext.limp < 1 || (!crashed && caution.involved.includes(i)) || Math.abs(behindHead(race, car) - slot(place, caution.phase >= doubleFile).back) < room;
  });
};

function giveFreePass(race: Sprint) {
  const { caution } = race.state;
  const lead = race.cars[caution.queue[0]];
  // The first car a lap down gets it back, unless it was in the crash.
  const lucky = race.order.map(i => race.cars[i]).find(c => caution.queue.includes(c.idx) &&
    lead.progress - c.progress >= race.lapLength && !caution.involved.includes(c.idx) && c.ext.limp === 1);
  if (!lucky) return;
  caution.freePass = lucky.idx;
  race.event('free-pass', [lucky.idx], lucky.lap);
}

function control(race: Sprint, dt: number, pace: number, road: boolean, wait: number, overtime: boolean) {
  const { caution, pits } = race.state;
  if (caution.phase === green) return watch(race, road);
  lineUp(race);
  const { queue } = caution;
  const lap = race.lapLength;
  const lead = race.cars[queue[0]];
  if (!lead) return;
  if (overtime) extend(race);
  const head = wrap(caution.distance, lap);
  if (caution.phase === yellow) {
    caution.distance = lead.progress + LEAD;
    caution.speed = lead.v;
    // The pace car waits at the end of pit road and picks up the leader there.
    const out = pits ? pits.merge : 0;
    const gap = wrap(out - lead.s, lap);
    const lane = race.track.paths.pit;
    if (lane && !caution.pit) caution.pit = wait;
    // It rolls out so that it reaches the track as the leader comes by.
    const eta = (gap - 165) / Math.max(5, lead.v);
    if (lane && eta > 0 && eta < 8 && race.t - caution.since + eta > 5.5) caution.pit += Math.min(25 * dt, (lane.length - caution.pit) * Math.min(1, dt / Math.max(dt, eta)));
    if (race.t - caution.since > 5 && gap > 110 && gap < 170) {
      caution.distance = lead.progress + gap;
      caution.speed = pace * 0.6;
      caution.pit = 0;
      setPhase(race, pacing, 'pace-car', [lead.idx]);
    }
    return;
  }
  caution.speed += Math.max(-2 * dt, Math.min(2 * dt, pace - caution.speed));
  caution.distance += caution.speed * dt;
  const last = lead.lap >= race.setup.laps;
  const waited = (race.t - caution.phaseAt) * pace / lap;
  if (caution.freePass >= 0 && behindHead(race, race.cars[caution.freePass]) > lap / 2) caution.freePass = -1;
  if (caution.phase === pacing && (waited > 2 || settled(race, 60, false))) {
    const toPits = pits ? wrap(pits.split - lead.s, lap) : Infinity;
    if (caution.quick || !pits) {
      if (last || lead.lap >= race.setup.laps) return;
      giveFreePass(race);
      return formUp(race);
    }
    // Leader and field reach the entry in one go.
    if (toPits < 150 && toPits > 110 && !last) {
      setPhase(race, pitting, 'pits-open', [lead.idx]);
      giveFreePass(race);
      for (const car of race.cars) delete car.branchDecided.pit;
    }
  } else if (caution.phase === pitting) {
    const busy = race.cars.some(c => race.racing(c) && (c.path === 'pit' || (c.branch === 'pit' && c.branchLap === c.lap)));
    if (waited > 0.3 && !busy && caution.freePass < 0 && (waited > 3 || settled(race, lap * 0.6, true))) formUp(race);
  } else if (caution.phase === doubleFile) {
    if (last) return;
    const off = pits ? pits.split : lap - 400;
    const clear = !race.cars.some(c => race.racing(c) && c.path === 'main' && troubled(c));
    // The pace car leaves by the pit entry once every row is in place.
    if (clear && (waited > 1.2 || settled(race, 7, true)) && caution.freePass < 0 && wrap(head - off, lap) < 3) {
      caution.pit = 0.1;
      setPhase(race, ready, 'pace-car-in', [lead.idx]);
    }
  } else if (caution.phase === ready) {
    caution.pit += Math.min(22, caution.speed + 4) * dt;
    const toLine = wrap(-lead.s, lap);
    if (toLine < 75 || toLine > lap - 50) {
      caution.rows = Object.fromEntries(queue.map((i, place) => [i, Math.floor(place / 2)]));
      caution.restartAt = race.t;
      setPhase(race, green, 'restart', [lead.idx], caution.count);
    }
  }
}

/** Cars on the lead lap in front, lapped cars behind them, two by two. */
function formUp(race: Sprint) {
  const { caution } = race.state;
  const down = (i: number) => Math.max(0, Math.floor((caution.distance - race.cars[i].progress) / race.lapLength));
  const place = new Map(caution.queue.map((i, n) => [i, n]));
  caution.queue.sort((a, b) => down(a) - down(b) || place.get(a)! - place.get(b)!);
  setPhase(race, doubleFile, 'one-to-go', [caution.queue[0]]);
}

/** Behind the pace car, every driver steers for a place in the line. */
function follow(race: Sprint, car: Driver, aim: DriveTarget, inside: number, pace: number) {
  const { caution, pits } = race.state;
  const free = damagedSpeed(car, aim.v, race.rules.vehicle.maxSpeed) * Math.max(0.5, car.ext.limp);
  const half = race.pathOf(car).halfAt(car.s) - 1.2;
  const place = caution.queue.indexOf(car.idx);
  const low = inside * Math.min(half, 3.9), inner = inside * 1.1, outer = -inside * 1.6;
  let v = pace;
  if (place >= 0) {
    const { back, column } = slot(place, caution.phase >= doubleFile);
    const error = behindHead(race, car) - back;
    const quickest = Math.min(free * 0.92, 75);
    if (car.idx === caution.freePass) {
      // Past everyone, down low, and round to the back of the line.
      v = quickest;
      aim.d = low;
    } else {
      v = error > 0 ? Math.min(quickest, caution.speed + 0.4 * error, Math.sqrt(caution.speed ** 2 + 5 * error))
        : Math.max(caution.speed * 0.45, caution.speed + 0.35 * error);
      // Drop back out of the line on the inside.
      aim.d = error < -7 ? low : column ? outer : inner;
    }
    if (caution.phase === yellow && place === 0) v = Math.min(free * 0.7, Math.max(pace * 1.5, 18));
    aim.follow = false;
  }
  if (car.path === 'main') {
    // Ease off. The field arrives at racing speed, bumper to bumper.
    v = Math.max(v, car.v - (caution.phase === yellow ? 5 : 7) / TICK_RATE);
    for (const other of race.cars) {
      if (other === car || !race.racing(other) || other.path !== 'main') continue;
      const gap = wrap(other.s - car.s, race.lapLength);
      if (gap > 160 || gap === 0) continue;
      if (troubled(other)) {
        // Creep past the wreck.
        v = Math.min(v, Math.sqrt(16 ** 2 + 8 * Math.max(0, gap - 25)));
        continue;
      }
      if (Math.abs(other.d - car.d) > 2.05) continue;
      const room = gap - race.rules.vehicle.length - 1.8;
      v = Math.min(v, room > 0 ? Math.sqrt(other.v ** 2 + 6 * room) : Math.max(0, other.v + 0.8 * room));
    }
  }
  aim.v = Math.min(free, v);
  if (pits && car.branch === 'pit' && car.branchLap === car.lap && car.path === 'main') aim.d = pits.entrySide * Math.min(half, 3.4);
  driveInPits(race, car, aim);
}

export function cautionRules(track: StockTrack, { overtime }: CautionOptions = { overtime: false }): RulesPlugin<StockCar, CautionRace> {
  const base = stockRules(track) as unknown as RulesPlugin<StockCar, CautionRace> & { tuning: unknown };
  const road = !track.endsWith('-oval');
  let known: { inside: number; pace: number; wait: number } | undefined;
  // Only depends on the track, so it can be shared between races.
  const layout = (race: Sprint) => {
    if (known) return known;
    const { pits } = race.state;
    let turn = 0;
    for (const k of race.track.paths.main.ks) turn += k;
    const lane = race.track.paths.pit;
    // The pace car waits at the last place on pit road that is clear of the track.
    let wait = lane ? lane.length - 15 : 0;
    const { main } = race.track.paths;
    const beside = (s: number) => {
      const at = lane!.sample(s);
      const near = pits!.merge - (lane!.length - s);
      let least = Infinity;
      for (let ds = -60; ds <= 60; ds += 4) {
        const p = main.sample(wrap(near + ds, race.lapLength));
        least = Math.min(least, Math.hypot(p.x - at.x, p.z - at.z) - main.halfAt(wrap(near + ds, race.lapLength)));
      }
      return least;
    };
    while (lane && pits && wait > pits.to && beside(wait) < 3) wait -= 5;
    return known = { wait, inside: pits?.entrySide ?? (Math.sign(turn) || 1),
      // The whole line has to keep up through the tightest corner of a road course.
      pace: road ? 23 : pits && lane ? paceSpeed(race.lapLength, lane.length, pits.to - pits.from) : 28 };
  };
  return {
    ...base, version: base.version + '-caution-1' + (overtime ? '-overtime' : ''),
    channels: [...base.channels!, 'caution', 'paceCar', 'paceLeader', 'pacePit'],
    channelValues(race, car) {
      const { caution } = race.state;
      return [...base.channelValues!(race, car), caution.phase,
        caution.phase >= pacing && caution.phase < ready ? caution.distance : 0, caution.queue[0] ?? race.order[0], caution.pit];
    },
    createState(ctx) {
      const state = base.createState!(ctx);
      if (state.pits) {
        // Everybody stops at once, so each car needs a box of its own.
        const { from, spacing } = ctx.track.def.data!.pitBoxes as { from: number; spacing: number };
        state.pits.boxes = Object.fromEntries(ctx.setup.entries.map(({ driver }, i) => [driver.team, from + i * spacing / 2]));
      }
      state.caution = { phase: green, count: 0, since: 0, trouble: -1, lastHit: 0, involved: [], queue: [], distance: 0, speed: 0,
        pit: 0, quick: false, asked: [], freePass: -1, overtimes: 0, extended: false, phaseAt: 0, restartAt: -99, rows: {} };
      return state;
    },
    beforeTick(race, dt) {
      const { caution } = race.state;
      const stops = race.cars.map(c => c.ext.pit.work);
      const fuel = race.cars.map(c => c.ext.fuel);
      const before = race.events.length;
      base.beforeTick!(race, dt);
      for (const car of race.cars) {
        const { pit } = car.ext;
        if (stops[car.idx] !== null || pit.work === null) continue;
        pit.work = Math.max(pit.work, SERVICE.least + race.rng() * SERVICE.spread + (race.rng() < SERVICE.fumble ? SERVICE.lost : 0));
        const stop = race.events.slice(before).find(e => e.type === 'pit-stop' && e.cars[0] === car.idx);
        if (stop) stop.value = pit.work;
      }
      control(race, dt, layout(race).pace, road, layout(race).wait, overtime);
      if (caution.phase === green) return;
      for (const car of race.cars) {
        // Cruising takes about half the fuel.
        const used = fuel[car.idx], left = car.ext.fuel;
        if (used !== null && left !== null && left < used) car.ext.fuel = left + (used - left) / 2;
        car.ext.packing.leanOn = -1;
        car.ext.high = -1;
        if (car.state !== 'drive') continue;
        car.mistakeTimer = car.mistakeWide = car.snapT = car.defendTimer = 0;
        if (car.passSide && race.cars[car.passTarget]?.state === 'drive') {
          car.passSide = 0;
          car.passTarget = -1;
        }
      }
    },
    mayPass: (race, car, other) => race.state.caution.phase === green && race.t - race.state.caution.restartAt > 3 && base.mayPass!(race, car, other),
    takeBranch(race, car, branch) {
      const { caution } = race.state;
      if (caution.phase === green) return base.takeBranch!(race, car, branch);
      if (car.ext.limp < 1) return base.takeBranch!(race, car, branch);
      if (caution.phase !== pitting || caution.asked.includes(car.idx) || car.idx === caution.freePass) return false;
      caution.asked.push(car.idx);
      const laps = race.setup.laps - car.lap;
      const hurt = damagePace(car) < 0.996;
      if (!hurt && race.rng() >= keenness(car.ext.tyre.wear, race.positionOf(car.idx) / race.cars.length, laps)) return false;
      car.ext.pit.plan = { lap: car.lap, tyre: car.ext.tyre.compound, called: true };
      return true;
    },
    drive(race, car, aim) {
      const { caution } = race.state;
      const { inside, pace } = layout(race);
      if (caution.phase !== green && !car.finished) return follow(race, car, aim, inside, pace);
      base.drive!(race, car, aim);
      // Away one row after the other, in two lanes up to the line.
      const since = race.t - caution.restartAt;
      const row = caution.rows[car.idx];
      if (since > 3 || row === undefined || car.path !== 'main') return;
      if (since < 0.15 + row * 0.13) aim.v = Math.min(aim.v, Math.max(pace, car.v));
      aim.d = car.d;
      aim.follow = false;
    },
  };
}
