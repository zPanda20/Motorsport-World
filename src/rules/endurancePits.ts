// Pit stops for the world's endurance races: fuel and tyres, as often as the length of the race asks.
// The lane, the stalls and the release are those of the C1 feature race (c1/pits.ts), made to serve a car
// more than once. A car is quickest on an empty tank and new tyres: Luke's lap times are for that car.
import { TICK, type Car, type DriveTarget, type Race, type RulesPlugin } from 'race-manager-3d-engine';
import { allocateBoxes, PIT_DECIDE } from './c1/pits.ts';
import { RaceWeather, type WeatherPlan } from '../../content/generated/parc-ferme-gen4/shared/weather.ts';
import { COAST_BURN, ENGINE, ENGINES, OLD_MODE, STYLE, STYLES, coast, CREW_HOLD, crewCall, crewLooks, gapAhead, keenOf, type Engine, type Style } from './strategy.ts';
import { waterGrip, waterWear } from '../../content/generated/parc-ferme-gen4/rules/openwheel/tyres.ts';

const LIMIT = 80 / 3.6;
const GAP = 7;
/** Seconds at the stall: fuel takes the time, tyres are changed with it. */
export const SERVICE = { both: 9, fuel: 6 } as const;
/** How much of a lap a full tank and worn-out tyres cost. */
const FUEL_LOSS = 0.005, WEAR_LOSS = 0.008, CLIFF = 0.03;
/** The team's calls on how the car is driven are in strategy.ts: the driver's style and the engine's mode. The crews of the other cars run balanced on standard. */
export const MODES = ['push', 'balanced', 'save'] as const;
export type Mode = typeof MODES[number];
/** A pit call: in at the next pit entry for fuel and tyres or fuel only, or stay out past the planned stop. */
export const PIT_CALLS = ['both', 'fuel', 'stay'] as const;

/**
 * Rain, with the weather and the tyres' numbers of GP1 and R500 (Parc Fermé's): slicks, intermediates and
 * wets. A crew changes tyres when the forecast for the next two laps says another set is clearly quicker.
 */
export const TYRES = ['slick', 'intermediate', 'wet'] as const;
export type Tyre = typeof TYRES[number];
export type Rain = { plan: WeatherPlan; lapSeconds: number };
const COMPOUND = { slick: 'medium', intermediate: 'intermediate', wet: 'wet' } as const;
/** Grip moves in steps of 2%: the engine works out the line's speeds once for each value. */
const GRIP_STEP = 0.02;
/** Grass loses this share of its grip on soaked ground. */
const GRASS_LOSS = 0.3;
/** Seconds between weather reports, and between a crew's looks at the forecast. */
const REPORT_EVERY = 3;
/** A crew changes tyres for this share of grip, plus up to as much again from car to car, so that they don't all come in together. */
const WORTH = 0.05;
/** Mistakes in a race with rain, per corner on a dry road, and the share that become spins on a wet one. The wetter, the more: the engine's `slip`. */
const MISTAKES = { rate: 0.004, spins: 0.05 };
const gripOn = (tyre: Tyre, water: number) => Math.round(waterGrip(COMPOUND[tyre], water) / GRIP_STEP) * GRIP_STEP;
const bestTyre = (water: number): Tyre => TYRES.reduce((best, tyre) => waterGrip(COMPOUND[tyre], water) > waterGrip(COMPOUND[best], water) ? tyre : best);

export type StopPlan = {
  /** Laps a tank lasts, and a set of tyres before it falls away. */
  tank: number; tyres: number;
  /** The laps on which the crew wants the car in, in order. */
  stops(entry: { entryId: string }, index: number): number[];
};
export type PitExt = {
  base: number; rating: number; style: Style; engine: Engine; rolling: boolean; own: boolean; crewNext: number; fuel: number; wear: number; plan: number[]; stop: number; service: keyof typeof SERVICE;
  /** The tyres on the car, the set the crew has ready, the dry grip of its class, how keen its crew is, and until which lap the team said to stay out. */
  tyre: Tyre; next: Tyre | null; dry: Record<string, number | undefined>; keen: number; hold: number;
  pit: { stops: number; served: boolean; lane: number; queue: number; time: number; hold: number; phase: 0 | 1 | 2 | 3 | 4; arrival: number };
};
type PitState = { rain?: { weather: RaceWeather; report: string; at: number }; pits?: { boxes: number[]; side: number; from: number; to: number; split: number; merge: number; entrySide: number; exitSide: number } };
type R = Race<PitExt, PitState>;
type C = Car<PitExt>;
type Boxes = { from: number; spacing: number; count: number; side: number };

function waiting(race: R, car: C) {
  const { boxes } = race.state.pits!;
  return race.cars.filter(o => o !== car && o.path === 'pit' && race.racing(o) && boxes[o.idx] === boxes[car.idx] && !o.ext.pit.served &&
    (o.ext.pit.arrival < car.ext.pit.arrival || (o.ext.pit.arrival === car.ext.pit.arrival && o.idx < car.idx))).length;
}
// Keep the exit clear for the fast lane. A car that stops behind this stall does not drive through it.
function clear(race: R, car: C) {
  return !race.cars.some(o => {
    if (o === car || o.path !== 'pit' || !race.racing(o)) return false;
    const gap = car.s - o.s;
    if (gap < -7 || gap > 7 + 1.55 * o.v) return false;
    return o.ext.pit.served || race.state.pits!.boxes[o.idx] > race.state.pits!.boxes[car.idx];
  });
}
const nextStop = (car: C) => car.ext.plan.find(lap => lap > car.lap) ?? 0;

/** The same rules with pit stops. Without a usable pit lane on the circuit the race runs without them. */
export function withPits(base: RulesPlugin, plan: StopPlan, rain: Rain | null = null): RulesPlugin {
  const rules = base as unknown as RulesPlugin<PitExt, PitState>;
  const made: Partial<RulesPlugin<PitExt, PitState>> = {
    branches: { pit: { decideAt: PIT_DECIDE, lineUpAt: 180, catches: false } },
    // Only in a race with rain: drivers make mistakes on a wet road, a few of them spin, and tails step out
    // on the way into corners. Dry races keep the rules they had.
    ...(rain ? {
      version: rules.version + '-rain-1',
      knobs: { ...rules.knobs, mistakeRate: MISTAKES.rate, mistakeSpinShare: MISTAKES.spins },
      slip: () => ({ mistakes: 5, spins: 8, wheelspin: 3, drift: { asphalt: 3, grass: 2 }, snaps: 0.15 }),
    } : {}),
    createState(ctx) {
      const state = (rules.createState?.(ctx) ?? {}) as PitState;
      const { track, setup } = ctx;
      if (rain) state.rain = { weather: new RaceWeather(rain.plan, setup.laps, rain.lapSeconds), report: '', at: 0 };
      const def = track.def.data, source = def?.pitBoxes as Boxes | undefined, limit = def?.pitLimit as { from: number; to: number } | undefined;
      const pit = track.branch('pit');
      // Brno has only 11.7 m to leave the last stall, so it stays empty, as in C1.
      const data = source && track.def.id === 'brno' ? { ...source, count: source.count - 1 } : source;
      if (!pit || !data || !limit || data.from - 38 < limit.from || data.from + (data.count - 1) * data.spacing + 20 > limit.to || limit.to > pit.path.length)
        return state;
      const split = pit.out.mainS, merge = pit.in.mainS;
      const side = (s: number, at: number) => {
        const [x, z] = pit.path.pointAt(s);
        return Math.sign(track.paths.main.project(x, z, at, 40).lateral) || 1;
      };
      state.pits = { boxes: allocateBoxes(setup.entries.map(e => e.driver.team), data), side: data.side, ...limit, split, merge,
        entrySide: side(60, split + 60), exitSide: side(pit.path.length - 60, merge - 60) };
      return state;
    },
    setupCar(ctx) {
      const car = rules.setupCar(ctx);
      const stops = plan.stops(ctx.entry as never, ctx.index).filter(lap => lap > 0 && lap < ctx.setup.laps);
      // Every car starts on the tyres for the road as it is.
      const tyre = rain ? bestTyre(rain.plan.water) : 'slick';
      const dry = { ...car.grip }, wet = rain ? gripOn(tyre, rain.plan.water) : 1;
      if (wet !== 1) car.grip = { ...dry, asphalt: (dry.asphalt ?? 1) * wet, grass: (dry.grass ?? 1) * (1 - GRASS_LOSS * rain!.plan.water) };
      return { ...car, ext: { ...car.ext, rating: car.ext.base, style: 'balanced', engine: 'standard', rolling: false, own: false, crewNext: 0, fuel: 1, wear: 0, plan: stops, stop: stops[0] ?? 0, service: 'both',
        tyre, next: null, dry, keen: rain ? WORTH * (1 + ctx.rng()) : 0, hold: 0,
        pit: { stops: 0, served: false, lane: 0, queue: 0, time: 0, hold: 0, phase: 0, arrival: 0 } } };
    },
    mayPass: (race, car, other) => car.path === 'main' && other.path === 'main' && car.branch !== 'pit' && other.branch !== 'pit'
      && (rules.mayPass?.(race, car, other) ?? true),
    takeBranch(race, car) {
      if (!race.state.pits || car.lap <= 0 || car.lap >= race.setup.laps) return false;
      // A missed stop is taken a lap later. A car never starts a lap that its fuel cannot finish.
      return (car.ext.stop > 0 && car.lap >= car.ext.stop) || car.ext.fuel < 1.25 / plan.tank;
    },
    onBranchIn(race, car) {
      Object.assign(car.ext.pit, { arrival: race.tick, phase: 1, served: false, time: 0 });
      car.passSide = car.defendTimer = 0;
      race.event('pit-in', [car.idx], car.lap);
    },
    onBranchOut(race, car) {
      car.ext.pit.phase = 0;
      car.ext.pit.served = false;
      race.event('pit-out', [car.idx], car.ext.pit.lane);
    },
    drive(race, car, target: DriveTarget) {
      rules.drive?.(race, car, target);
      // Lift and coast: off the power before the big braking zones. Not on the first lap, in the pack.
      car.ext.rolling = car.ext.style === 'coast' && car.lap > 1 && !car.finished && car.branch !== 'pit' && coast(race, car, target, TICK);
      const pits = race.state.pits;
      if (!pits) return;
      const { side, boxes, from, to, split, merge, entrySide, exitSide } = pits;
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
      target.v = Math.min(target.v, race.brakingSpeed(car, from - car.s - race.rules.vehicle.length / 2, LIMIT));
      if (car.s < from) return;
      target.follow = false;
      target.d = -0.5 * side;
      if (car.ext.pit.served) return;
      const dist = boxes[car.idx] - waiting(race, car) * GAP - car.s;
      if (dist < 38) target.d = side;
      target.v = Math.min(target.v, dist <= 0.25 ? 0 : Math.max(1.5, race.brakingSpeed(car, dist)));
    },
    beforeTick(race, dt) {
      const wet = race.state.rain, water = wet ? wet.weather.waterAt(race.t) : 0;
      if (wet) {
        const look = race.t >= wet.at;
        const ahead = look ? wet.weather.forecastWater(race.t, 2) : [];
        const coming = look ? (ahead[0] + ahead[1]) / 2 : 0;
        for (const car of race.cars) {
          const e = car.ext, grip = gripOn(e.tyre, water), asphalt = (e.dry.asphalt ?? 1) * grip;
          const grass = (e.dry.grass ?? 1) * (1 - GRASS_LOSS * Math.round(water * 10) / 10);
          if (asphalt !== car.grip.asphalt || grass !== car.grip.grass) race.setGrip(car, { ...e.dry, asphalt, grass });
          // The crew looks at the forecast: is another set clearly better for the next two laps?
          if (!look || !race.state.pits || !race.racing(car) || car.path !== 'main' || car.branch === 'pit' || car.lap <= 0 || car.lap >= race.setup.laps - 2 || car.lap < e.hold) continue;
          const want = bestTyre(coming);
          if (want !== e.tyre && waterGrip(COMPOUND[want], coming) - waterGrip(COMPOUND[e.tyre], coming) > e.keen) {
            e.next = want;
            if (!(e.stop > 0 && car.lap >= e.stop)) { e.stop = car.lap; e.service = 'both'; }
          } else if (e.next && want === e.tyre) e.next = null;
        }
        if (look) {
          wet.at = race.t + REPORT_EVERY;
          const report = JSON.stringify(wet.weather.report(race.t, Math.max(1, ...race.cars.map(c => c.lap))));
          if (report !== wet.report) race.event('weather', [], undefined, wet.report = report);
        }
      }
      for (const car of race.cars) {
        const e = car.ext;
        if (race.racing(car) && car.path === 'main' && car.lap > 0) {
          // The crew's own calls, until the team makes one.
          if (!e.own && crewLooks(race, car, e.crewNext)) {
            const left = race.setup.laps - car.lap + 1 - car.s / race.lapLength;
            const stint = e.stop > 0 ? Math.min(left, Math.max(0, e.stop - car.lap + 1 - car.s / race.lapLength)) : left;
            const call = crewCall({ lapsLeft: left, fuelFor: stint, tyresFor: stint, fuel: e.fuel * plan.tank, wear: e.wear, rate: 1 / plan.tyres, gap: gapAhead(race, car), keen: keenOf(car.idx), now: e });
            if (call.style !== e.style || call.engine !== e.engine) e.crewNext = race.t + CREW_HOLD;
            e.style = call.style; e.engine = call.engine;
          }
          const lap = car.v * dt / race.lapLength;
          e.fuel = Math.max(0, e.fuel - lap * STYLE[e.style].fuel * ENGINE[e.engine].fuel * (e.rolling ? COAST_BURN : 1) / plan.tank);
          e.wear = Math.min(1, e.wear + lap * STYLE[e.style].wear * (wet ? waterWear(COMPOUND[e.tyre], water) : 1) / plan.tyres);
        }
        // Out of fuel the car crawls round to the pits.
        e.base = e.rating * STYLE[e.style].speed * ENGINE[e.engine].speed * (1 - FUEL_LOSS * e.fuel) * (1 - WEAR_LOSS * e.wear - CLIFF * e.wear ** 4) * (e.fuel > 0 ? 1 : 0.6);
      }
      rules.beforeTick?.(race, dt);
      if (!race.state.pits) return;
      for (const car of race.cars) {
        if (car.path !== 'pit' || !race.racing(car)) continue;
        const pit = car.ext.pit;
        pit.lane += dt;
        if (pit.served) continue;
        const ahead = waiting(race, car);
        const toBox = race.state.pits.boxes[car.idx] - car.s;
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
        const service = SERVICE[car.ext.service];
        if (pit.phase !== 3) {
          pit.phase = 3;
          race.event('pit-stop', [car.idx], service);
        }
        if (pit.time < service - 1e-8) {
          pit.time += dt;
          continue;
        }
        if (!clear(race, car)) {
          pit.hold += dt;
          continue;
        }
        pit.stops++;
        pit.served = true;
        pit.phase = 4;
        car.parked = false;
        car.ext.fuel = 1;
        if (car.ext.service === 'both') {
          car.ext.wear = 0;
          // Without a word from the team, the set for the road as it is now.
          if (wet) car.ext.tyre = car.ext.next ?? bestTyre(wet.weather.forecastWater(race.t, 1)[0]);
        }
        car.ext.next = null;
        // A stop for tyres filled the tank too: a planned stop that the car no longer needs is dropped.
        if (wet && car.ext.service === 'both') {
          for (let next = nextStop(car); next; next = nextStop(car)) {
            const then = car.ext.plan.find(lap => lap > next) ?? race.setup.laps;
            if (then - car.lap > plan.tank - 1.5) break;
            car.ext.plan = car.ext.plan.filter(lap => lap !== next);
          }
        }
        car.ext.service = 'both';
        car.ext.stop = nextStop(car);
        race.event('pit-release', [car.idx], pit.queue);
      }
    },
    // The team's calls for its own cars. A call that cannot be followed is refused with the reason.
    command(race, car, command) {
      if (!car) return 'Unknown car';
      if (!(car.entry.calls as { managed?: boolean }).managed) return 'Not your car';
      if (car.finished || car.state === 'retired') return 'The car has finished';
      if (command.type === 'mode' || command.type === 'style') {
        const style = command.type === 'mode' ? OLD_MODE[command.value as string] : STYLES.find(s => s === command.value);
        if (!style) return 'Unknown pace';
        car.ext.style = style;
        car.ext.own = true;
        return true;
      }
      if (command.type === 'engine') {
        if (!ENGINES.includes(command.value as Engine)) return 'Unknown engine mode';
        // Rich or lean a second time goes back to standard: one key each.
        car.ext.engine = car.ext.engine === command.value ? 'standard' : command.value as Engine;
        car.ext.own = true;
        return true;
      }
      const tyre = TYRES.includes(command.value as Tyre) ? command.value as Tyre : null;
      if (tyre && !race.state.rain) return 'Slicks only in a dry race';
      if (command.type !== 'pit' || !(tyre || PIT_CALLS.includes(command.value as typeof PIT_CALLS[number]))) return 'Unknown call';
      if (!race.state.pits) return 'No pit lane here';
      if (car.path === 'pit' || car.branch === 'pit') return 'The car is in the pits';
      if (car.lap <= 0 || car.lap >= race.setup.laps) return 'Too late to stop';
      if (command.value === 'stay') {
        car.ext.stop = car.ext.plan.find(lap => lap > Math.max(car.lap, car.ext.stop)) ?? 0;
        car.ext.service = 'both';
        car.ext.next = null;
        // The crew leaves the tyres alone for two laps.
        car.ext.hold = car.lap + 2;
      } else if (tyre) {
        car.ext.stop = car.lap;
        car.ext.service = 'both';
        car.ext.next = tyre;
      } else {
        car.ext.stop = car.lap;
        car.ext.service = command.value as 'both' | 'fuel';
      }
      return true;
    },
    channels: [...rules.channels ?? [], 'stops', 'fuel', 'wear', 'stop', 'phase', 'mode', 'box', 'tyre', 'water', 'style', 'engine', 'rolling'],
    channelValues: (race, car) => [...rules.channelValues?.(race, car) ?? [], car.ext.pit.stops, car.ext.fuel, car.ext.wear, car.ext.stop, car.ext.pit.phase,
      car.ext.style === 'push' ? 0 : car.ext.style === 'balanced' ? 1 : 2, +(car.ext.stop > 0 && car.lap >= car.ext.stop && car.path !== 'pit'),
      TYRES.indexOf(car.ext.tyre), race.state.rain?.weather.waterAt(race.t) ?? 0,
      STYLES.indexOf(car.ext.style), ENGINES.indexOf(car.ext.engine), +car.ext.rolling],
    result: (_, car) => ({ stops: car.ext.pit.stops, lane: car.ext.pit.lane, queue: car.ext.pit.queue }),
  };
  return { ...rules, ...made } as unknown as RulesPlugin;
}
