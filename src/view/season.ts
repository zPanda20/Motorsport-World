import { eventFor } from '../race/championship.ts';
import type { Reply } from '../race/seasonWorker.ts';
import { commit, load } from '../storage/season.ts';
import { newSeason, resolve, type RaceStage, type Season } from '../world/season.ts';
import { renderSeason } from './championship.ts';

const host = document.createElement('div');
const status = document.createElement('output');
status.id = 'save-status';
status.setAttribute('aria-live', 'polite');
const stop = document.createElement('button');
stop.textContent = 'Stop after session';
stop.hidden = true;
document.body.append(status, stop, host);
const worker = new Worker(new URL('../race/seasonWorker.ts', import.meta.url), { type: 'module' });

function fail(error: unknown) {
  host.inert = true;
  stop.hidden = true;
  status.textContent = 'Unable to continue · ' + String(error) + ' ';
  const reload = document.createElement('a');
  reload.href = location.pathname;
  reload.textContent = 'Reload last save';
  status.append(reload);
  console.error(error);
}

async function open() {
  let { revision, season } = await load();
  let auto = false;
  let busy = false;
  let label = '';
  function watch(round: number, stage: RaceStage) {
    location.assign('?watch=' + round + '-' + stage + '&rev=' + revision);
  }
  async function save(next: Season) {
    revision = await commit(next, revision);
    season = next;
    busy = false;
    display();
    if (auto && season.next) run();
  }
  function run() {
    if (busy || !season.next) return;
    const event = eventFor(season.size, season.weekends.at(-1)!, season.next);
    busy = host.inert = true;
    stop.hidden = !auto;
    label = event.track + ' · ' + ({ a: 'heat A', b: 'heat B', practice: 'practice', qualifying: 'qualifying', feature: 'feature' })[event.stage];
    status.textContent = 'Preparing ' + label + '…';
    worker.postMessage(event);
  }
  function display() {
    stop.hidden = true;
    host.inert = false;
    status.textContent = revision ? 'Saved on this browser · ' + season.log.length + ' sessions complete' :
      'Autosaves on this browser after each session';
    renderSeason(host, season, {
      next(watched) {
        if (watched) watch(season.weekends.length - 1, season.next as RaceStage);
        else run();
      },
      replay: watch,
      auto() { auto = true; run(); },
      reset(size) {
        auto = false;
        busy = host.inert = true;
        void save(newSeason(size)).catch(fail);
      },
    });
  }
  stop.onclick = () => { auto = false; stop.hidden = true; };
  worker.onerror = e => fail(e.message);
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if ('error' in data) return fail(data.error);
    if ('progress' in data) {
      status.textContent = 'Simulating ' + label + ' · ' + Math.round(data.progress * 100) + '%';
      return;
    }
    try { void save(resolve(season, data.report)).catch(fail); }
    catch (error) { fail(error); }
  };
  display();
}
void open().catch(fail);
