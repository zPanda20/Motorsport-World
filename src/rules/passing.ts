import type { Car, DriveTarget, Race } from 'race-manager-3d-engine';
import type { Seat } from '../world/roster.ts';
import { isGtClass } from '../race/classes.ts';

// Adapted from Parc Fermé's driveRoundLimping. Here the passing side is
// relative to the other car and both classes retain their own braking lines.
const gt = (c: Car) => isGtClass((c.entry as Seat).classId);
const eligible = (c: Car) => c.path === 'main' && c.state === 'drive' && !c.finished && c.off === 0;

// GT1 normally uses the engine's cautious following and lateral margins.
// Short approaches reward a closer run. Revert as soon as the car is
// recovering, under a blue flag, or in a restricted sector.
export function gtBattle(race: Race, car: Car, clear: boolean, blue: boolean) {
  if (!gt(car)) return;
  const attack = clear && !blue && car.lap > 1 && eligible(car);
  car.style = attack ? 'balanced' : 'clean';
  // Long Beach retains normal defence. Extending the no-block window
  // there increased impacts and immediate reversals in the three starts.
  if (!attack || race.track.def.id === 'long-beach') return;
  for (const other of race.cars) {
    if (!other.passSide || other.passTarget !== car.idx || !gt(other)) continue;
    const gap = car.progress - other.progress;
    if (gap > 0 && gap < 14) {
      car.defendCooldown = Math.max(0.5, car.defendCooldown);
      break;
    }
  }
}

// At Surfers Paradise the starting lanes converge under heavy braking.
// Look up to 1.6 seconds ahead and match the queue without steering into
// a rival or overriding the engine's own braking target.
export function approachStreetCorner(race: Race, car: Car, target: DriveTarget, mixed: boolean) {
  if (car.lap !== 1 || car.v < 10 || !eligible(car)) return;
  const { path, vCap } = race.line(car);
  const slow = Math.min(vCap[car.i], vCap[path.indexAt(car.s + car.v * 0.8)], vCap[path.indexAt(car.s + car.v * 1.6)]);
  if (slow > (mixed ? 45 : 40)) return;
  // The mixed grid arrives faster and can be three wide. Include the
  // adjacent lane as well as the car directly ahead.
  const width = mixed ? 5.5 : 4;
  const spacing = mixed ? 10 : 11;
  for (const other of race.cars) {
    const gap = other.progress - car.progress;
    if (gap < 4.9 || gap > 24 || Math.abs(other.d - car.d) > width || !eligible(other)) continue;
    target.v = Math.min(target.v, Math.max(0, other.v + (gap - spacing) * 0.72));
  }
}

// Signed separation, including across the timing line.
function gapTo(a: Car, b: Car, length: number) {
  const ds = b.s - a.s;
  return ds > length / 2 ? ds - length : ds < -length / 2 ? ds + length : ds;
}

// Leave room for a class rival who has pulled out. Let the engine pick its
// passing side and brake points. The lapping rule gets final priority.
export function raceSideBySide(race: Race, car: Car, target: DriveTarget, early = race.cars.length === 40) {
  if (car.lap < 2 || !eligible(car)) return;
  // With earlier commitment, start making room as soon as the attack ends the defence.
  const clearance = early ? 3.35 : 3.1;
  let low = -Infinity, high = Infinity;
  for (const other of race.cars) {
    if (other === car || gt(other) !== gt(car) || !eligible(other)) continue;
    // Unwrapped progress excludes same-class lapping and works over the line.
    const gap = other.progress - car.progress;
    if (gap < -10 || gap > 6) continue;
    const offset = car.d - other.d;
    if (Math.abs(offset) < 1 || Math.abs(offset) > 4) continue;
    if (gap < -6 && (!other.passSide || other.passTarget !== car.idx)) continue;

    // Stop covering the lane first. Only adjust the line when close.
    car.defendTimer = 0;
    car.defendCooldown = Math.max(car.defendCooldown, 0.5);
    if (!early && gap < -8) continue;
    if (offset > 0) low = Math.max(low, other.d + clearance);
    else high = Math.min(high, other.d - clearance);
  }
  if (target.d < low || target.d > high) {
    const edge = race.pathOf(car).halfAt(car.s) - 1.25;
    const lane = low > high ? car.d : Math.max(low, Math.min(high, target.d));
    target.d = Math.max(-edge, Math.min(edge, lane));
    target.follow = false;
  }
}

export function leaveRoom(race: Race, car: Car, target: DriveTarget, closeRacing = false) {
  if (!eligible(car)) return;
  const slower = gt(car);
  // Metres from the centre. Allow room for the body and a small edge margin.
  const half = race.pathOf(car).halfAt(car.s) - 1.25;
  let low = -half, high = half;
  let close = false;
  for (const other of race.cars) {
    if (slower === gt(other) || !eligible(other)) continue;
    const p = slower ? other : car, g = slower ? car : other;
    // Require both a physical encounter and a lap advantage, so a GT1
    // following the last prototype into turn one can still race normally.
    if (p.progress - g.progress < race.lapLength / 2) continue;
    const gap = gapTo(p, g, race.lapLength);
    // With race control, allow the full grid to run closer while lapping.
    const approach = closeRacing ? 14 : 28;
    if (gap < -10 || gap > approach) continue;
    close = true;
    const diff = p.d - g.d;
    // Preserve the side already taken. In line, pick the more open side.
    const side = Math.abs(diff) > 0.7 ? Math.sign(diff) : g.d > 0 ? -1 : 1;
    const clearance = closeRacing ? 2.25 : 3.35;
    // The faster car sets up the move. The slower one leaves a lane
    // once the approaching car is committed.
    if (!slower || gap < (closeRacing ? 5 : 13)) {
      const direction = slower ? -side : side;
      const limit = other.d + direction * clearance;
      if (direction > 0) low = Math.max(low, Math.min(half, limit));
      else high = Math.min(high, Math.max(-half, limit));
    }
    // When the paths still overlap, reduce the allowed closing speed
    // towards zero with about one to two metres between bumpers. Once alongside, avoid a mid-pass brake.
    if (!slower && gap > 4 && Math.abs(diff) < (closeRacing ? 2.05 : 2.8)) {
      const closing = Math.max(0, gap - (closeRacing ? 6 : 7)) * 0.65;
      target.v = Math.min(target.v, g.v + closing);
    }
  }
  if (!close) return;
  // A concurrent attack or block could override this steering request.
  // Only adjust intent. Acceleration, grip and collisions stay in the engine.
  car.passSide = 0;
  car.passTarget = -1;
  car.defendTimer = 0;
  car.defendCooldown = Math.max(car.defendCooldown, 0.5);
  if (low > high) {
    // No shared lane through this group. Hold position instead of
    // alternating sides as different neighbours come into range.
    target.d = car.d;
  } else {
    target.d = Math.max(low, Math.min(high, target.d));
  }
  target.follow = false;
}

// A rapid change of direction can send two cars across the same patch of
// asphalt. The car just behind on the departing side can tuck in before
// the lines converge. Give cars already level room to race through the bend.
export function approachCrossover(race: Race, car: Car, target: DriveTarget) {
  if (!eligible(car)) return;
  const line = race.line(car);
  const now = line.d[car.i], ahead = line.d[line.path.indexAt(car.s + 40)];
  if (Math.abs(ahead - now) < 6.5 || now * ahead >= 0) return;
  for (const other of race.cars) {
    if (other === car || gt(other) !== gt(car) || !eligible(other)) continue;
    const gap = other.progress - car.progress;
    const offset = car.d - other.d;
    if (gap < 2 || gap > 9 || offset * now <= 0 || Math.abs(offset) > 5.5) continue;
    // Target seven metres between centres. Preserve stricter braking targets.
    target.v = Math.min(target.v, Math.max(0, other.v + (gap - 7) * 1.3));
  }
}
