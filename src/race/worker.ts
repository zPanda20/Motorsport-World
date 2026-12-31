import { mixedLayout } from './multiclass.ts';
import { enduranceLayout } from './lmp1.ts';
import { enduranceLineRules, enduranceRules } from '../rules/lmp1.ts';
import { controlMode, raceControl } from '../rules/control.ts';
import { prototypeRules } from '../rules/lmp900.ts';
import { loadLayout, parseExhibition, trialContext, exhibitionField } from './trial.ts';
import { raceContext } from './championship.ts';
import { savedEvent, type SessionRef } from './savedEvent.ts';
import { prepareContext } from './context.ts';
import { startSession } from './session.ts';
import { strategyRules } from '../rules/c1/management.ts';
import type { WorkerReply, WorkerRequest } from './protocol.ts';
import { withCrashes } from '../rules/crashes.ts';
import type { RulesPlugin } from 'race-manager-3d-engine';

/** For trying them out: `&crashes=1` gives a multi-class trial tyre barriers and that many huge crashes a race, on average. */
function crashTrial<R extends RulesPlugin<any, any>>(rules: R, trial: string): R {
  const rate = new URLSearchParams(trial).get('crashes');
  if (rate === null) return rules;
  if (!(Number(rate) >= 0 && Number(rate) <= 5)) throw Error('Invalid crash setting');
  return withCrashes(rules, { perRace: Number(rate) });
}

function send(message: WorkerReply, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer });
}
function fail(error: unknown) {
  send({ type: 'error', message: String(error) });
}

async function runWorld({ runner, setup }: NonNullable<Extract<WorkerRequest, { type: 'init' }>['world']>) {
  const { formats } = await import('./formats.ts');
  const format = formats[runner];
  if (!format) throw Error('No race screen for ' + runner);
  const session = await format.start(setup);
  self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
    try {
      if (data.type !== 'advance') throw Error('Unexpected race request');
      const packet = session.advance(data.tick, data.calls ?? []);
      send(packet, packet.frames.map(f => f.frame.buffer));
      if (packet.result) session.dispose();
    } catch (error) {
      session.dispose();
      fail(error);
    }
  };
  send({ type: 'ready', info: session.info, frame: session.initial() });
}

async function run(strategy: boolean, ref?: SessionRef, trial?: string) {
  if (trial && (ref || strategy)) throw Error('Conflicting race modes');
  const exhibition = trial ? parseExhibition(new URLSearchParams(trial)) : undefined;
  if (exhibition?.format === 'stock') {
    const { startStockSession } = await import('./stockSession.ts');
    const session = await startStockSession(exhibition);
    self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
      try {
        if (data.type !== 'advance' || data.orders.length) throw Error('Unexpected stock race request');
        const packet = session.advance(data.tick);
        send(packet, packet.frames.map(f => f.frame.buffer));
        if (packet.result) session.dispose();
      } catch (error) {
        session.dispose();
        fail(error);
      }
    };
    send({ type: 'ready', info: session.info, frame: session.initial() });
    return;
  }
  if (ref && strategy) throw Error('Career race authority is fixed');
  const event = ref && (await savedEvent(ref, true)).event;
  const ctx = exhibition?.format === 'lmp1'
    ? { ...await prepareContext(enduranceLineRules, enduranceLayout(await loadLayout(exhibition.track), exhibition.size)), rules: enduranceRules(exhibition.stage, controlMode(new URLSearchParams(trial)), exhibition.track, exhibition.size) }
    : exhibition?.format === 'mixed'
    ? { ...await prepareContext(prototypeRules, mixedLayout(await loadLayout(exhibition.track), exhibition.size)), rules: crashTrial(raceControl(controlMode(new URLSearchParams(trial)), exhibition.track, exhibition.size), trial!) }
    : exhibition?.format === 'lmp900' ? await prepareContext(prototypeRules, await loadLayout(exhibition.track))
    : exhibition ? trialContext(await prepareContext(undefined, await loadLayout(exhibition.track)), exhibition)
    : event ? await raceContext(event) : await prepareContext(strategy ? strategyRules : undefined);
  // Preview only tick zero. The first Start binds authority before any tick,
  // even when the user leaves the page paused for several minutes.
  let session = startSession(ctx, true, strategy ? null : undefined, exhibition ? exhibitionField(exhibition) : event?.field);
  let started = !strategy;
  self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
    try {
      if (data.type === 'start' && !started) {
        started = true;
        if (data.team !== null) {
          session.dispose();
          session = startSession(ctx, true, data.team);
        }
        return;
      }
      if (data.type !== 'advance' || !started) throw Error('Unexpected worker request');
      if ((event || exhibition) && data.orders.length) throw Error('Weekend orders are locked');
      const packet = session.advance(data.tick, data.orders);
      send(packet, packet.frames.map(f => f.frame.buffer));
      if (packet.result) session.dispose();
    } catch (error) {
      session.dispose();
      fail(error);
    }
  };
  send({ type: 'ready', info: session.info, frame: session.initial() });
}
self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  if (data.type !== 'init') return fail('Expected session settings');
  self.onmessage = null;
  void (data.world ? runWorld(data.world) : run(data.strategy, data.ref, data.trial)).catch(fail);
};
