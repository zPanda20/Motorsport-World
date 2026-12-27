import { makes } from '../race/catalogue.ts';
import { decisions, prices, tyreFor, tyreSeats, type Decision, type Plan, type Role } from '../world/career.ts';
import { points } from '../world/scoring.ts';
import { entrants, needsPlan, type Season, type Weekend } from '../world/season.ts';

type Actions = { start(role: Role): void; plan(plan: Plan): void };
export const roles = {
  factory: 'Factory principal · BMW Works',
  independent: 'Independent principal · Gipfel Racing',
  manufacturer: 'Manufacturer director · BMW',
  spectator: 'Spectator · AI decisions',
};
const tracks = { hockenheim: 'Hockenheim', fuji: 'Fuji', spa: 'Spa' };
const names = { factory: 'BMW Works', independent: 'Gipfel', manufacturer: 'BMW programme' };
const tyres = { early: 'Push · pit at 46%', late: 'Balanced · pit at 56%', save: 'Save · no stop' };

export function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = '', id = '') {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (id) node.id = id;
  return node;
}

export function tools() {
  const row = element('div');
  row.className = 'tools';
  return row;
}

export function select(row: HTMLElement, id: string, title: string, options: Record<string, string>) {
  const label = element('label', title + ' ');
  const field = element('select', '', id);
  for (const [value, text] of Object.entries(options)) field.add(new Option(text, value));
  label.append(field);
  row.append(label);
  return field;
}

function explain(host: HTMLElement, d: Decision, view: Role, lead: string, principal?: Role) {
  const accounts = (Object.keys(names) as (keyof typeof names)[])
    .filter(key => view === 'spectator' || view === 'manufacturer' || view === key);
  const balance = accounts.map(key => names[key] + ' ' + d.before[key] + ' − ' + d.cost[key] +
    ' cost + ' + d.income[key] + ' income = ' + d.after[key]);
  const factory = { split: principal === 'factory' ? 'standard preparation' : 'split strategies', back: lead + ' +0.4%', request: 'support requested' };
  const support = { works: 'BMW Works +0.5%', gipfel: 'Gipfel +0.5%', none: 'held back' };
  const make = makes[d.supplier];
  host.append(element('p', balance.join(' · ') + ' trial units'),
    element('p', 'Works ' + factory[d.factory] + ' · Gipfel ' + make +
      (d.customer === 'coach' ? ' with coaching +0.3%' : ' without coaching') +
      ' · BMW support ' + support[d.support]));
  const why = element('details');
  why.append(element('summary', 'Decision notes'));
  if (principal && tyreSeats[principal].length) {
    const defaults = ['early', 'late', 'save'] as const;
    const selected = tyreSeats[principal].map(n => tyreFor(d, n) ?? (principal === 'factory' ? defaults[n - 1] : undefined));
    const plans = tyreSeats[principal].map((n, i) => {
      const choice = selected[i];
      return '#' + n + ' ' + (choice ? tyres[choice] : 'Crew');
    });
    host.append(element('p', 'Feature · ' + plans.join(' / ')));
    const stops = selected.filter(t => t && t !== 'save');
    if (new Set(stops).size < stops.length)
      host.append(element('p', 'Shared pit box · Matching stops risk a queue.'));
  }
  if (principal !== 'factory')
    why.append(element('p', 'Works feature plans · #1 Push and pit at 46% · #2 Balanced and pit at 56% · #3 Save and stay out.'));
  for (const reason of d.reasons) why.append(element('p', reason));
  host.append(why);
}

function leadName(s: Season) {
  return entrants(s).find(e => e.driver.number === 1)!.driver.name;
}

function prepare(host: HTMLElement, s: Season, actions: Actions) {
  const c = s.career!;
  const row = tools();
  const fields: HTMLSelectElement[] = [];
  function choice(key: keyof Plan, label: string, options: Record<string, string>) {
    fields.push(select(row, key, label, { '': 'Delegate to AI', ...options }));
  }
  if (c.role === 'factory') {
    choice('factory', c.terms ? 'Works preparation' : 'Works strategy', {
      split: c.terms ? 'Standard · free' : 'Split the three cars · free', back: 'Back #1 ' + leadName(s) + ' · ' + prices.back, request: 'Ask BMW for support · ' + prices.request,
    });
  } else if (c.role === 'independent') {
    if (!c.terms && !c.plans.length) choice('supplier', 'Season supplier', { bmw: 'BMW · ' + prices.bmw, mazda: 'Mazda · ' + prices.mazda });
    choice('customer', 'Driver spending', { base: 'No coaching · free', coach: 'Coach both drivers · ' + prices.coach });
  } else if (c.role === 'manufacturer') {
    choice('support', 'One support package', {
      works: 'BMW Works · ' + prices.works, gipfel: 'Gipfel Racing · ' + prices.gipfel, none: 'Keep the funds',
    });
  }
  if (c.terms && tyreSeats[c.role].length) {
    const seats = entrants(s);
    for (const n of tyreSeats[c.role]) {
      const driver = seats.find(e => e.driver.number === n)!.driver;
      choice(`tyre${n}`, 'Feature #' + n + ' ' + driver.name, tyres);
    }
  }
  const submit = element('button', c.role === 'spectator' ? 'Accept AI decisions' : 'Confirm weekend', 'commit');
  const preview = element('div', '', 'preview');
  preview.setAttribute('aria-live', 'polite');
  const plan = (): Plan => Object.fromEntries(fields.filter(f => f.value).map(f => [f.id, f.value]));
  function update() {
    preview.replaceChildren();
    try {
      const draft = { ...c, plans: [...c.plans, plan()] };
      explain(preview, decisions(draft, s.standings.payments).at(-1)!, c.role, leadName(s), c.terms && c.role);
      submit.disabled = false;
    } catch (err) {
      submit.disabled = true;
      preview.append(element('p', err instanceof Error ? err.message : String(err)));
    }
  }
  for (const field of fields) field.onchange = update;
  submit.onclick = () => actions.plan(plan());
  row.append(submit);
  host.append(element('p', tracks[s.weekends.at(-1)!.track] + ' · Confirm before practice. ' +
    'AI covers delegated decisions. Pace bonuses apply this weekend.'), row, preview);
  update();
}

function debrief(host: HTMLElement, w: Weekend, season: Season, view: Role) {
  const scroll = element('div');
  scroll.className = 'scroll';
  const table = element('table');
  table.setAttribute('aria-label', 'Weekend debrief');
  const head = table.createTHead().insertRow();
  for (const label of ['Driver', 'Team', 'Heat', 'Feature', 'Feature time', 'Gap to winner', 'Pace', 'Stops', 'Queue', 'Service', 'Driver pts']) {
    head.append(element('th', label));
  }
  const body = table.createTBody();
  const seats = entrants(season);
  if (view === 'manufacturer') {
    const bmw = new Set(seats.filter(e => e.make === 'BMW').map(e => e.entryId));
    let combined = 0;
    for (const stage of ['a', 'b', 'feature'] as const) {
      let counted = 0;
      w[stage]!.forEach((r, index) => {
        if (bmw.has(r.entryId) && r.status === 'finished' && counted++ < 2)
          combined += points(stage, index + 1, r.status);
      });
    }
    host.append(element('p', 'BMW earned ' + combined + ' points from its top two finishers per race.'));
  }
  for (const e of seats) {
    const works = e.organisationId === 'bmw-works-racing';
    if (view !== 'manufacturer' && !works && e.organisationId !== 'gipfel') continue;
    if (view === 'factory' && !works || view === 'independent' && works ||
        view === 'manufacturer' && e.make !== 'BMW') continue;
    let total = 0;
    function place(stage: 'a' | 'b' | 'feature') {
      const rows = w[stage]!;
      const i = rows.findIndex(r => r.entryId === e.entryId);
      if (i < 0) return '';
      const r = rows[i];
      total += points(stage, i + 1, r.status);
      return (stage === 'feature' ? '' : stage.toUpperCase() + ' ') +
        (r.status === 'finished' ? 'P' + (i + 1) : r.status);
    }
    const r = w.feature!.find(r => r.entryId === e.entryId);
    const pit = r?.pit;
    const time = r && r.timeMs !== null ? ((r.timeMs + (r.penaltyMs ?? 0)) / 1000).toFixed(3) + ' s' : '—';
    const winner = w.feature![0];
    const gap = r && r.timeMs !== null && winner?.timeMs != null
      ? r.lapsDown ? '+' + r.lapsDown + ' lap(s)' : r === winner ? 'Winner' :
        '+' + ((r.timeMs + (r.penaltyMs ?? 0) - winner.timeMs - (winner.penaltyMs ?? 0)) / 1000).toFixed(3) + ' s'
      : '—';
    const row = body.insertRow();
    for (const cell of ['#' + e.driver.number + ' ' + e.driver.name, e.teamName, place('a') || place('b') || '—',
      place('feature') || '—', time, gap, pit?.mode ?? '—', pit?.stops ?? '—', pit ? pit.queue.toFixed(2) + ' s' : '—',
      pit ? pit.service.toFixed(2) + ' s' : '—', total]) row.insertCell().textContent = String(cell);
  }
  scroll.append(table);
  host.append(scroll);
}

export function renderCareer(host: HTMLElement, season: Season, actions: Actions) {
  const c = season.career;
  host.replaceChildren();
  host.classList.add('championship');
  const title = tools();
  title.append(element('strong', c ? roles[c.role] : 'C1 · Choose a role'));
  const legacy = element('a', 'M3 championship');
  legacy.href = '?m3';
  const starts = element('div');
  const buttons = tools();
  starts.append(element('p', 'Hockenheim → Fuji → Spa · BMW Works fields three drivers. ' +
    'Gipfel can sign with BMW or Mazda. BMW can fund one team per weekend for two of the three rounds.'), buttons);
  for (const role of Object.keys(roles) as Role[]) {
    const button = element('button', roles[role], 'start-' + role);
    button.onclick = () => {
      if (!c || confirm('Replace this career and its results with a new season as ' + roles[role] + '?')) actions.start(role);
    };
    buttons.append(button);
  }
  if (c) {
    starts.hidden = true;
    const change = element('button', 'Change career', 'change-career');
    change.onclick = () => { starts.hidden = !starts.hidden; };
    title.append(change);
  }
  title.append(legacy);
  if (!season.tour) host.append(title, starts);
  if (!c) return;
  if (needsPlan(season)) prepare(host, season, actions);
  if (!c.plans.length) return;

  // The report has no path to the plan callback. Changing a filter only redraws the report.
  const history = decisions(c, season.standings.payments);
  const principal = c.terms && c.role;
  const filters = tools();
  const round = select(filters, 'report-round', 'Weekend report', Object.fromEntries(
    history.map((_, i) => [i, tracks[season.weekends[i].track]])));
  round.selectedIndex = history.length - 1;
  const view = select(filters, 'report-view', 'Read only', {
    ...names, spectator: 'All decisions',
  });
  view.value = c.role;
  const report = element('div', '', 'report');
  function show() {
    report.replaceChildren();
    const i = round.selectedIndex;
    const role = view.value as Role;
    explain(report, history[i], role, leadName(season), principal);
    const w = season.weekends[i];
    if (w.feature) debrief(report, w, season, role);
  }
  round.onchange = view.onchange = show;
  host.append(filters, report);
  show();
}
