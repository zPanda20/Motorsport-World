import { classification, dates, roundCost, series, type Assignment, type Pair, type Series } from '../world/overlap.ts';
import { lock, openRound, readTrial, resetTrial, type RoundRef } from '../storage/overlap.ts';
import { layouts } from '../race/catalogue.ts';
import { element, select, tools } from './career.ts';
import './championship.css';

const titles = { cup: 'Cup', trophy: 'Trophy', none: 'Neither' };
const main = element('main', '', 'overlap');
main.className = 'championship';
const status = element('output', '', 'save-status');
status.setAttribute('aria-live', 'polite');
document.body.append(status, main);

async function run(action: () => Promise<unknown>, message = 'Saving…') {
  main.inert = true;
  status.textContent = message;
  try {
    await action();
    await render();
  } catch (error) {
    const reload = element('a', 'Reload saved trial');
    reload.href = '?overlap';
    status.replaceChildren(String(error) + ' ', reload);
    return;
  }
  main.inert = false;
  status.textContent = '';
}

async function delegate(ref: RoundRef) {
  const round = await openRound(ref);
  const worker = new Worker(new URL('../race/overlapWorker.ts', import.meta.url), { type: 'module' });
  try {
    const reports = await new Promise<Pair>((resolve, reject) => {
      worker.onerror = e => reject(Error(e.message));
      worker.onmessage = ({ data }) => data.type === 'complete' ? resolve(data.pair) : reject(Error(data.message));
      worker.postMessage({ type: 'delegate', ref });
    });
    await round.finish(reports);
  } finally { worker.terminate(); }
}

async function render() {
  const { season, pending, revision, tables, ledger, balance } = await readTrial();
  const round = season.log.length;
  const home = element('a', 'Career and race trials');
  home.href = './';
  main.replaceChildren(element('h1', 'Mazda Motorsports · Two C1 competitions'), home);
  const summary = element('p', 'Shared balance · ' + balance + ' trial units · ' + round + ' of 2 rounds scored', 'balance');
  main.append(summary);

  function links(date: number) {
    const row = tools();
    for (const side of series) {
      const action = date < round ? 'Replay' : 'Watch';
      const link = element('a', action + ' ' + titles[side] + ' at ' + layouts[dates[date][side]][0],
        action.toLowerCase() + '-' + side + '-' + date);
      link.href = '?overlap&view=' + side + '&round=' + date + '&rev=' + revision;
      row.append(link);
    }
    return row;
  }
  if (round < dates.length) {
    const date = dates[round];
    main.append(element('strong', 'Round ' + (round + 1) + ' · Simultaneous starts · Cup at ' +
      layouts[date.cup][0] + ' and Trophy at ' + layouts[date.trophy][0]),
      element('p', '12 cars per race · Five dry laps · Entry costs 10 per team. Each Mazda point earns one unit. ' +
        'One travelling engineer can prepare three Mazdas at one circuit for 30 units (+0.5% preparation).'));
    if (pending === undefined) {
      const row = tools();
      const choice = select(row, 'engineer', 'Send engineer to', titles);
      const confirmPlan = element('button', 'Confirm assignment', 'lock');
      const cost = element('span');
      function showCost() {
        const spend = roundCost(choice.value as Assignment);
        cost.textContent = 'Cost ' + spend + ' · ' + (balance - spend) + ' left before earnings';
      }
      choice.onchange = showCost;
      showCost();
      confirmPlan.onclick = () => run(() => lock(revision, choice.value as Assignment));
      row.append(confirmPlan, cost);
      main.append(row);
    } else {
      const controls = links(round);
      const both = element('button', 'Delegate both', 'delegate-both');
      both.onclick = () => run(() => delegate({ series: 'cup', round, revision }), 'Both races running…');
      controls.append(both);
      main.append(element('p', 'Engineer · ' + titles[pending] + ' · ' + roundCost(pending) +
        ' due at finish. Watch one while the other runs under delegation. Leaving early restarts both races with this assignment.'),
        controls);
    }
  } else main.append(element('strong', 'Both competitions complete', 'complete'));

  const accounts = element('div', '', 'ledger');
  for (const [date, line] of ledger.entries()) {
    const log = season.log[date];
    const row = links(date);
    row.prepend(element('span', 'R' + (date + 1) + ' · Engineer · ' + titles[log.assignment] + ' · ' +
      (ledger[date - 1]?.balance ?? 100) + ' − ' + line.cost + ' costs + ' + line.income.cup +
      ' Cup + ' + line.income.trophy + ' Trophy = ' + line.balance + ' · '));
    accounts.append(row);
  }
  const panel = element('div');
  panel.className = 'paired';
  for (const key of series) panel.append(standings(key));
  function standings(key: Series) {
    const section = element('section');
    const table = element('table', '', key);
    const header = table.createTHead().insertRow();
    for (const col of ['Pos', 'Driver', 'Make', 'R1', 'R2', 'Pts']) header.append(element('th', col));
    const body = table.createTBody();
    const results = season.log.map(({ reports }) => classification(key, reports[key]));
    for (const [index, { seat, points }] of tables[key].entries()) {
      const row = body.insertRow();
      if (seat.model === 'mazda') row.className = 'works';
      const places = dates.map((_, i) => {
        if (!results[i]) return '–';
        const position = results[i].findIndex(r => r.entryId === seat.entryId);
        return results[i][position].status === 'finished' ? String(position + 1) : 'DNF';
      });
      for (const text of [round ? String(index + 1) : '–', '#' + seat.driver.number + ' ' + seat.driver.name,
        seat.make, ...places, String(points)]) row.insertCell().textContent = text;
    }
    section.append(element('h2', titles[key] + ' · Drivers'), table);
    return section;
  }
  const reset = element('button', 'Reset this trial', 'reset-overlap');
  reset.onclick = () => {
    if (confirm('Erase both trial tables and reset the Mazda budget? Career saves are separate.'))
      void run(() => resetTrial(revision));
  };
  main.append(accounts, panel, element('p', 'R1 and R2 show finishing positions. Points run from 15 for first to 4 for twelfth. Ties use wins, then second places and so on.'), reset);
}

void run(async () => {}, 'Loading trial…');
