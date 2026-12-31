import { TICK_RATE, type Car, type Race, type RulesPlugin } from 'race-manager-3d-engine';
import { approachStreetCorner, gtBattle } from './passing.ts';
import { driveMixed, mixedRules, type Traffic } from './mixed.ts';

export type ControlMode = 'auto' | 'demo' | 'off';
export function controlMode(params: URLSearchParams): ControlMode {
  const mode = params.get('control') ?? 'auto';
  if (params.getAll('control').length > 1 || !['auto', 'demo', 'off'].includes(mode))
    throw Error('Invalid race control setting');
  return mode as ControlMode;
}

export const flags = ['Green', 'Local yellow elsewhere', 'Local yellow · Slow, no passing',
  'Full-course yellow · 80 km/h', 'Safety car · Form a queue', 'Safety car leaving · Hold position', 'Local yellow ahead · Slow down'] as const;
const green = 0, elsewhere = 1, local = 2, full = 3, safety = 4, restart = 5;
const approaching = 6, pace = 26;
// `born` is when the hazard began. `shown` is set once the marshals wave.
type Zone = { s: number; expires: number; blockedSince?: number; born: number; shown?: boolean };
type Control = {
  zones: Record<number, Zone>; phase: number; until: number; distance: number; leader: number;
  signals: number[];
  // What each driver is shown. Drivers lift for a crash they can see
  // (`signals`) before the marshals wave at it.
  flags: number[];
  // A call that waits for the crash to play out: its level, when it was
  // first wanted and when a car last spun at speed.
  wanted: number; asked: number; moving: number;
  /** Events read so far, to find a huge crash. */
  read?: number;
};
// The flag comes this long after the last car has stopped spinning, and at
// the latest this long after race control first wanted it.
const settle = 1.5 * TICK_RATE, patience = 16 * TICK_RATE;
type Field = Race<Traffic, Control>;

export function inZone(s: number, incident: number, length: number) {
  const to = (incident - s + length) % length;
  return to <= 300 || to >= length - 120;
}

function hazards(race: Field, demo: boolean) {
  const { state, tick, cars } = race;
  const zones = state.zones;
  let blocked = 0, longest = 0;
  const spins: number[] = [];
  // The drill places a stationary marshal zone ahead of the leader.
  if (demo && tick === 30 * TICK_RATE)
    zones[-1] = { s: (cars[state.leader].s + 380) % race.lapLength, expires: 48 * TICK_RATE, born: tick, shown: true };
  // A huge crash always brings out the safety car, once it has played out.
  let huge = false;
  const crashes = race.rules?.bigCrashes;
  if (crashes) for (state.read ??= 0; state.read < race.events.length; state.read++) huge ||= race.events[state.read].type === 'crash';
  const clear = crashes?.clear ?? 20;
  for (const car of cars) {
    if (car.finished) continue;
    if (car.state === 'wreck' || (car.wrecked && race.t - car.restT < clear)) {
      // The wreck, and then the car where it lies until it is taken away.
      if (car.state === 'wreck') state.moving = tick;
      const prev = zones[car.idx];
      zones[car.idx] = { s: car.s, expires: tick + 4 * TICK_RATE, born: prev?.born ?? tick, shown: prev?.shown };
      huge ||= state.phase !== safety;
      continue;
    }
    if (car.state === 'spin' && car.v > 1.5) state.moving = tick;
    if (car.path !== 'main') continue;
    const recovering = car.state === 'spin' || car.state === 'recover';
    if (!recovering && !car.off) continue;
    if (car.state === 'spin' && !car.off) spins.push(car.s);
    const prev = zones[car.idx];
    const stalled = recovering && !car.off && car.v < 8;
    const blockedSince = stalled ? prev?.blockedSince ?? tick : undefined;
    if (blockedSince !== undefined) {
      blocked++;
      longest = Math.max(longest, tick - blockedSince);
    }
    zones[car.idx] = { s: car.s, expires: tick + 4 * TICK_RATE, blockedSince, born: prev?.born ?? tick, shown: prev?.shown };
  }
  // The marshals wave once the crash has played out, like the calls below.
  // Drivers who can see it slow down before that.
  const calm = tick - state.moving >= settle;
  for (const key in zones) {
    const zone = zones[key];
    if (zone.expires <= tick) delete zones[key];
    else if (calm || tick - zone.born >= patience) zone.shown = true;
  }
  if (demo && tick === 90 * TICK_RATE) return safety;
  // Several drivers spinning at one location need a neutralised field
  // even if the wrecks have not yet slowed to a stop.
  const pileup = spins.some((s, i) => spins.some((t, j) => {
    const gap = Math.abs(t - s);
    return j > i && Math.min(gap, race.lapLength - gap) < 150;
  }));
  if (huge || pileup || blocked >= 3 || longest >= 7 * TICK_RATE) return safety;
  if ((demo && tick === 60 * TICK_RATE) || spins.length >= 2 || blocked >= 2 || longest >= 3 * TICK_RATE) return full;
  return green;
}

export function marshal(race: Field, demo: boolean) {
  const { state, cars, tick } = race;
  state.leader = race.order.find(i => !cars[i].finished && cars[i].state === 'drive' && !cars[i].off) ?? race.order[0];
  const lead = cars[state.leader];
  const seen = hazards(race, demo);
  if (seen > state.wanted) {
    if (!state.wanted) state.asked = tick;
    state.wanted = seen;
  }
  // Neutralise once the crash is over, never while cars are still spinning.
  const settled = tick - state.moving >= settle || tick - state.asked >= patience;
  const request = state.wanted && settled ? state.wanted : green;
  if (request) state.wanted = green;
  if (request === safety && state.phase !== safety) {
    state.phase = safety;
    // For the result's list of what happened, and for the screen.
    race.event?.('flag', cars.filter(c => c.state === 'wreck' || c.state === 'spin').map(c => c.idx), undefined, 'safety');
    state.until = tick + 55 * TICK_RATE;
    // Leave braking room even at the end of the Mulsanne straight.
    state.distance = lead.progress + 280;
  } else if (request === full && (state.phase === green || state.phase === restart)) {
    state.phase = full;
    state.until = tick + 20 * TICK_RATE;
  }
  if (seen !== green) state.until = Math.max(state.until, tick + 5 * TICK_RATE);
  if (state.phase !== green && tick >= state.until) {
    if (state.phase === safety) {
      state.phase = restart;
      state.until = tick + 7 * TICK_RATE;
    } else state.phase = green;
  }
  if (state.phase >= safety) state.distance += (state.phase === restart ? 45 : pace) / TICK_RATE;
  const zones = Object.values(state.zones);
  for (const car of cars) {
    let signal = state.phase;
    if (!signal && zones.length) {
      signal = elsewhere;
      for (const zone of zones) {
        if (inZone(car.s, zone.s, race.lapLength)) { signal = local; break; }
        if ((zone.s - car.s + race.lapLength) % race.lapLength <= 620) signal = approaching;
      }
    }
    state.signals[car.idx] = signal;
    let flag = state.phase;
    if (!flag) for (const zone of zones) {
      if (!zone.shown) continue;
      if (inZone(car.s, zone.s, race.lapLength)) { flag = local; break; }
      flag = (zone.s - car.s + race.lapLength) % race.lapLength <= 620 ? approaching : flag || elsewhere;
    }
    state.flags[car.idx] = flag;
    if (signal < local) continue;
    car.ext.blue = 0;
    car.passSide = 0;
    car.passTarget = -1;
    car.defendTimer = 0;
    car.defendCooldown = Math.max(car.defendCooldown, 0.5);
  }
}

// The driver still steers and brakes through the engine. Aim for a gap
// behind the car on the road, even when that car is a lap down.
function limit(race: Field, car: Car, flag: number) {
  const { state } = race;
  let cap = flag === local ? 120 / 3.6 : flag === full ? 80 / 3.6 : 46;
  if (flag === approaching) {
    // Arrive at the yellow zone under control, before reaching slower cars.
    cap = Infinity;
    for (const zone of Object.values(state.zones)) {
      const distance = (zone.s - car.s + race.lapLength) % race.lapLength - 300;
      cap = Math.min(cap, Math.sqrt((120 / 3.6) ** 2 + 20 * Math.max(0, distance)));
    }
  } else if (flag >= safety) {
    const gap = (state.distance - car.s + race.lapLength) % race.lapLength;
    if (flag === restart) cap = pace;
    else cap = Math.min(cap, Math.sqrt(pace * pace + 12 * Math.max(0, gap - 18)));
  }
  for (const other of race.cars) {
    if (other === car || other.finished || other.off || other.path !== 'main' || other.state !== 'drive') continue;
    const gap = (other.s - car.s + race.lapLength) % race.lapLength;
    if (gap > 110 || gap === 0) continue;
    const room = gap - (flag === safety || flag === restart ? 13 : 8);
    const follow = room > 0 ? Math.sqrt(other.v * other.v + 10 * room) : Math.max(0, other.v + room * 0.3);
    cap = Math.min(cap, follow);
  }
  return cap;
}

export function raceControl(mode: ControlMode, track?: string, size?: 20 | 40): RulesPlugin<Traffic, Control> {
  if (mode === 'off') return mixedRules;
  const street = track === 'surfers-paradise';
  const tight = street || track === 'laguna-seca' || track === 'long-beach';
  return {
    ...mixedRules, version: (tight ? '7' : mixedRules.version) + '-' + mode + '-settled',
    // Dense lapping and the heavy braking zones at Le Mans produce more hard
    // rear-quarter hits. Keep the engine's collision severity and angle model.
    knobs: track === 'le-mans' || size === 40 ? { ...mixedRules.knobs, spinChance: 0.1 } : mixedRules.knobs,
    createState: () => ({ zones: {}, phase: green, until: 0, distance: 0, leader: 0, signals: [], flags: [], wanted: green, asked: 0, moving: -settle }),
    beforeTick(race, dt) {
      mixedRules.beforeTick!(race, dt);
      marshal(race, mode === 'demo');
    },
    mayPass: (race, car, other) => race.state.signals[car.idx] < local &&
      race.state.signals[other.idx] < local && mixedRules.mayPass!(race, car, other),
    drive(race, car, target) {
      const flag = race.state.signals[car.idx];
      if (tight) gtBattle(race, car, flag < local, !!car.ext.blue);
      if (flag < local) {
        driveMixed(race, car, target, true);
        if (street) approachStreetCorner(race, car, target, true);
        return;
      }
      if (car.off || car.path !== 'main') return;
      target.v = Math.min(target.v, limit(race, car, flag));
    },
    channels: [...mixedRules.channels!, 'caution', 'paceCar', 'paceLeader'],
    channelValues(race, car) {
      const { state } = race;
      return [...mixedRules.channelValues!(race, car), state.flags[car.idx] ?? green,
        state.phase >= safety ? state.distance : 0, state.leader];
    },
  };
}
