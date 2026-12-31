// The team's two calls on how a car is driven, for every class with fuel in its tank: the driver's style and the
// engine's mode. The numbers are Claude's, to be tuned by solo laps (same tyres, same fuel) and by watching.
import { TICK, type Car, type DriveTarget, type Race } from 'race-manager-3d-engine';

/** How the driver drives. Lift and coast: off the power before the big braking zones, which you can see. */
export const STYLES = ['push', 'balanced', 'gentle', 'coast'] as const;
export type Style = typeof STYLES[number];
/** What the engine burns: rich is quick on the straights and thirsty, lean the other way round. */
export const ENGINES = ['rich', 'standard', 'lean'] as const;
export type Engine = typeof ENGINES[number];

/** A style's share of the pace, the fuel and the tyre wear. Lifting costs its time on the road, not here. */
export const STYLE: Record<Style, { speed: number; fuel: number; wear: number }> = {
  push: { speed: 1.008, fuel: 1.04, wear: 1.3 }, balanced: { speed: 1, fuel: 1, wear: 1 },
  gentle: { speed: 0.996, fuel: 0.98, wear: 0.72 }, coast: { speed: 1, fuel: 1, wear: 0.92 },
};
export const ENGINE: Record<Engine, { speed: number; fuel: number }> = {
  rich: { speed: 1.006, fuel: 1.12 }, standard: { speed: 1, fuel: 1 }, lean: { speed: 0.996, fuel: 0.87 },
};
/** The old single call, still taken: push, balanced, save. */
export const OLD_MODE: Record<string, Style> = { push: 'push', balanced: 'balanced', save: 'gentle' };

/** A driver lifts this long (s) before a zone that takes off at least this share of the speed, and loses this much speed a second while rolling. */
const LIFT = { seconds: 1.3, drop: 0.25, slowing: 5, least: 30 };
/** While rolling the engine burns this share of its usual fuel. */
export const COAST_BURN = 0.08;

/** Is the car rolling into a braking zone here, off the power? Only on the lap's road, with room and at speed. */
export function lifting(race: Race<any, any>, car: Car<any>): boolean {
  if (car.path !== 'main' || car.state !== 'drive' || car.v < LIFT.least) return false;
  const line = race.line(car), n = line.vCap.length;
  const ahead = line.vCap[line.path.indexAt((car.s + car.v * LIFT.seconds) % line.path.length) % n];
  return ahead < car.v * (1 - LIFT.drop);
}

/** Roll: ask for a little less speed than the car has, tick by tick. Returns whether it rolls. */
export function coast(race: Race<any, any>, car: Car<any>, target: DriveTarget, dt: number): boolean {
  if (!lifting(race, car)) return false;
  target.v = Math.min(target.v, car.v - LIFT.slowing * dt);
  return true;
}

// ───────────────────────── the crews ─────────────────────────
// Every crew makes these calls for its car, until its team makes one itself. Once a second, from what the crew can see.

export type CrewView = {
  /** Laps to the flag, laps the fuel has to last, and laps to the next set of tyres. */
  lapsLeft: number; fuelFor: number; tyresFor: number;
  /** Laps of fuel on board, tyre wear (0 new, 1 worn out), and seconds to the car ahead (null: nobody near). */
  fuel: number; wear: number; gap: number | null;
  /** Wear a lap on this set, driven balanced. Null: too soon to say. */
  rate: number | null;
  /** 0 to 1: how soon this crew goes for it. */
  keen: number;
  now: { style: Style; engine: Engine };
};
export function crewCall(v: CrewView): { style: Style; engine: Engine } {
  const spare = v.fuel - v.fuelFor;
  const chasing = v.gap !== null && v.gap < 0.6 + 1.2 * v.keen, home = v.lapsLeft < 3;
  // Tyres that won't see the stop are nursed. A car with someone to catch, or nearly home, pushes while its tyres and tank allow.
  const atStop = (share: number) => v.wear + v.tyresFor * (v.rate ?? 0) * share;
  const nurse = v.tyresFor > 1.5 && (v.rate === null ? v.wear > 0.8 : atStop(1) > 1);
  const canPush = (home || (v.rate === null ? v.wear < 0.4 : atStop(STYLE.push.wear) < (v.now.style === 'push' ? 0.9 : 0.82))) && spare > (STYLE.push.fuel - 1) * v.fuelFor + (v.now.style === 'push' ? 0.1 : 0.3);
  const style: Style = nurse ? 'gentle' : (chasing || home) && canPush ? 'push' : spare < (v.now.style === 'coast' ? 0.35 : 0.1) ? 'coast' : 'balanced';
  // The engine goes rich with fuel in hand and a reason, and lean when the tank is tight. Some way apart, so that nobody keeps changing their mind.
  const rich = (ENGINE.rich.fuel - 1) * v.fuelFor;
  const engine: Engine = (chasing || home) && spare > rich + (v.now.engine === 'rich' ? 0.15 : 0.5) ? 'rich' : spare < (v.now.engine === 'lean' ? 0.5 : 0.2) ? 'lean' : 'standard';
  return { style, engine };
}
/** Seconds to the car one place ahead, if both are on the lap's road and it is near. */
export function gapAhead(race: Race<any, any>, car: Car<any>): number | null {
  const place = race.order.indexOf(car.idx), other = place > 0 ? race.cars[race.order[place - 1]] : null;
  if (!other || car.path !== 'main' || other.path !== 'main' || !race.racing(other)) return null;
  const metres = (other.lap - car.lap) * race.lapLength + other.s - car.s;
  return metres > 0 && metres < 400 ? metres / Math.max(10, car.v) : null;
}
export const keenOf = (index: number) => ((index * 37) % 10) / 10;
/** A crew looks once a second, and after a change leaves it alone for this long (s). */
export const CREW_HOLD = 40;
/** Is it this crew's moment to look? `next` is when it may change its mind again. */
export const crewLooks = (race: Race<any, any>, car: Car<any>, next: number) => (race.tick + car.idx * 7) % 60 === 0 && car.lap > 1 && race.t >= next;

// ───────────────────────── Parc Fermé's classes: GP1, R500, stock cars, GT3 ─────────────────────────
// Their rules know one call, push / balanced / save, and fuel only on ovals. This adds the two calls above to any of
// them, and fuel on road circuits: it weighs the car down, burns off, and is put back at a stop where the series allows.

/** Each lap of fuel on board costs this share of the car's speed. */
const FUEL_WEIGHT = 0.0012;
/** Laps of fuel more than the crew expects to need. */
const SPARE = 1.2;
/** Laps of fuel that go in each second at a stop. The tyres are changed meanwhile. */
const FILL = 2.5;
/** A crew that sees the tank run short has the driver save: lean and lifting burn about this share. */
const SAVING = ENGINE.lean.fuel * 0.95;
/** Parc Fermé's cars take only part of a change in target speed, so the engine's mode is asked for more strongly. */
const engineSpeed = (engine: Engine) => 1 + (ENGINE[engine].speed - 1) * 1.3;
/** What the styles are to Parc Fermé's rules. */
const PF_MODE: Record<Style, string> = { push: 'push', balanced: 'balanced', gentle: 'save', coast: 'balanced' };

export type Strat = {
  style: Style; engine: Engine; rolling: boolean;
  /** Laps of fuel on a road circuit. Null on an oval, where Parc Fermé's own tank counts. */
  fuel: number | null;
  /** The crew is saving fuel to reach the stop or the flag. */
  saving: boolean; stops: number; asked: number;
  /** The team has made a call: the crew leaves style and engine alone from then on. */
  own: boolean; next: number;
  /** The lap on which this set of tyres went on. */
  fitted: number;
};
type PfExt = { mode: string; modeSet: boolean; fuel: number | null; tyre: { compound: string; wear: number }; pit: { plan: { lap: number } | null; later: { lap: number }[] | null; work: number | null; stops: number }; strat: Strat };
type PfRules = {
  channels?: string[];
  setupCar(ctx: any): any; command?(race: any, car: any, command: any): true | string;
  beforeTick?(race: any, dt: number): void; drive?(race: any, car: any, target: DriveTarget): void;
  channelValues?(race: any, car: any): number[];
};

export function withStrategy<R>(given: R, opts: { refuel: boolean }): R {
  const base = given as unknown as PfRules;
  const fuelAt = base.channels?.indexOf('fuel') ?? -1;
  const lapsLeft = (race: any, car: any) => race.setup.laps - car.lap + 1 - car.s / race.lapLength;
  /** Laps until the fuel has to last: to the next planned stop where the series refuels, else to the flag. */
  const until = (race: any, car: any) => {
    const plan = (car.ext as PfExt).pit.plan, left = lapsLeft(race, car);
    return opts.refuel && plan ? Math.min(left, Math.max(0, plan.lap - car.lap + 1 - car.s / race.lapLength)) : left;
  };
  const made: PfRules = {
    channels: [...base.channels ?? [], 'style', 'engine', 'rolling'],
    setupCar(ctx) {
      const car = base.setupCar(ctx);
      const ext = car.ext as PfExt, laps = ctx.setup.laps as number;
      // Without a planned stop the car carries fuel for the whole race.
      const first = opts.refuel && ext.pit.plan ? Math.min(laps, ext.pit.plan.lap) : laps;
      ext.strat = { style: 'balanced', engine: 'standard', rolling: false, fuel: ext.fuel === null ? first + SPARE : null, saving: false, stops: 0, asked: 0, own: false, next: 0, fitted: 0 };
      return car;
    },
    command(race, car, command) {
      if (!car) return 'say which car';
      const strat = (car.ext as PfExt).strat;
      if (command.type === 'engine') {
        if (!ENGINES.includes(command.value)) return 'no such engine mode';
        // Rich or lean a second time goes back to standard: one key each.
        strat.engine = strat.engine === command.value ? 'standard' : command.value;
        strat.own = true;
        return true;
      }
      if (command.type === 'style' || command.type === 'mode') {
        const style = command.type === 'mode' ? OLD_MODE[command.value] : STYLES.find(s => s === command.value);
        if (!style) return 'no such style';
        const said = base.command!(race, car, { ...command, type: 'mode', value: PF_MODE[style] });
        if (said === true) { strat.style = style; strat.own = true; }
        return said;
      }
      return base.command!(race, car, command);
    },
    beforeTick(race, dt) {
      const before = race.cars.map((car: any) => [(car.ext as PfExt).tyre.wear, (car.ext as PfExt).fuel, (car.ext as PfExt).pit.work]);
      base.beforeTick?.(race, dt);
      for (const car of race.cars) {
        const ext = car.ext as PfExt, strat = ext.strat, [wear, fuel, work] = before[car.idx];
        if (ext.tyre.wear < wear) strat.fitted = car.lap + car.s / race.lapLength;
        const lifts = strat.style === 'coast' || strat.saving;
        // Lifting is a little kinder to the tyres than Parc Fermé's balanced.
        if (lifts && ext.tyre.wear > wear) ext.tyre.wear = wear + (ext.tyre.wear - wear) * STYLE.coast.wear;
        const burn = ENGINE[strat.saving ? 'lean' : strat.engine].fuel * (strat.rolling ? COAST_BURN : 1);
        // On an oval the tank is Parc Fermé's: the engine and the lifting change what it just burned.
        if (fuel !== null && ext.fuel !== null && ext.fuel < fuel) ext.fuel = Math.max(0, fuel - (fuel - ext.fuel) * burn);
        if (strat.fuel === null || !race.racing(car)) continue;
        // The stop has just begun: the fuel for the next stint takes its time, while the tyres are changed.
        if (opts.refuel && work === null && ext.pit.work !== null) {
          const next = ext.pit.later?.[0]?.lap, left = lapsLeft(race, car);
          const stint = next && next > car.lap ? Math.min(left, next - car.lap) : left;
          ext.pit.work = Math.max(ext.pit.work, (stint + SPARE - strat.fuel) / FILL);
        }
        if (ext.pit.stops > strat.stops) {
          strat.stops = ext.pit.stops;
          // Filled for the next stint, with the tyres. Where refuelling is banned the tank stays as it is.
          if (opts.refuel) strat.fuel = Math.max(strat.fuel, until(race, car) + SPARE);
        }
        if (car.path !== 'main' || car.lap < 1) continue;
        strat.fuel = Math.max(0, strat.fuel - (car.v * dt) / race.lapLength * STYLE[strat.style].fuel * burn);
        const need = until(race, car);
        if (!strat.own && crewLooks(race, car, strat.next)) {
          const left = lapsLeft(race, car), plan = ext.pit.plan;
          const call = crewCall({ lapsLeft: left, fuelFor: need, tyresFor: plan ? Math.min(left, plan.lap - car.lap) : left, fuel: strat.fuel, wear: ext.tyre.wear, rate: car.lap + car.s / race.lapLength - strat.fitted > 1.5 ? ext.tyre.wear / (car.lap + car.s / race.lapLength - strat.fitted) : null,
            gap: gapAhead(race, car), keen: keenOf(car.idx), now: strat });
          if (call.style !== strat.style || call.engine !== strat.engine) strat.next = race.t + CREW_HOLD;
          strat.style = call.style; strat.engine = call.engine; ext.mode = PF_MODE[call.style];
        }
        // Short of the stop or the flag: the driver saves, and not a moment sooner. With fuel in hand again, back to the team's call.
        if (!strat.saving && strat.fuel < need * SAVING + 0.1) strat.saving = true;
        else if (strat.saving && strat.fuel > need * SAVING + 0.5) strat.saving = false;
        // Saving won't do: in for fuel where the series allows it, on the tyres it has.
        if (opts.refuel && strat.fuel < need * SAVING && strat.fuel < 1.6 && need > strat.fuel / SAVING && strat.asked !== car.lap && ext.pit.plan?.lap !== car.lap) {
          strat.asked = car.lap;
          base.command?.(race, car, { car: car.idx, type: 'pit', value: ext.tyre.compound });
        }
      }
    },
    drive(race, car, target) {
      const strat = (car.ext as PfExt).strat, fuel = strat.fuel ?? (car.ext as PfExt).fuel ?? 0;
      target.v *= engineSpeed(strat.saving ? 'lean' : strat.engine) * (1 - FUEL_WEIGHT * fuel);
      base.drive?.(race, car, target);
      strat.rolling = (strat.style === 'coast' || strat.saving) && car.lap > 1 && !car.finished && car.branch !== 'pit' && coast(race, car, target, TICK);
      // An empty tank: the car crawls.
      if (strat.fuel !== null && strat.fuel <= 0 && car.path === 'main') target.v = Math.min(target.v, 25);
    },
    channelValues(race, car) {
      const strat = (car.ext as PfExt).strat, values = base.channelValues?.(race, car) ?? [];
      if (strat.fuel !== null && fuelAt >= 0) values[fuelAt] = strat.fuel;
      return [...values, STYLES.indexOf(strat.style), ENGINES.indexOf(strat.engine), +strat.rolling + 2 * +strat.saving];
    },
  };
  return { ...given, ...made } as R;
}
