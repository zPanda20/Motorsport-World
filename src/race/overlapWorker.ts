import { openRound, type RoundRef } from '../storage/overlap.ts';
import { delegate, startPair } from './overlap.ts';
import type { WorkerReply, WorkerRequest } from './protocol.ts';

function send(packet: WorkerReply) {
  const transfer = packet.type === 'frames' ? packet.frames.map(f => f.frame.buffer) : [];
  self.postMessage(packet, { transfer });
}
function fail(error: unknown) { send({ type: 'error', message: String(error) }); }

async function run(message: WorkerRequest | { type: 'delegate'; ref: RoundRef }) {
  if (message.type === 'delegate') {
    const round = await openRound(message.ref);
    if (round.replay) throw Error('Date already scored');
    self.postMessage({ type: 'complete', pair: await delegate(round.events) });
    return;
  }
  if (message.type !== 'init' || !message.overlap || message.strategy || message.ref || message.trial)
    throw Error('Expected paired session');
  const { events, ref } = await openRound(message.overlap);
  const session = await startPair(events, ref.series, true);
  self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
    try {
      if (data.type !== 'advance' || data.orders.length) throw Error('Crew decisions are locked');
      const packet = session.advance(data.tick);
      send(packet);
      if (packet.result) session.dispose();
    } catch (error) {
      session.dispose();
      fail(error);
    }
  };
  send({ type: 'ready', info: session.info, frame: session.initial() });
}

self.onmessage = ({ data }) => {
  self.onmessage = null;
  void run(data).catch(fail);
};
