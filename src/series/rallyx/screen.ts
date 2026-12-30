// The RallyX race screen: one event of heats, quarter-finals, semi-finals, Last Chance and final.
// A watched race plays in RallyX's own broadcast (public/rallyx/race.html, built unchanged by
// scripts/rallyx.ts), through RallyX's own hand-off: the race goes into sessionStorage, the
// broadcast plays it and leaves its outcome there. Races the player skips run in RallyX's race
// code without a picture. Both give the same result.
import type { RaceScreen, RaceScreenExit } from '../../universe/screen.ts';
import type { RaceOrder } from '../../universe/types.ts';
import { callsOrder, raceKey, record, resultOf, setCalls, specOf, startEvent, stateOf, type EventRun } from './event.ts';
import { rx, type RxCalls, type RxOutcome, type RxRace, type RxSpec } from './upstream.ts';

const PENDING = 'rx.pendingRace', OUTCOME = 'rx.raceOutcome';
const site = () => new URL('rallyx/', new URL(import.meta.env.BASE_URL, window.location.href)).href;

const CSS = `
.rxe{position:absolute;inset:0;display:flex;flex-direction:column;background:#0d1117;color:#e8edf2;font:14px/1.4 system-ui,sans-serif;overflow:hidden}
.rxe header{display:flex;gap:16px;align-items:baseline;padding:12px 18px;border-bottom:1px solid #263041}
.rxe h1{font-size:18px;margin:0}.rxe h2{font-size:13px;margin:0 0 6px;text-transform:uppercase;letter-spacing:.06em;color:#8fa3b8}
.rxe main{flex:1;display:grid;grid-template-columns:260px 1fr 300px;gap:0;min-height:0}
.rxe section{padding:14px 18px;overflow:auto;border-right:1px solid #263041}
.rxe ol,.rxe ul{margin:0;padding:0;list-style:none}
.rxe li{display:flex;gap:8px;padding:2px 0;white-space:nowrap}
.rxe li.mine{color:#ffd166;font-weight:600}.rxe li.done{color:#8fa3b8}.rxe li.next{color:#fff;font-weight:600}
.rxe .pos{width:24px;text-align:right;color:#8fa3b8}.rxe .pts{margin-left:auto;color:#8fa3b8}
.rxe button{font:inherit;padding:8px 14px;border-radius:6px;border:1px solid #3a4a61;background:#1a2433;color:inherit;cursor:pointer}
.rxe button.go{background:#e5383b;border-color:#e5383b;color:#fff;font-weight:600}.rxe button:disabled{opacity:.5;cursor:default}
.rxe .bar{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}
.rxe fieldset{border:1px solid #263041;border-radius:6px;margin:10px 0;padding:8px 10px}.rxe legend{color:#ffd166}
.rxe label{display:flex;justify-content:space-between;gap:8px;margin:3px 0}.rxe select{font:inherit;background:#1a2433;color:inherit;border:1px solid #3a4a61;border-radius:4px}
.rxe iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000}
`;

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export const rallyxScreen: RaceScreen = {
  id: 'rallyx',
  open(ticket, host, opts) {
    return new Promise<RaceScreenExit>((resolve, reject) => {
      const orders: RaceOrder[] = [];
      let run: EventRun;
      try { run = startEvent(ticket.setup, orders, opts.data); } catch (err) { reject(err); return; }
      const calls = ticket.mode === 'calls';
      const mine = new Set(ticket.setup.entries.filter(e => e.player || ticket.orgIds.includes(e.orgId)).map(e => e.entryId));
      const name = (id: string) => run.byId.get(id)!.drivers[0].name;
      const team = (id: string) => run.byId.get(id)!.team.short;
      const track = rx.TRACKS.find(t => t.id === run.trackKey)!;

      const root = document.createElement('div');
      root.className = 'rxe';
      const style = document.createElement('style');
      style.textContent = CSS;
      host.append(style, root);
      const close = (exit: RaceScreenExit) => { root.remove(); style.remove(); resolve(exit); };
      const finish = () => close({ result: resultOf(run, calls && orders.length ? 'played' : 'watched', orders), orders });
      let busy = false;

      /** What the staff would call for this car: RallyX's own AI calls, exactly as a skipped race uses them. */
      const staffCalls = (race: RxRace, entryId: string): RxCalls => specOf(run, race).entries.find(e => e.driver.id === entryId)!.calls;

      const simulate = async (race: RxRace) => { record(run, race, await rx.runSpec(specOf(run, race))); };
      const skipWhile = async (keepGoing: (race: RxRace) => boolean) => {
        busy = true; draw();
        for (let race = stateOf(run).nextRace; race && keepGoing(race); race = stateOf(run).nextRace) {
          await simulate(race);
          draw();
          await new Promise(r => setTimeout(r));   // let the page breathe between races
        }
        busy = false; draw();
      };

      const watch = (race: RxRace) => {
        const spec: RxSpec = { ...specOf(run, race, 'about:blank'), eventName: `${ticket.setup.eventId.split('-')[0]} · ${rx.trackName(track)}` };
        sessionStorage.removeItem(OUTCOME);
        sessionStorage.setItem(PENDING, JSON.stringify(spec));
        const frame = document.createElement('iframe');
        frame.allow = 'autoplay; fullscreen';
        frame.src = site() + 'race.html?spec=pending';
        // RallyX's broadcast saves the outcome and then leaves for the spec's return address.
        frame.addEventListener('load', () => {
          const raw = sessionStorage.getItem(OUTCOME);
          if (!raw) return;
          sessionStorage.removeItem(OUTCOME);
          sessionStorage.removeItem(PENDING);
          frame.remove();
          const outcome = JSON.parse(raw) as RxOutcome;
          if (outcome.specId === race.id && !race.result) record(run, race, outcome);
          draw();
        });
        root.append(frame);
      };

      function callsForm(race: RxRace): HTMLElement {
        const box = document.createElement('div');
        const key = raceKey(run, race.id);
        for (const id of race.grid!.filter(g => mine.has(g))) {
          const staff = staffCalls(race, id);
          const now = run.calls[key]?.[id] ?? staff;
          const set = (change: (c: RxCalls) => void) => {
            const next: RxCalls = structuredClone(run.calls[key]?.[id] ?? staff);
            change(next);
            const order = callsOrder(id, key, next);
            const old = orders.findIndex(o => o.entryId === id && (o.value as { race: string }).race === key);
            if (old >= 0) orders.splice(old, 1);
            orders.push(order);
            setCalls(run, order);
          };
          const field = document.createElement('fieldset');
          field.innerHTML = `<legend>${esc(name(id))} · P${race.grid!.indexOf(id) + 1} on the grid</legend>`;
          const pick = (label: string, value: string, options: [string, string][], apply: (c: RxCalls, v: string) => void) => {
            const row = document.createElement('label');
            row.textContent = label;
            const select = document.createElement('select');
            // The staff's setup can sit between the steps offered here.
            if (!options.some(([v]) => v === value)) select.add(new Option(`Staff's pick (${value})`, value, false, true));
            for (const [v, text] of options) select.add(new Option(text, v, false, v === value));
            select.onchange = () => set(c => apply(c, select.value));
            row.append(select);
            field.append(row);
          };
          pick('Joker lap', now.joker, [['early', 'Early'], ['mid', 'Middle'], ['late', 'Late'], ['reactive', 'When it pays']], (c, v) => { c.joker = v as RxCalls['joker']; });
          pick('Aggression', now.aggression, [['clean', 'Clean'], ['balanced', 'Balanced'], ['elbows', 'Elbows out']], (c, v) => { c.aggression = v as RxCalls['aggression']; });
          pick('Start', now.start, [['safe', 'Safe'], ['normal', 'Normal'], ['big', 'Big launch']], (c, v) => { c.start = v as RxCalls['start']; });
          pick('Tyres', now.tyres, [['dry', 'Dry'], ['wet', 'Wet']], (c, v) => { c.tyres = v as RxCalls['tyres']; });
          pick('Setup for', String(Math.round(now.setup.surfaceBias * 100) / 100), [['-1', 'Gravel'], ['-0.5', 'More gravel'], ['0', 'Both'], ['0.5', 'More tarmac'], ['1', 'Tarmac']], (c, v) => { c.setup.surfaceBias = Number(v); });
          pick('Suspension', String(Math.round(now.setup.suspension * 100) / 100), [['-1', 'Soft, for jumps'], ['-0.5', 'Softer'], ['0', 'Middle'], ['0.5', 'Stiffer'], ['1', 'Stiff']], (c, v) => { c.setup.suspension = Number(v); });
          box.append(field);
        }
        return box;
      }

      function draw() {
        const frame = root.querySelector('iframe');
        const state = stateOf(run);
        const next = state.nextRace;
        root.replaceChildren(...(frame ? [frame] : []));
        const head = document.createElement('header');
        head.innerHTML = `<h1>${esc(rx.trackName(track))}</h1><span>${run.entered.length} cars · ${esc(run.weather)}${calls ? ' · your calls' : ' · watching'}</span>`;
        const main = document.createElement('main');
        // Left: the stages and their races.
        const left = document.createElement('section');
        left.innerHTML = '<h2>The event</h2>' + state.stages.map(s => `<h2 style="margin-top:10px">${esc(s.name)}</h2><ul>` + s.races.map(r => {
          const win = r.result ? ` · ${esc(name(r.result[0].driverId))}` : '';
          const cls = r.result ? 'done' : r.id === next?.id ? 'next' : '';
          const yours = r.grid?.some(g => mine.has(g)) ? ' ★' : '';
          return `<li class="${cls}">${esc(r.name.replace(/^.*· /, ''))}${yours}${win}</li>`;
        }).join('') + '</ul>').join('');
        // Middle: the next race, or the final classification.
        const mid = document.createElement('section');
        if (next) {
          mid.innerHTML = `<h2>Next</h2><h1>${esc(next.name)}</h1><p>${next.laps} laps · ${next.grid!.length} cars</p>`;
          const bar = document.createElement('div');
          bar.className = 'bar';
          const button = (text: string, act: () => void, cls = '') => {
            const b = document.createElement('button');
            b.textContent = text; b.className = cls; b.disabled = busy; b.onclick = act;
            bar.append(b);
          };
          const yours = (r: RxRace) => r.grid!.some(g => mine.has(g));
          button('Watch this race', () => watch(next), 'go');
          button('Skip this race', () => void skipWhile(r => r.id === next.id));
          if (mine.size && !yours(next)) button('Skip to my next race', () => void skipWhile(r => !yours(r)));
          if (next.round !== 'final') button('Skip to the final', () => void skipWhile(r => r.round !== 'final'));
          button('Skip the event', () => void skipWhile(() => true).then(finish));
          mid.append(bar);
          const grid = document.createElement('ol');
          grid.innerHTML = next.grid!.map((id, i) => `<li class="${mine.has(id) ? 'mine' : ''}"><span class="pos">${i + 1}</span>${esc(name(id))}<span class="pts">${esc(team(id))}</span></li>`).join('');
          mid.append(grid);
          if (calls && yours(next)) mid.append(callsForm(next));
        } else {
          const c = state.classification!;
          mid.innerHTML = `<h2>Result</h2><h1>${esc(name(c[0].driverId))} wins</h1>`;
          const bar = document.createElement('div');
          bar.className = 'bar';
          const b = document.createElement('button');
          b.textContent = 'Continue'; b.className = 'go'; b.onclick = finish;
          bar.append(b);
          const list = document.createElement('ol');
          list.innerHTML = c.map(x => `<li class="${mine.has(x.driverId) ? 'mine' : ''}"><span class="pos">${x.position}</span>${esc(name(x.driverId))}<span class="pts">${x.points} pts</span></li>`).join('');
          mid.append(bar, list);
        }
        // Right: the event ranking so far.
        const right = document.createElement('section');
        const ranking = state.eventRanking ?? state.heatRanking;
        right.innerHTML = '<h2>Event points</h2><ol>' + ranking.slice(0, 40).map(x => `<li class="${mine.has(x.driverId) ? 'mine' : ''}"><span class="pos">${x.rank}</span>${esc(name(x.driverId))}<span class="pts">${x.points}</span></li>`).join('') + '</ol>';
        const leave = document.createElement('button');
        leave.textContent = 'Leave the event';
        leave.style.marginLeft = 'auto';
        leave.disabled = busy;
        // The world finishes the event in the background, with the calls made so far.
        leave.onclick = () => close({ orders });
        head.append(leave);
        main.append(left, mid, right);
        root.append(head, main);
      }

      if (getComputedStyle(host).position === 'static') host.style.position = 'relative';
      if (opts.skip) void skipWhile(() => true).then(finish); else draw();
    });
  },
};
