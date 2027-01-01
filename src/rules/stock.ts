import { rolls } from './rolling.ts';
import { looseInRow, mayWiden } from './lanes.ts';
import type { Car, Race, DriveTarget } from 'race-manager-3d-engine';
import { stockCar, type StockCar } from '../../content/generated/parc-ferme-gen4/rules/stock/index.ts';
import type { OpenWheelRace } from '../../content/generated/parc-ferme-gen4/rules/openwheel/index.ts';
import type { StockTrack } from '../race/stockTracks.ts';

type Sprint = Race<StockCar, OpenWheelRace>;
type Driver = Car<StockCar>;
type Move = { pusher: boolean; until: number; cooldown: number; shift: number; pair: number; action: number };
const move = (car: Driver) => car.ext.packing as StockCar['packing'] & Move;
const racing = (c: Driver) => !c.finished && c.path === 'main' && c.state === 'drive' &&
  c.off <= 0 && c.phaseT <= 0 && c.ext.limp === 1 && c.mistakeTimer <= 0 && c.snapT <= 0;

function clear(race: Sprint, car: Driver, side: number) {
  if (race.pathOf(car).halfAt(car.s) - car.d * side < 3.5) return false;
  return !race.cars.some(other => {
    if (other === car || other.path !== 'main' || !race.racing(other)) return false;
    const delta = Math.abs(other.s - car.s);
    const offset = (other.d - car.d) * side;
    return offset > 0.8 && offset < 4.6 && Math.min(delta, race.lapLength - delta) < 9;
  });
}

// Close the last metre under power. Rapier must register a real rear impact
// before the two get any advantage. Back out of offset or high-speed hits.
function closeUp(race: Sprint, car: Driver, aim: DriveTarget, plate: boolean) {
  if (race.t < 11 || car.v < (plate ? 76 : 44) || move(car).cooldown > race.t || !racing(car)) return;
  const line = race.line(car);
  if (plate ? (Math.abs(line.k[car.i]) > 0.002 || car.ext.overtaking.tow < 0.04)
    : Math.abs(line.k[line.path.indexAt(car.s + 30)]) < 0.005) return;
  for (const other of race.cars) {
    if (other === car || !racing(other) || Math.abs(other.d - car.d) > 0.53) continue;
    const gap = (other.s - car.s + race.lapLength) % race.lapLength - race.rules.vehicle.length;
    if (gap < -0.2 || gap > (plate ? 1.45 : 2.6) || other.v - car.v > 0.6 ||
        car.v - other.v > 2.8 || move(other).cooldown > race.t || Math.abs(other.dDot - car.dDot) > 1.4) continue;
    if (!plate && !clear(race, other, 1)) return;
    if (plate && (Math.abs(aim.d - car.d) > 1.6 || other.v > 89)) return;
    aim.v = Math.max(aim.v, Math.min(car.v + 1, other.v + (plate ? 0.8 : 1.6)));
    aim.follow = false;
    aim.d = other.d;
    return;
  }
}

// Rear impacts rotate a car more easily when the tyres are already
// carrying cornering load. A gentle, centred straight push has no extra
// spin roll. Violent hits and side contact retain Parc Fermé's damage rules.
export function bumpRisk(closing: number, offset: number, curvature: number, lateral: number) {
  if (closing <= 0 || closing > 3.5 || Math.abs(offset) > 1.5) return 0;
  const corner = Math.min(1, Math.max(0, (Math.abs(curvature) - 0.0016) / 0.0016));
  const offCentre = Math.max(0, Math.abs(offset) - 0.38);
  const moving = Math.min(1, Math.abs(lateral) / 2);
  const blow = Math.min(1.6, closing + 0.08);
  return Math.min(0.42, blow * (0.08 * offCentre + corner * (0.035 + 0.09 * moving + 0.07 * offCentre)));
}

export function stockRules(track: StockTrack): typeof stockCar {
  const plate = track === 'daytona-oval' || track === 'talladega-oval';
  const bristol = track === 'bristol-oval';
  const road = track === 'watkins-glen-short';
  const { surfaces, tuning, knobs, vehicle } = stockCar;
  return rolls({
    ...stockCar, version: 'gen4-1',
    vehicle: { ...vehicle, followGap: plate ? -5.8 : vehicle.followGap },
    knobs: { ...knobs, failureRate: 0, stallChance: 0, jumpStartChance: 0 },
    surfaces: { ...surfaces, asphalt: { ...surfaces.asphalt,
      grip: bristol ? 1.4 : road ? 1.3 : 1.2, brake: bristol || road ? 11 : 10 } },
    tuning: { ...tuning,
      ovalGrip: { ...tuning.ovalGrip, most: bristol ? 25 : tuning.ovalGrip.most },
      spacing: { ...tuning.spacing, tail: plate || bristol ? 0.02 : tuning.spacing.tail },
      slipstream: { ...tuning.slipstream, fade: plate ? 3.2 : tuning.slipstream.fade },
    },
    channels: [...stockCar.channels!, 'draft', 'pushPair'],
    channelValues(race, car) {
      return [...stockCar.channelValues!(race, car), car.ext.overtaking.tow,
        move(car).until > race.t ? move(car).action : 0];
    },
    createState(ctx) {
      const state = stockCar.createState!(ctx);
      if (state.pits) state.pits.required = 0;
      return state;
    },
    setupCar(ctx) {
      // Dry sprint on one set, with fuel for the whole run. Damage stops remain available.
      const setup = stockCar.setupCar({ ...ctx, entry: { ...ctx.entry, calls: { start: 'medium', stops: [] } } });
      const { ext } = setup;
      ext.wearing *= 0.26;
      Object.assign(ext.packing, { pusher: false, until: 0, cooldown: 0, shift: 0, pair: -1, action: 0 });
      return setup;
    },
    drive(race, car, aim) {
      stockCar.drive!(race, car, aim);
      if (!road) looseInRow(race, car, aim);
      if (!plate && !bristol) return;
      const own = move(car);
      if (own.until <= race.t) return closeUp(race, car, aim, plate);
      const other = race.cars[own.pair];
      if (!racing(car) || !racing(other)) {
        own.until = move(other).until = 0;
        return;
      }
      if (own.action < 0) {
        aim.d = own.shift;
        aim.follow = false;
        car.passSide = car.defendTimer = 0;
        // The rear steps out. The driver catches it up the banking
        // and has to wait for the car to settle before getting on the gas.
        if (!own.pusher && car.d - other.d > 1.45 && own.until - race.t > 0.4)
          aim.v = Math.min(aim.v, car.v - 1.5 / 60);
      } else if (Math.abs(other.d - car.d) > 0.75 || Math.abs(other.v - car.v) > 2 ||
          Math.abs(race.line(car).k[car.i]) >= 0.002 || (other.x - car.x) ** 2 + (other.z - car.z) ** 2 > 5.32 ** 2) {
        own.until = move(other).until = 0;
      } else {
        // Transfer some of the pusher's excess power to the leader. The
        // engine computes drag from pace. PF restores it before every tick.
        const push = Math.min(0.045, (own.pusher ? car : other).ext.overtaking.tow * 0.4);
        if (!own.pusher) car.pace.asphalt = Math.max(car.pace.asphalt, car.ext.overtaking.pace.asphalt * (1 + push));
        if (aim.v > car.v - 1 && push > 0) aim.v = Math.max(aim.v, Math.min(89, other.v + 0.55));
      }
    },
    mayPass: (race, car, other) => stockCar.mayPass!(race, car, other) && (road || mayWiden(race, car, other)),
    onContact(race, impact) {
      // A broadside collision with a spinning car is much harder to catch
      // than ordinary door rubbing. Only actual secondary hits can propagate.
      const { hitter, victim } = impact;
      const wreck = hitter.state === 'spin' ? hitter : victim.state === 'spin' ? victim : null;
      const before = race.events.length;
      stockCar.onContact!(race, impact);
      if (plate && wreck) {
        // Use PF's pre-impact speed normal to the contact patch. Centre-to-
        // centre closing speed misses a sliding car sweeping across a lane.
        const hit = race.events[before];
        if (hit?.type !== 'contact' || !hit.value) return;
        const struck = hitter === wreck ? victim : hitter;
        if (struck.state === 'drive' && race.racing(struck) && struck.v > 32 &&
            race.rng() < Math.min(0.85, (hit.value - 3) / 13)) {
          race.startSpin(struck, (impact.across < 0 ? 1 : -1) * (3 + race.rng() * 2));
          race.event('spin', [struck.idx, wreck.idx], struck.lap, 'secondary');
        }
        return;
      }
      if ((!bristol && !plate) || impact.kind !== 'rear' || race.t < 11) return;
      const { hitter: rear, victim: front, closing, across } = impact;
      if (!racing(rear) || !racing(front)) return;
      // Even an established pair can go wrong. Only spin the car hit. Every
      // subsequent impact must come from a car actually encountering the wreck.
      if (plate && Math.min(rear.v, front.v) > 72) {
        const bend = race.line(front).k[front.i];
        const risk = bumpRisk(closing, across, bend, rear.dDot - front.dDot);
        if (risk > 0 && race.rng() < risk) {
          const side = Math.sign(across) || Math.sign(bend) || 1;
          move(front).until = move(rear).until = 0;
          race.startSpin(front, -side * (3.5 + race.rng() * 2));
          race.event('bad-bump', [rear.idx, front.idx], closing, Math.abs(bend) > 0.002 ? 'turn' : 'offset');
          race.event('spin', [front.idx, rear.idx], front.lap, 'bump');
          return;
        }
      }
      if (closing < 0 || closing > 3 || Math.abs(across) > (bristol ? 1 : 0.55) ||
          move(rear).cooldown > race.t || move(front).cooldown > race.t) return;
      if (plate && (rear.v < 76 || rear.ext.overtaking.tow < 0.04 || Math.abs(race.line(rear).k[rear.i]) > 0.002)) return;
      if (bristol && (rear.v < 40 || !clear(race, front, 1))) return;
      const until = race.t + (plate ? 1.25 : 3.1);
      const cooldown = race.t + (plate ? 11 : 22);
      const action = plate ? 1 : -1;
      Object.assign(move(front), { pusher: false, pair: rear.idx, action, until, cooldown, shift: front.d + 2.65 });
      Object.assign(move(rear), { pusher: true, pair: front.idx, action, until, cooldown, shift: rear.d });
      race.event(plate ? 'bump-draft' : 'bump-run', [rear.idx, front.idx], impact.closing);
    },
  }, 'stock');
}
