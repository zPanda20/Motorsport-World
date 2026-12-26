import { prepareContext } from './context.ts';
import { startSession } from './session.ts';
import type { WorkerReply, WorkerRequest } from './protocol.ts';

function send(message: WorkerReply, transfer: Transferable[] = []) {
  self.postMessage(message, { transfer });
}
function fail(error: unknown) {
  send({ type: 'error', message: String(error) });
}

async function run() {
  const session = startSession(await prepareContext(), true);
  self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
    try {
      if (data.type !== 'advance') throw Error('Unexpected worker request');
      const packet = session.advance(data.tick);
      send(packet, packet.frames.map(f => f.frame.buffer));
      if (packet.result) session.dispose();
    } catch (error) {
      session.dispose();
      fail(error);
    }
  };
  send({ type: 'ready', info: session.info, frame: session.initial() });
}
void run().catch(fail);
