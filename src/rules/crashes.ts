// Tyre barriers that catch a car, and the rare huge crash (engine 0.9). One place for every series:
// which barriers are tyres, how often a huge crash happens, and a safety car for the series that had none.
import { barriersOf, TICK_RATE, TYRE_WALL, type BarrierKindAt, type Car, type Race, type RulesPlugin, type RunoffWidth, type Track } from 'race-manager-3d-engine';
import { inChicane } from '../../content/generated/parc-ferme/rules/openwheel/runoff.ts';
import { Room } from '../../content/generated/parc-ferme/client/src/race/trackside/room.ts';

// ───────────────────────── tyre barriers ─────────────────────────

// The same numbers as the scenery's own (Parc Fermé, client/src/race/trackside/trackside.ts and scenery.ts), so
// that the barrier is soft exactly where the picture has tyres: on the outside of corners tighter than this (m) ...
const TYRE_RADIUS = 110;
/** ... and this far past them (m), in pieces this long, where two rows fit behind the barrier. */
const TYRES_AFTER = 24, PIECE = 3;

type Walls = { long: number; count: number; sides: [boolean[], boolean[]] };
const walls = new WeakMap<Track, Map<RunoffWidth, Walls>>();

function wallsOf(track: Track, width: RunoffWidth): Walls {
  let byWidth = walls.get(track);
  if (!byWidth) walls.set(track, byWidth = new Map());
  let found = byWidth.get(width);
  if (found) return found;
  const { main } = track.paths;
  const barriers = barriersOf(track, width);
  const room = new Room(track, barriers);
  const count = Math.round(main.length / PIECE), long = main.length / count;
  // An oval's outside wall is bare concrete.
  const oval = track.def.data?.oval as { runs: [number, number][] } | undefined;
  const onOval = (s: number) => oval?.runs.some(([from, to]) => from < to ? s >= from && s <= to : s >= from || s <= to) ?? false;
  const sides = ([-1, 1] as const).map(side => {
    const limits = side > 0 ? barriers.right : barriers.left;
    const deep = (s: number) => {
      const at = main.wrap(s);
      return room.free(...main.pointAt(at, side * (limits[main.indexAt(at)] + 1.3)), 0.2);
    };
    return Array.from({ length: count }, (_, i) => {
      const s = i * long;
      if (onOval(s) || inChicane(track, s) || !deep(s) || !deep(s + long / 2) || !deep(s + long)) return false;
      for (let d = 0; d <= TYRES_AFTER; d += long)
        if (main.ks[main.indexAt(main.wrap(s - d))] * -side > 1 / TYRE_RADIUS) return true;
      return false;
    });
  }) as [boolean[], boolean[]];
  byWidth.set(width, found = { long, count, sides });
  return found;
}

/** Is the barrier beside the lap at `s` a tyre wall? `width` is the run-off rules' own. */
export function tyresAt(track: Track, width: RunoffWidth, s: number, side: 1 | -1) {
  const { long, count, sides } = wallsOf(track, width);
  return sides[side > 0 ? 1 : 0][Math.min(count - 1, Math.floor(track.paths.main.wrap(s) / long + 1e-6))];
}

/** For measuring: without the tyres every barrier is the plain wall it was. */
export const SWITCH = { tyres: true };

const kindAt = new Map<RunoffWidth, BarrierKindAt>();
/** For `runoff.barrier`: one function per run-off width, so that the engine asks each track once. */
export function tyreBarrier(width: RunoffWidth): BarrierKindAt {
  let at = kindAt.get(width);
  if (!at) kindAt.set(width, at = (track, s, side) => tyresAt(track, width, s, side) ? 'tyres' : null);
  return at;
}

// ───────────────────────── huge crashes ─────────────────────────

export type CrashClass = 'gp1' | 'r500' | 'stock' | 'gt3' | 'endurance';
/**
 * Huge crashes per race, on average. Luke: one or two a season in each fast series, more in R500 and stock
 * cars, above all on ovals; about one at every Le Mans and every Indianapolis 500.
 */
export const CRASH_RATE: Record<CrashClass, { road: number; oval: number; tracks?: Record<string, number> }> = {
  gp1: { road: 0.08, oval: 0.08 },
  r500: { road: 0.06, oval: 0.2, tracks: { 'indianapolis-oval': 1 } },
  stock: { road: 0.05, oval: 0.14, tracks: { 'daytona-oval': 0.15, 'talladega-oval': 0.15 } },
  gt3: { road: 0.12, oval: 0.12 },
  endurance: { road: 0.08, oval: 0.08, tracks: { 'le-mans': 1 } },
};
export const crashRate = (cls: CrashClass, layout: string) =>
  CRASH_RATE[cls].tracks?.[layout] ?? CRASH_RATE[cls][layout.endsWith('-oval') ? 'oval' : 'road'];
/** A huge crash needs this share of the car's top speed. */
const FAST = 0.6;

// ───────────────────────── safety car ─────────────────────────

// For the series whose rules have none of their own (GP1, R500, GT3, stock cars without cautions): the field
// forms a queue behind the leader at this speed (m/s) until the wrecks are gone, then races again.
const PACE = 26, QUEUE = 13;
const green = 0, safety = 1, restart = 2;
type Neutral = { phase: number; until: number; distance: number; seen: number; count: number };
const neutral = new WeakMap<object, Neutral>();
const stateOf = (race: object) => {
  let n = neutral.get(race);
  if (!n) neutral.set(race, n = { phase: green, until: 0, distance: 0, seen: 0, count: 0 });
  return n;
};
/** 0 green, 1 safety car, 2 safety car leaving. */
export const safetyPhase = (race: object) => neutral.get(race)?.phase ?? green;

function marshal(race: Race, hold: number) {
  const n = stateOf(race);
  let crashed = false;
  for (; n.seen < race.events.length; n.seen++) crashed ||= race.events[n.seen].type === 'crash';
  // Wait for every wreck to stop and be taken away.
  const wrecks = race.cars.some(c => c.state === 'wreck' || (c.wrecked && race.t - c.restT < hold));
  const lead = race.cars[race.order.find(i => race.racing(race.cars[i]) && race.cars[i].state === 'drive') ?? race.order[0]];
  if (crashed && !lead.finished && n.phase !== safety) {
    if (n.phase === green) n.distance = lead.progress + 200;
    n.phase = safety;
    n.until = race.tick + 30 * TICK_RATE;
    race.event('flag', race.cars.filter(c => c.state === 'wreck').map(c => c.idx), ++n.count, 'yellow');
  }
  if (n.phase === green) return;
  if (wrecks) n.until = Math.max(n.until, race.tick + 12 * TICK_RATE);
  if (race.tick >= n.until || lead.finished) {
    if (n.phase === safety && !lead.finished) {
      n.phase = restart;
      n.until = race.tick + 6 * TICK_RATE;
    } else {
      n.phase = green;
      race.event('flag', [], n.count, 'green');
    }
  }
  n.distance += (n.phase === restart ? 45 : PACE) / TICK_RATE;
}

function limit(race: Race, car: Car, n: Neutral) {
  const gap = n.distance - car.progress;
  // Cars ahead of the queue's head go round and join its tail; those behind close up to it.
  let cap = n.phase === restart ? 45 : gap < 0 ? PACE * 0.8 : Math.min(70, Math.sqrt(PACE * PACE + 12 * Math.max(0, gap - 18)));
  for (const other of race.cars) {
    if (other === car || !race.racing(other) || other.off || other.path !== 'main' || other.state !== 'drive') continue;
    const ahead = (other.s - car.s + race.lapLength) % race.lapLength;
    if (ahead > 110 || ahead === 0) continue;
    const room = ahead - QUEUE;
    cap = Math.min(cap, room > 0 ? Math.sqrt(other.v * other.v + 10 * room) : Math.max(0, other.v + room * 0.3));
  }
  return cap;
}

export type CrashOptions = {
  /** Huge crashes per race, on average. 0 turns them off. */
  perRace: number;
  /** Give the rules a safety car for them. Not for rules that have race control of their own. */
  safetyCar?: boolean;
};

/** A series' rules with tyre barriers and huge crashes. Lines and lap times stay as they are. */
export function withCrashes<R extends RulesPlugin<any, any>>(rules: R, { perRace, safetyCar }: CrashOptions): R {
  const { runoff } = rules;
  const out: R = {
    ...rules,
    ...(runoff && SWITCH.tyres && { runoff: { ...runoff, barrier: tyreBarrier(runoff.width), barriers: { ...runoff.barriers, tyres: TYRE_WALL } } }),
    ...(perRace > 0 && { bigCrashes: { perRace, minSpeed: FAST * rules.vehicle.maxSpeed } }),
  };
  if (!safetyCar || !(perRace > 0)) return out;
  const hold = out.bigCrashes!.clear ?? 20;
  out.beforeTick = (race, dt) => {
    rules.beforeTick?.(race, dt);
    marshal(race, hold);
  };
  out.mayPass = (race, car, other) => !safetyPhase(race) && (rules.mayPass?.(race, car, other) ?? true);
  out.drive = (race, car, target) => {
    rules.drive?.(race, car, target);
    const n = neutral.get(race);
    if (!n?.phase || car.off || car.path !== 'main') return;
    target.v = Math.min(target.v, limit(race, car, n));
  };
  out.channels = [...rules.channels ?? [], 'safetyCar'];
  out.channelValues = (race, car) => [...rules.channelValues?.(race, car) ?? [], safetyPhase(race)];
  return out;
}
