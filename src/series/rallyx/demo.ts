// A RallyX event on its own, without a career: /src/series/rallyx/demo.html?region=europe&team=audi-sport&mode=calls
// For trying the screen while the world is being built. The result is checked against the runner.
import type { RaceTicket } from '../../universe/types.ts';
import { rallyxRunner } from './runner.ts';
import { sampleData, sampleSetup } from './sample.ts';
import { rallyxScreen } from './screen.ts';

const q = new URLSearchParams(location.search);
const data = sampleData();
const team = q.get('team') ?? 'audi-sport';
const setup = sampleSetup(q.get('region') ?? 'europe', { seed: Number(q.get('seed') ?? 1001), round: Number(q.get('round') ?? 1), player: team, weather: (q.get('weather') ?? 'dry') as 'dry' });
const ticket: RaceTicket = { setup, revision: 0, screen: 'rallyx', mode: q.get('mode') === 'watch' ? 'watch' : 'calls', orgIds: ['org-' + team] };
const host = document.getElementById('host')!;
const exit = await rallyxScreen.open(ticket, host, { data, skip: q.has('skip') });
const again = await rallyxRunner.run(setup, exit.orders, data);
const same = exit.result ? exit.result.checksum === again.checksum : null;
Object.assign(window, { rallyxExit: exit, rallyxSame: same });
host.innerHTML = `<pre style="color:#e8edf2;padding:20px;font:14px monospace">${exit.result ? `Event over: ${exit.result.source}, checksum ${exit.result.checksum}\nThe same event without a picture: ${again.checksum} (${same ? 'identical' : 'DIFFERENT'})\nCalls made: ${exit.orders.length}` : 'Left early'}</pre>`;
