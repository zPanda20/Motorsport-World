import type { Car, RulesPlugin } from 'race-manager-3d-engine';
import { setup } from '../../race/grid.ts';
import { modes, type Decision, type Order, type Pace } from '../../race/strategy.ts';
import { c1Rules } from './rules.ts';
import { applyTow, carrySpeed, type Draft } from './slipstream.ts';
import { newPit, pitRules, type Pit, type PitState } from './pits.ts';

// Compressed wear only for the five-lap strategy trial. Based on the shared
// engine's pitRules mode multipliers and the measured Hockenheim pit loss.
const tuning = {
  save: { speed: 0.982, wear: 0.14 },
  balanced: { speed: 1, wear: 0.20 },
  push: { speed: 1.016, wear: 0.29 },
};
type Managed = Draft & {
  pit: Pit; wear: number; stop: number; mode: Pace; decisions: Decision[];
  rating: number; crewStop: number; crewPace: Pace;
};

function locked(car: Car<Managed>) {
  return Math.max(0, car.branchDecided.pit === car.lap ? car.lap : car.lap - 1);
}

export const strategyRules: RulesPlugin<Managed, PitState> = {
  ...c1Rules, ...pitRules,
  version: 'm2.1',
  setupCar(ctx) {
    const car = c1Rules.setupCar(ctx);
    // Split the three seats to avoid a planned stack. Rotate between teams.
    const seat = ctx.entry as typeof setup.entries[number];
    const teamIndex = setup.entries.findIndex(e => e.model === seat.model);
    const variant = setup.entries.filter(e => e.model === seat.model).findIndex(e => e.entryId === seat.entryId);
    const feature = ctx.entry.calls.feature === true;
    if (!feature && variant < 0) throw Error('Unknown C1 seat');
    const plan = feature ? (ctx.entry.calls.split ?? ctx.index % 3) : (variant + teamIndex) % 3;
    const stop = feature ? (plan === 2 ? 0 : Math.round(ctx.setup.laps * (plan ? 0.56 : 0.46))) : [2, 3, 0][plan];
    const mode = modes[2 - plan];
    const author: Decision['author'] = feature && ctx.entry.calls.principalPlan ? 'player' : 'crew';
    const who = { tick: 0, author, entryId: seat.entryId };
    return { ...car, ext: {
      ...car.ext, rating: car.ext.base, pit: newPit(), wear: 0,
      crewPace: mode, crewStop: stop, stop, mode,
      decisions: [{ ...who, field: 'pace', value: mode }, { ...who, field: 'stop', value: stop }],
    }};
  },
  command(race, car, command) {
    const order = command.value as Order;
    if (!car || command.type !== 'strategy' || !order || order.entryId !== (car.entry as typeof setup.entries[number]).entryId)
      return 'Unknown entry';
    if (!car.entry.calls.managed) return 'Rival or spectator order';
    if (car.finished || car.state === 'retired') return 'Car has finished';
    const { pace, stop } = order;
    if (pace === undefined && stop === undefined) return 'Empty order';
    if (pace !== undefined && pace !== 'auto' && !modes.includes(pace)) return 'Invalid pace';
    const ext = car.ext;
    const closed = locked(car);
    if (stop !== undefined) {
      if (stop !== 'auto' && (!Number.isInteger(stop) || stop < 0 || stop >= race.setup.laps))
        return 'Invalid pit lap';
      if (car.path === 'pit' || car.branch === 'pit' || ext.pit.stops || closed >= race.setup.laps - 1 ||
          (stop !== 'auto' && stop > 0 && stop <= closed)) return 'Pit decision closed';
    }
    // Validate the full order before changing either field. Handing back
    // a decision records the crew's answer once at the accepted tick.
    const record = (field: Decision['field'], value: Pace | number) => {
      if (race.tick === 1) ext.decisions = ext.decisions.filter(d => d.tick || d.field !== field);
      ext.decisions.push({ entryId: order.entryId, tick: race.tick,
        author: order[field] === 'auto' ? 'crew' : 'player', field, value });
    };
    if (pace !== undefined) {
      ext.mode = pace === 'auto' ? ext.crewPace : pace;
      record('pace', ext.mode);
    }
    if (stop !== undefined) {
      ext.stop = stop === 'auto' ? (ext.crewStop > closed ? ext.crewStop : 0) : stop;
      record('stop', ext.stop);
    }
    return true;
  },
  beforeTick(race, dt) {
    pitRules.beforeTick(race, dt);
    for (const car of race.cars) {
      const e = car.ext;
      const mode = tuning[e.mode];
      if (race.racing(car) && car.path === 'main' && car.lap > 0) {
        e.wear = Math.min(1, e.wear + mode.wear * (car.entry.calls.wearFactor ?? 1) * car.v * dt / race.lapLength *
          (car.entry.calls.feature ? 5 / race.setup.laps : 1));
      }
      const loss = 0.025 * e.wear + 0.22 * e.wear ** 4;
      e.base = e.rating * mode.speed * (1 - loss);
    }
    applyTow(race, dt);
  },
  drive(race, car, target) {
    carrySpeed(race, car, target);
    pitRules.drive(race, car, target);
  },
  channels: ['tow', 'off', 'mode', 'stop', 'wear', 'queue', 'hold', 'lane', 'service', 'stops', 'phase', 'lastLap', 'closed', 'done'],
  channelValues(_, car) {
    const { tow, mode, stop, wear, pit } = car.ext;
    return [tow, car.off, modes.indexOf(mode), stop, wear, pit.queue, pit.hold, pit.lane,
      pit.service, pit.stops, pit.phase, car.lapTimes.at(-1) ?? 0, locked(car), +car.finished];
  },
  result(_, car) {
    const { pit, wear, mode, stop, decisions } = car.ext;
    return { ...pit, wear, mode, stop, decisions };
  },
};
