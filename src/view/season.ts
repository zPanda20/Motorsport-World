import type { Request, Reply } from '../race/seasonWorker.ts';
import { commit, load } from '../storage/season.ts';
import { needsPlan, newSeason, resolve, startCareer, type RaceStage, type Season } from '../world/season.ts';
import type { Plan } from '../world/career.ts';
import { renderCareer } from './career.ts';
import { renderSeason } from './championship.ts';

const legacy = new URLSearchParams(location.search).has('m3');
const slot = legacy ? 'trial' : 'career';
const host = document.createElement('div');
const panel = document.createElement('div');
const status = document.createElement('output');
status.id = 'save-status';
status.setAttribute('aria-live', 'polite');
const stop = document.createElement('button');
stop.textContent = 'Stop after session';
stop.hidden = true;
document.body.append(status, stop, panel, host);
const worker = new Worker(new URL('../race/seasonWorker.ts', import.meta.url), { type: 'module' });
const post = (request: Request) => worker.postMessage(request);

function fail(error: unknown) {
  host.inert = panel.inert = true;
  stop.hidden = true;
  status.textContent = 'Unable to continue · ' + String(error) + ' ';
  const reload = document.createElement('a');
  reload.href = location.href;
  reload.textContent = 'Reload last save';
  status.append(reload);
  console.error(error);
}

async function open() {
  let { revision, season } = await load(slot);
  let auto = false;
  let weekendOnly = false;
  let label = '';
  function watch(round: number, stage: RaceStage) {
    location.assign('?' + (legacy ? 'm3&' : 'm4&') + 'watch=' + round + '-' + stage + '&rev=' + revision);
  }
  function block(message: string) {
    panel.inert = host.inert = true;
    status.textContent = message;
  }
  function updated() {
    if (auto && season.next && !(weekendOnly && needsPlan(season))) {
      if (needsPlan(season)) plan({});
      else run();
    } else display();
  }
  async function save(next: Season) {
    block('Saving…');
    revision = await commit(next, revision);
    season = next;
    updated();
  }
  function plan(plan: Plan) {
    block('Confirming weekend…');
    post({ type: 'plan', revision, plan });
  }
  function run() {
    if (!season.next) return;
    const round = season.weekends.length - 1;
    const stage = season.next;
    stop.hidden = !auto;
    label = season.weekends[round].track + ' · ' +
      ({ a: 'heat A', b: 'heat B', practice: 'practice', qualifying: 'qualifying', feature: 'feature' })[stage];
    block('Preparing ' + label + '…');
    post({ type: 'run', ref: { slot, revision, round, stage } });
  }
  function display() {
    auto = false;
    stop.hidden = true;
    panel.inert = host.inert = false;
    status.textContent = revision ? 'Saved on this browser · ' + season.log.length + ' sessions complete' :
      'Autosaves on this browser after each session';
    if (!legacy) {
      renderCareer(panel, season, {
        start(role) { void save(startCareer(role)).catch(fail); },
        plan,
      });
      if (!season.career) return;
    }
    renderSeason(host, season, {
      next(watched) {
        if (watched) watch(season.weekends.length - 1, season.next as RaceStage);
        else run();
      },
      replay: watch,
      auto(weekend) { auto = true; weekendOnly = weekend; run(); },
      reset(size) { void save(newSeason(size)).catch(fail); },
    });
  }
  stop.onclick = () => { auto = false; stop.hidden = true; };
  worker.onerror = e => fail(e.message);
  worker.onmessage = async ({ data }: MessageEvent<Reply>) => {
    try {
      if ('error' in data) return fail(data.error);
      if ('progress' in data) {
        status.textContent = 'Simulating ' + label + ' · ' + Math.round(data.progress * 100) + '%';
        return;
      }
      if ('locked' in data) {
        const saved = await load(slot);
        if (saved.revision !== data.locked) throw Error('Season changed in another tab.');
        ({ revision, season } = saved);
        updated();
      } else await save(resolve(season, data.report));
    } catch (error) { fail(error); }
  };
  display();
}
void open().catch(fail);
