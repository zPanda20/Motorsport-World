// The career in the browser: which save is open, which page is shown, and the three ways the
// world changes (time passes, a decision, a race). The pages themselves are in pages/.
import { check, decide, finishRace, openRace, data } from '../../universe/api.ts';
import type { AdvanceTo, Decision, Id, RaceOrder, RaceTicket, StopReason, Verdict, World } from '../../universe/types.ts';
import type { SaveStore } from '../../storage/careers.ts';
import { raceScreens } from '../raceScreens.ts';
import { dateText, money, teamsOfPlayer } from './format.ts';
import { html, none, type Html } from './html.ts';
import type { ClockReply, ClockRequest } from './clock.worker.ts';
import type { Page, PageView, Render, Ui } from './page.ts';
import { waitingFor } from './owner.ts';
import { pages, tabs } from './pages/index.ts';
import { startPage } from './pages/start.ts';
import { setUp, single, type Single } from './pages/single.ts';
import { logo, pageStyle, posterStyle, ground, tint } from './art.ts';
import { showFaces } from './portraits/faces.ts';
import { drawStage, PLAIN } from './stage.ts';
import { raceAhead } from './ahead.ts';
import '@fontsource/anton/latin.css';
import '@fontsource/anton/latin-ext.css';
import '@fontsource-variable/hanken-grotesk';
import './career.css';

type Action = () => void;
export function career(host: HTMLElement, store: SaveStore) {
  let world: World | undefined, saveId = '';
  let notice: { text: string; bad?: boolean; href?: string; old?: boolean } | undefined;   // shown until the player moves on
  let busy: { text: string; halt: boolean } | undefined;
  let actions: Action[] = [];
  let armed = '';                                         // a button that asks once more
  const uis = new Map<string, Ui>();
  let one: Single | undefined;                            // the race outside a career that was just watched
  let clock: Worker | undefined;
  const ahead = raceAhead();
  let saving = Promise.resolve();

  host.className = 'career';
  host.innerHTML = '<header></header><main tabindex="-1"></main>';
  const [header, main] = host.children as unknown as [HTMLElement, HTMLElement];
  // Outside the career's own element, so that its styles never reach a race screen.
  const raceHost = document.createElement('div');
  raceHost.className = 'race-host';
  raceHost.hidden = true;
  host.after(raceHost);

  const route = () => decodeURIComponent(location.hash.slice(1)).split('/').filter(Boolean);
  const go = (to: string) => { if (location.hash === '#' + to) render(); else location.hash = to; };
  const act = (action: Action) => actions.push(action) - 1;
  const fail = (error: unknown) => {
    busy = undefined;
    notice = { text: error instanceof Error ? error.message : String(error), bad: true };
    console.error(error);
    render();
  };

  /** Everything that changes the world ends here: show it and save it, in that order. */
  function commit(next: World) {
    world = next;
    const id = saveId;
    saving = saving.then(async () => { if (id) await store.write(id, next); })
      .catch(error => fail(Error('Not saved: ' + (error instanceof Error ? error.message : error))));
  }

  // ── time ──
  function ask(request: ClockRequest, done: (reply: Extract<ClockReply, { type: 'done' }>) => void) {
    clock ??= new Worker(new URL('./clock.worker.ts', import.meta.url), { type: 'module' });
    clock.onerror = e => { clock?.terminate(); clock = undefined; fail(Error(e.message || 'Time could not pass')); };
    clock.onmessage = ({ data: reply }: MessageEvent<ClockReply>) => {
      if (reply.type === 'error') return fail(Error(reply.message));
      if (reply.type === 'progress') {
        if (busy) busy.text = dateText(reply.date);
        const text = header.querySelector('.busy output');
        if (text) text.textContent = busy?.text ?? '';
        return;
      }
      busy = undefined;
      done(reply);
    };
    clock.postMessage(request);
  }
  function pass(to: AdvanceTo) {
    if (!world || busy) return;
    const year = world.date.year;
    ahead.rest();
    notice = undefined;
    busy = { text: dateText(world.date), halt: to.until !== 'next-event' };
    render();
    ask({ type: 'advance', world, to }, ({ world: next, stopped, ticket }) => {
      commit(next);
      if (stopped && !ticket) notice = { text: reasonText(next, stopped), href: hrefFor(stopped) };
      const ended = next.history.seasons.some(s => s.year === year);
      if (ticket) go('race/' + ticket.setup.eventId);
      else if (stopped?.kind === 'season-end' || next.phase === 'winter' && ended) go('season/' + (next.phase === 'winter' ? next.date.year : year));
      else render();
    });
  }

  // ── races ──
  async function race(eventId: Id, mode: 'calls' | 'watch' | 'staff') {
    if (!world || busy) return;
    const before = world;
    const ticket = openRace(before, eventId, mode === 'calls' ? 'calls' : 'watch');
    const event = before.calendar.find(e => e.id === eventId);
    const finished = (next: World) => { commit(next); notice = undefined; go('result/' + eventId); };
    const byStaff = (orders: RaceOrder[] = []) => {
      busy = { text: 'Racing: ' + (event?.name ?? eventId) + '. A long race can take a minute or two', halt: false };
      render();
      return ahead.run(ticket.setup, orders).then(result => { busy = undefined; finished(finishRace(before, ticket, result)); });
    };
    if (mode === 'staff') return byStaff();
    const exit = await show(ticket, before);
    if (exit.result) finished(finishRace(before, ticket, { ...exit.result, orders: exit.orders }));
    else await byStaff(exit.orders);
  }
  /** One race outside a career. Its world is thrown away, so nothing is saved. */
  async function alone({ world: own, ticket }: Single) {
    if (busy) return;
    notice = undefined;
    // Every start is another race, with the same cars and drivers.
    const fresh = { ...ticket, setup: { ...ticket.setup, seed: Math.floor(Math.random() * 2 ** 31) } };
    const exit = await show(fresh, own);
    one = exit.result && { world: finishRace(own, fresh, { ...exit.result, orders: exit.orders }), ticket: fresh };
    if (!one) notice = { text: 'You left before the end, so there is no result.' };
    render();
    scrollTo(0, 0);
  }
  /** Open the race screen of a ticket, and wait until it is over or the player leaves. */
  async function show(ticket: RaceTicket, from: World) {
    ahead.rest();
    const load = raceScreens[ticket.screen];
    if (!load) throw Error('This series has no race to watch yet. Let your staff run it.');
    busy = { text: 'Race open', halt: false };
    raceHost.hidden = false;
    header.hidden = main.hidden = true;
    try {
      return await (await load()).open(ticket, raceHost, { data, world: from });
    } finally {
      busy = undefined;
      raceHost.replaceChildren();
      raceHost.hidden = true;
      header.hidden = main.hidden = false;
    }
  }

  // ── what a page may use ──
  function button(label: string | Html, action: Action, { main: big = false, title = '', disabled = false } = {}) {
    return html`<button data-act="${act(action)}" class="${big ? 'main' : ''}" title="${title}"${disabled || busy ? html` disabled` : none}>${label}</button>`;
  }
  function pageFor(w: World, name: string, args: string[]): Page {
    const key = name;
    if (!uis.has(key)) uis.set(key, {});
    const ui = uis.get(key)!;
    return {
      world: w, data, args, ui,
      check: decision => check(w, decision),
      toggle(label, on, decision, { className = '', title = '' } = {}) {
        return html`<button class="${className}" title="${title}" aria-pressed="${on ? 'true' : 'false'}" data-act="${act(() => { commit(decide(w, decision)); render(); })}"${busy ? html` disabled` : none}>${label}</button>`;
      },
      decide(label, decision: Decision, { quiet, then, confirm } = {}) {
        // The player's own switches are always allowed.
        const verdict: Verdict = decision.type.startsWith('player/') ? { ok: true } : check(w, decision);
        if (!verdict.ok) return html`<span class="decision"><button disabled>${label}</button>${quiet ? none : html`<small>${verdict.reason}</small>`}</span>`;
        const id = JSON.stringify(decision), sure = confirm && armed !== id;
        return html`<span class="decision">${button(confirm && !sure ? confirm : label, () => {
          if (sure) { armed = id; return render(); }
          armed = '';
          commit(decide(w, decision));
          notice = { text: 'Done: ' + label };
          if (then) go(then); else render();
        }, { main: Boolean(confirm && !sure) })}${quiet ? none : html`<small>${[verdict.cost ? money(verdict.cost) : '', verdict.note ?? ''].filter(Boolean).join(' · ')}</small>`}</span>`;
      },
      advance: (label, to, options) => button(label, () => pass(to), options),
      race: (label, id, mode, options) => button(label, () => void race(id, mode).catch(fail), options),
      select(name, options, label) {
        const chosen = options.some(([v]) => v === ui[name]) ? ui[name] : options[0]?.[0];
        return html`<label class="pick"><span>${label}</span><select data-ui="${name}">${options.map(([v, text]) =>
          html`<option value="${v}"${v === chosen ? html` selected` : none}>${text}</option>`)}</select></label>`;
      },
    };
  }

  // ── drawing ──
  function head(w: World, page: Page, name: string) {
    const teams = teamsOfPlayer(w);
    const waiting = waitingFor(w).length;
    const own = name === 'team' && w.player.orgIds.includes(page.args[0]);
    const group = own ? 'mine' : tabs.find(t => t.also?.includes(name))?.id ?? name;
    const shown = tabs.filter(t => !t.owner || teams.length);
    return html`<div class="bar">
      <a class="badge" href="#home" style="${posterStyle(teams[0]?.colours ?? PLAIN)}" aria-label="Dashboard">${teams.length && logo(w, teams[0].id, ground(teams[0].colours)).text ? logo(w, teams[0].id, ground(teams[0].colours)) : html`<strong>${teams[0]?.short ?? 'MW'}</strong>`}</a>
      <nav aria-label="Career">${shown.map(t =>
        html`<a href="#${t.id}"${group === t.id ? html` aria-current="page"` : none}><span>${t.name}</span>${t.id === 'home' && waiting ? html`<b>${waiting}</b>` : none}</a>`)}</nav>
      <div class="state"><strong>${dateText(w.date)}</strong>${teams.length ? html`<a href="#money">${money(teams.reduce((sum, t) => sum + t.money, 0))}${teams.length > 1 ? ' in ' + teams.length + ' teams' : ''}</a>` : html`<span>${w.phase === 'winter' ? 'Off-season' : 'Spectator'}</span>`}</div>
      <div class="time">${busy ? html`<span class="busy"><output>${busy.text}</output>${busy.halt ? html`<button data-halt>Stop here</button>` : none}</span>` : html`
        ${page.advance('Skip ahead', { until: 'stop' }, { title: 'Let time pass until something you chose stops it' })}
        ${page.advance(html`Next event <kbd>Space</kbd>`, { until: 'next-event' }, { main: true, title: 'Go to the next race weekend or thing that needs you' })}`}
      </div></div>
      ${notice ? html`<p class="notice${notice.bad ? ' bad' : ''}" role="status">${notice.text} ${notice.href ? html`<a href="#${notice.href}">Open</a>` : none}<button data-dismiss aria-label="Dismiss">×</button></p>` : none}`;
  }
  let shown = '';
  function render() {
    const [name = world ? 'home' : 'saves', ...args] = route();
    actions = [];
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.ui;
    if (name === 'single') return drawSingle();
    one = undefined;
    if (name === 'playlist') return drawPlaylist();
    if (!world || name === 'saves') {
      header.innerHTML = notice ? String(html`<p class="notice${notice.bad ? ' bad' : ''}" role="status">${notice.text}</p>`) : '';
      if (!uis.has('saves')) uis.set('saves', {});
      void startPage({ host: main, store, ui: uis.get('saves')!, open, fail }).catch(fail);
      document.title = 'Motorsport World';
      shown = 'saves';
      return;
    }
    const known = Object.hasOwn(pages, name) ? name : 'home';
    const page = pageFor(world, known, args);
    let view: PageView;
    try { view = (pages[known] as Render)(page); }
    catch (error) {
      console.error(error);
      view = { title: 'This page failed', body: html`<p class="empty">${error instanceof Error ? error.message : String(error)}</p>` };
    }
    header.innerHTML = String(head(world, page, known));
    if (notice) notice.old = true;
    if (view.ahead && !busy) ahead.prepare(view.ahead);
    const aside = main.querySelector('.wider')?.scrollLeft ?? 0;
    main.innerHTML = String(html`${drawStage(world, view.title, view.stage)}<div class="content">${view.body}</div>`);
    tint(host);
    showFaces(host, world);
    host.style.cssText = pageStyle(teamsOfPlayer(world)[0]?.colours ?? PLAIN);
    main.inert = Boolean(busy);
    document.title = view.title + ' · Motorsport World';
    const now = known + '/' + args.join('/');
    // A new page comes in with a move. A page that only changes doesn't.
    main.classList.toggle('enter', now !== shown);
    // On a small screen the season slides sideways: it starts at today, and stays put while races are picked.
    const wider = main.querySelector<HTMLElement>('.wider'), today = wider?.querySelector<HTMLElement>('td.today');
    if (wider && wider.scrollWidth - wider.clientWidth > 120) wider.scrollLeft = now === shown ? aside : (today?.offsetLeft ?? 0) - (wider.querySelector<HTMLElement>('tbody th')?.offsetWidth ?? 0) - 40;
    if (now !== shown) { scrollTo(0, 0); shown = now; }
    else if (focus) {
      const field = main.querySelector<HTMLInputElement>('[data-ui="' + CSS.escape(focus) + '"]');
      field?.focus();
      if (field instanceof HTMLInputElement && (field.type === 'text' || field.type === 'search')) field.setSelectionRange?.(field.value.length, field.value.length);
    }
  }
  /** The race outside a career has the frame of the career, but none of its pages. */
  function drawSingle() {
    if (!uis.has('single')) uis.set('single', {});
    const ui = uis.get('single')!;
    if (ui.done === '') { one = undefined; delete ui.done; }
    main.oninput = main.onchange = main.onclick = main.onsubmit = null;   // the first page's
    const watch = (label: string, made: Single) => button(label, () => void alone(made).catch(fail), { main: true });
    const w = one?.world ?? setUp(ui).made.world;
    const view = single(pageFor(w, 'single', []), ui, watch, one);
    header.innerHTML = String(html`<div class="bar"><a class="badge" href="#${world ? 'home' : 'saves'}" style="${posterStyle(PLAIN)}" aria-label="Back"><strong>MW</strong></a>
      <nav><a href="#${world ? 'home' : 'saves'}"><span>${world ? 'Back to your career' : 'Back to the start'}</span></a><a href="#single" aria-current="page"><span>One race</span></a></nav></div>
      ${notice ? html`<p class="notice${notice.bad ? ' bad' : ''}" role="status">${notice.text}<button data-dismiss aria-label="Dismiss">×</button></p>` : none}`);
    if (notice) notice.old = true;
    main.innerHTML = String(html`${drawStage(w, view.title, view.stage)}<div class="content">${view.body}</div>`);
    tint(host);
    host.style.cssText = pageStyle(PLAIN);
    main.inert = false;
    document.title = view.title + ' · Motorsport World';
    const now = 'single/' + Boolean(one);
    main.classList.toggle('enter', now !== shown);
    if (now !== shown) { scrollTo(0, 0); shown = now; }
  }
  /** The playlist has a page and a player of its own (src/view/playlist/). */
  function drawPlaylist() {
    if (shown === 'playlist') return;
    shown = 'playlist';
    main.oninput = main.onchange = main.onclick = main.onsubmit = null;
    header.innerHTML = String(html`<div class="bar"><a class="badge" href="#${world ? 'home' : 'saves'}" style="${posterStyle(PLAIN)}" aria-label="Back"><strong>MW</strong></a>
      <nav><a href="#${world ? 'home' : 'saves'}"><span>${world ? 'Back to your career' : 'Back to the start'}</span></a><a href="#playlist" aria-current="page"><span>The playlist</span></a></nav></div>`);
    host.style.cssText = pageStyle(PLAIN);
    main.inert = false;
    main.innerHTML = '<div></div>';
    document.title = 'The playlist · Motorsport World';
    void import('../playlist/player.ts').then(m => { if (shown === 'playlist') m.playlistPage(main.firstElementChild as HTMLElement); }).catch(fail);
  }
  async function open(id: string, loaded?: World) {
    await saving;
    world = loaded ?? await store.load(id);
    saveId = id;
    notice = undefined;
    uis.clear();
    go('home');
  }

  host.addEventListener('click', e => {
    const target = (e.target as HTMLElement).closest<HTMLElement>('button,tr[data-set]');
    if (!target || (e.target as HTMLElement).closest('a')) return;
    if (target.dataset.halt !== undefined) return clock?.postMessage({ type: 'halt' } satisfies ClockRequest);
    if (target.dataset.dismiss !== undefined) { notice = undefined; return render(); }
    if (target.dataset.set) {
      const [key, ...value] = target.dataset.set.split('=');
      uis.get(route()[0] ?? 'home')![key] = value.join('=');
      return render();
    }
    const action = target.dataset.act;
    if (action !== undefined) try { actions[Number(action)]?.(); } catch (error) { fail(error); }
  });
  host.addEventListener('input', e => {
    const field = e.target as HTMLInputElement | HTMLSelectElement;
    if (!field.dataset.ui || shown === 'saves') return;
    uis.get(route()[0] ?? 'home')![field.dataset.ui] = field instanceof HTMLInputElement && field.type === 'checkbox' ? (field.checked ? '1' : '') : field.value;
    render();
  });
  addEventListener('hashchange', () => { armed = ''; if (notice?.old) notice = undefined; render(); });
  // Space goes on, 1 to 9 open the pages, Backspace goes back.
  addEventListener('keydown', e => {
    if (!world || busy || shown === 'saves' || shown.startsWith('single') || shown === 'playlist' || !raceHost.hidden || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const at = e.target as HTMLElement;
    if (at.closest('input:not([type=checkbox]),select,textarea') || e.key === ' ' && at.closest('button,a,input')) return;
    const links = [...header.querySelectorAll<HTMLAnchorElement>('nav a')];
    if (e.key === ' ') header.querySelector<HTMLButtonElement>('.time button.main')?.click();
    else if (/^[1-9]$/.test(e.key) && links[Number(e.key) - 1]) links[Number(e.key) - 1].click();
    else if (e.key === 'Backspace' && shown !== 'home/') history.back();
    else return;
    e.preventDefault();
  });
  // Closing the tab while a save is on its way would lose the last step.
  let pending = 0;
  const write = store.write.bind(store);
  store.write = async (...args) => { pending++; try { return await write(...args); } finally { pending--; } };
  addEventListener('beforeunload', e => { if (pending) e.preventDefault(); });
  render();
}

export function reasonText(world: World, stop: StopReason): string {
  if (stop.text) return stop.text;
  const event = stop.eventId && world.calendar.find(e => e.id === stop.eventId);
  const names: Record<StopReason['kind'], string> = {
    'my-race': 'Your team races this week', 'crown-jewel': 'A crown jewel race is up', 'contract-expiring': 'A contract is about to end',
    offer: 'You have an offer', injury: 'A driver is injured', 'rule-change': 'A series changes its rules', 'season-end': 'The season is over',
    'money-low': 'A team is running out of money', promotion: 'Promotion is on offer', date: 'Here is the date you picked', event: 'Next event', decision: 'A decision is waiting',
  };
  return names[stop.kind] + (event ? ': ' + event.name : '');
}
function hrefFor(stop: StopReason) {
  return stop.kind === 'my-race' || stop.kind === 'crown-jewel' || stop.kind === 'event' ? stop.eventId && 'result/' + stop.eventId
    : stop.kind === 'season-end' ? 'season/' + stop.date.year : stop.kind === 'date' ? undefined : 'home';
}
