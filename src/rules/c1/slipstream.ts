import type { Seat } from '../../world/roster.ts';
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';
import { SLIPSTREAM } from '../../../content/generated/parc-ferme/config/overtaking.ts';

// Adapted from Parc Fermé rules/openwheel/overtaking.ts. Equal C1 aero,
// no dive orders. Keep the clean-air pace so a tow never compounds.
export type Draft = { base: number; tow: number };
// Keep Parc Fermé’s time falloff and use a lower peak for C1.
const strength = 0.12;
const straight = 1 / 250;
const flatOut = 0.985;
const eligible = (car: Car) => car.path === 'main' && car.state === 'drive' && !car.finished && car.off === 0;

function towLeft(seconds: number) {
  const { reach, knee, atKnee } = SLIPSTREAM;
  if (seconds <= knee) return 1 - (1 - atKnee) * Math.max(0, seconds) / knee;
  const left = Math.max(0, (reach - seconds) / (reach - knee));
  return atKnee * left * left;
}

// When the rules switch on the engine's own tow (`rules.tow`, from engine 0.8),
// this one stands down and only reports the engine's value.
const engineTow = (race: Race<Draft>) => (race.rules as { tow?: unknown }).tow !== undefined;

export function applyTow(race: Race<Draft>, dt: number) {
  if (engineTow(race)) {
    for (const car of race.cars) car.ext.tow = (car as { tow?: number }).tow ?? 0;
    return;
  }
  const { length, maxSpeed } = race.rules.vehicle;
  const { width, fade, speedPower } = SLIPSTREAM;
  for (const car of race.cars) {
    const own = car.ext;
    const { k, vCap, path } = race.line(car);
    const braking = vCap[path.indexAt(car.s + 25)] < vCap[car.i] * 0.98;
    if (!eligible(car) || braking || Math.abs(k[car.i]) >= straight) {
      own.tow = 0;
      car.pace.asphalt = own.base;
      continue;
    }
    let tow = Math.max(0, own.tow - strength * dt / fade);
    for (const other of race.cars) {
      if (other === car || !eligible(other)) continue;
      const along = (other.s - car.s + path.length) % path.length;
      if (along <= length / 2 || along > path.length / 2) continue;
      // Keep more of the tow during the first move out to pass.
      // At half width the car keeps 75%, falling to zero at the same edge.
      const offset = (other.d - car.d) / width;
      const overlap = 1 - offset * offset;
      if (overlap <= 0) continue;
      let share = overlap * towLeft((along - length) / Math.max(1, car.v));
      for (let n = 0; n < speedPower; n++) share *= Math.min(1, other.v / maxSpeed);
      // In mixed races a class rival on the same lap gives a slightly
      // stronger tow after lap one. Keep the original fade and traffic tow.
      const duel = race.rules.id === 'mixed' && car.lap > 1 &&
        (car.entry as Seat).classId === (other.entry as Seat).classId &&
        other.progress > car.progress && other.progress - car.progress < path.length / 2;
      tow = Math.max(tow, share * (duel ? 0.13 : strength));
    }
    own.tow = tow;
    car.pace.asphalt = own.base * (1 + tow);
  }
}

// Pulling out should cost drag, not trigger the brakes. Engine traffic
// limits still apply after this hook, and normal braking wins near bends.
export function carrySpeed(race: Race<Draft>, car: Car<Draft>, target: DriveTarget) {
  if (engineTow(race) || !eligible(car) || car.mistakeTimer > 0) return;
  const { accel, maxSpeed } = race.rules.vehicle;
  const top = maxSpeed * car.ext.base;
  if (car.v <= target.v || car.v <= top * flatOut) return;
  const { vCap, path, k } = race.line(car);
  if (Math.abs(k[car.i]) >= straight ||
      Math.min(vCap[car.i], vCap[path.indexAt(car.s + 60)]) < maxSpeed * flatOut) return;
  const ratio = car.v / top;
  target.v = Math.max(target.v, car.v - Math.max(0.1, accel * (ratio * ratio - 1)) * TICK);
}
