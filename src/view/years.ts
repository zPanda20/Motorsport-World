import { entryEffects } from 'race-manager-3d-engine/market';
import opening from '../../docs/evidence/m5-opening.json' with { type: 'json' };
import type { Role } from '../world/career.ts';
import { config, driverName, marketOptions } from '../world/market.ts';
import { roster } from '../world/roster.ts';
import { lockPlan, needsPlan, resolve, type Report, type Season } from '../world/season.ts';
import { appointments, presets, staffSummary, type Finance, type WinterPlan } from '../world/staff.ts';
import { balances, newTour, type Tour, type Transition } from '../world/years.ts';
import { element, roles, select, tools } from './career.ts';

type Actions = { start(next: Season): void; submit(action: Transition): void };
const seats = roster(54);
const number = (id: string) => '#' + seats.find(e => e.seatId === id)!.driver.number;
const teamName = (id: string) => seats.find(e => e.organisationId === id)?.teamName ?? id;
const phases = {
  manufacturers: 'Suppliers', partners: 'Oil partners', place: 'Factory placements',
  'place-answers': 'Placement replies', retain: 'Renewals', 'retain-answers': 'Renewal replies',
  bid: 'Free agents', answers: 'Driver replies', fill: 'Fill remaining seats',
};

function setup(actions: Actions, reset: boolean) {
  const box = element('div');
  const row = tools();
  const role = select(row, 'role', 'Role', roles);
  role.value = 'independent';
  const preset = select(row, 'finance', 'Finance', Object.fromEntries(Object.entries(presets)
    .map(([key, p]) => [key, key + ' · ' + p.funds + ' start / +' + p.sponsor + ' each winter'])));
  preset.value = 'medium';
  const start = element('button', 'Start year one', 'start-year');
  const skip = element('button', 'Start at first off-season', 'start-winter');
  preset.onchange = () => { skip.disabled = preset.value !== 'medium'; };
  function begin(quick: boolean) {
    if (reset && !confirm('Replace this multi-year career and its history?')) return;
    let s = newTour(role.value as Role, preset.value as Finance);
    if (quick) {
      for (const report of opening as Report[]) {
        if (needsPlan(s)) s = lockPlan(s, {});
        s = resolve(s, report);
      }
    }
    actions.start(s);
  }
  start.onclick = () => begin(false);
  skip.onclick = () => begin(true);
  row.append(start, skip);
  box.append(element('p', '54 cars · Hockenheim → Fuji → Spa · Suppliers, staff and driver contracts change between seasons.'),
    row, element('p', 'The off-season shortcut loads 15 recorded AI sessions on medium finance. M4 saves stay separate.'));
  return box;
}

function contracts(t: Tour, cash: Record<string, number>) {
  const state = t.winter?.state ?? t.market;
  const details = element('details', '', 'contracts');
  const scroll = element('div');
  scroll.className = 'scroll';
  const table = element('table');
  const header = table.createTHead().insertRow();
  for (const label of ['Car', 'Team', 'Supplier', 'Oil', 'Team funds', 'Driver', 'Holder', 'Status', 'Salary', 'Through', 'Market pace'])
    header.append(element('th', label));
  const body = table.createTBody();
  for (const e of seats) {
    const team = state.teams.find(x => x.id === e.organisationId)!;
    const id = team.seats.find(x => x.id === e.seatId)!.driver;
    const contract = state.contracts.find(c => c.driver === id);
    const pace = t.winter ? 'Pending' : (entryEffects(state, e.seatId, config).pace * 100).toFixed(3) + '%';
    const row = body.insertRow();
    for (const cell of [number(e.seatId), e.teamName, team.manufacturer, team.oil.partner, cash[team.id].toFixed(2),
      id ? driverName(id) : 'Vacant', contract && teamName(contract.holder.id), contract?.status,
      contract?.salary, contract && 'Y' + contract.until, pace]) row.insertCell().textContent = String(cell ?? '—');
  }
  scroll.append(table);
  details.append(element('summary', 'Contracts and budgets · 54 seats'), scroll);
  return details;
}

function market(host: HTMLElement, t: Tour, actions: Actions) {
  const { state, staff } = t.winter!;
  const off = state.offSeason!;
  const row = tools();
  const options = marketOptions(state, staff.role);
  const phase = element('strong', phases[off.phase] + (['bid', 'answers'].includes(off.phase) ? ' · ' + off.bidRound : ''), 'phase');
  phase.dataset.phase = off.phase;
  row.append(phase);
  const choice = options.length ? select(row, 'market-option', 'Decision', {
    '': 'Delegate to AI', ...Object.fromEntries(options.map((o, i) => ['o' + i, o.label])),
  }) : null;
  const step = element('button', 'Resolve this phase', 'step');
  const delegate = element('button', 'Delegate rest of off-season', 'delegate');
  if (choice) choice.onchange = () => { delegate.disabled = !!choice.value; };
  step.onclick = () => actions.submit({ type: 'step', decision: choice?.value ? options[choice.selectedIndex - 1].decision : undefined });
  delegate.onclick = () => actions.submit({ type: 'delegate' });
  row.append(step, delegate);
  const vacant = state.teams.flatMap(x => x.seats).filter(x => !x.driver).length;
  host.append(row, element('p', vacant + ' vacancies · ' + off.offers.length + ' pending offers · ' +
    (choice ? 'Choose one instruction. AI handles the remaining decisions.' : 'AI resolves this phase.')));
  if (choice && off.phase === 'manufacturers') host.append(element('p',
    'Switching costs 0.3% in pace while the team learns the new car. BMW support and loans require a BMW deal.'));
  if (off.offers.length) {
    const replies = element('details');
    replies.open = true;
    replies.append(element('summary', 'Offers awaiting replies'));
    for (const o of off.offers) replies.append(element('p', number(o.seat) + ' · ' + driverName(o.driver) +
      ' · ' + o.salary + ' per year × ' + o.seasons + ' · ' + o.status));
    host.append(replies);
  }
}

export function renderYears(host: HTMLElement, s: Season, actions: Actions) {
  host.replaceChildren();
  host.className = 'championship';
  const t = s.tour;
  const staff = t?.winter?.staff ?? t?.staff;
  const title = tools();
  const year = t && t.market.season + Number(!!t.winter);
  const heading = t ? (t.winter ? 'Off-season for year ' : 'Year ') + year + ' · ' + roles[staff!.role] + ' · ' + t.finance : 'Multi-year career';
  title.append(element('strong', 'C1 · ' + heading, 'year'));
  const previous = element('a', 'M4 career');
  previous.href = '?m4';
  const box = setup(actions, !!t);
  if (t) {
    box.hidden = true;
    const reset = element('button', 'New career', 'reset-years');
    reset.onclick = () => { box.hidden = !box.hidden; };
    title.append(reset);
  }
  title.append(previous);
  host.append(title, box);
  if (!t || !staff) return;
  const state = t.winter?.state ?? t.market;
  const cash = t.winter ? Object.fromEntries(state.teams.map(x => [x.id, x.money])) : balances(s);
  const focal = state.teams.filter(x => ['gipfel', 'bmw-works-racing'].includes(x.id));
  host.append(element('p', focal.map(x => teamName(x.id) + ' · ' + x.manufacturer + ' / ' + x.oil.partner +
    ' · ' + cash[x.id].toFixed(2)).join('   |   ') + (t.winter ? ' · before final settlement' : ''), 'accounts'));
  if (t.winter) market(host, t, actions);
  else if (!s.next) {
    const row = tools();
    const spectator = staff.role === 'spectator';
    const job = !spectator && select(row, 'job', 'Next job', Object.fromEntries(appointments(staff).map(r => [r, roles[r]])));
    const project = !spectator && select(row, 'project', 'Engineering', {
      '': 'Delegate to AI', none: 'No project', durability: '25 · 5% less tyre wear from Fuji', pace: '40 · +0.2% pace from Spa',
    });
    const open = element('button', 'Open off-season', 'open-winter');
    open.onclick = () => {
      const plan: WinterPlan = {};
      if (job) plan.job = job.value as Role;
      if (project && project.value) plan.project = project.value as WinterPlan['project'];
      actions.submit({ type: 'open', plan });
    };
    row.append(open);
    host.append(row, element('p', 'Each team receives ' + presets[t.finance].sponsor +
      ' sponsor units plus its team prize. The project follows the new job. BMW develops its works cars.'));
  }
  const history = element('details', '', 'history');
  history.append(element('summary', 'Staff, engineering and champions'));
  for (const line of staffSummary(staff)) history.append(element('p', line));
  for (const h of t.history) history.append(element('p', 'Y' + h.year + ' · ' + driverName(h.standings.drivers[0].id) +
    ' · ' + teamName(h.standings.teams[0].id) + ' · ' + h.standings.manufacturers[0].id + ' · ' + teamName(h.standings.independents[0].id)));
  host.append(history, contracts(t, cash));
  const news = t.winter?.news ?? t.news;
  if (news.length) {
    const notes = element('details', '', 'news');
    notes.append(element('summary', 'Market news · ' + news.length));
    for (const n of news.slice().reverse()) notes.append(element('p',
      [n.type, ...n.drivers.map(driverName), ...n.teams.map(teamName),
        ...Object.entries(n.facts).map(([k, v]) => k + ' ' + v)].join(' · ')));
    host.append(notes);
  }
}
