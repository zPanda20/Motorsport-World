import { points } from '../world/scoring.ts';
import { entrants, needsPlan, grid, heatGrids, stages, type Season, type RaceStage, type Stage } from '../world/season.ts';
import './championship.css';

export type Actions = {
  next(watch: boolean): void;
  auto(weekend: boolean): void;
  replay(round: number, stage: RaceStage): void;
  reset(size: 24 | 54): void;
};

type Weekend = Season['weekends'][number];
type Row = NonNullable<Weekend['qualifying']>[number];
type View = Stage | 'entries' | 'weekend';
const names = {
  entries: 'Entry list', practice: 'Practice', qualifying: 'Timed qualifying',
  a: 'Heat A', b: 'Heat B', feature: 'Feature', weekend: 'Weekend results',
};
const tracks = { hockenheim: 'Hockenheim', fuji: 'Fuji', spa: 'Spa' };
const race = (s: View): s is RaceStage => s === 'a' || s === 'b' || s === 'feature';
const status = { finished: '', retired: 'Retired', dsq: 'DSQ', dns: 'DNS' };

function time(r: Row) {
  if (r.status !== 'finished') return status[r.status];
  if (r.timeMs === null) return 'No time';
  const ms = Math.round(r.timeMs + (r.penaltyMs ?? 0));
  return Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3).padStart(6, '0')
    + (r.lapsDown ? ' (+' + r.lapsDown + 'L)' : '')
    + (r.penaltyMs ? ' (+' + r.penaltyMs / 1000 + 's)' : '');
}

function table(target: HTMLTableElement, labels: string[]) {
  target.replaceChildren();
  const header = target.createTHead().insertRow();
  for (const label of labels) {
    const th = document.createElement('th');
    th.textContent = label;
    th.scope = 'col';
    header.append(th);
  }
  const body = target.createTBody();
  return (cells: (string | number)[], cut = false) => {
    const tr = body.insertRow();
    if (cut) tr.className = 'cut';
    for (const value of cells) tr.insertCell().textContent = String(value);
  };
}

function advancement(w: Weekend, stage: 'a' | 'b', r: Row, place: number) {
  if (r.status !== 'finished') return 'Out';
  if (!w.b) return place <= 10 ? 'Automatic' : 'Provisional reserve';
  if (w.automatic?.includes(r.entryId)) return 'Automatic';
  if (!w.transfers?.includes(r.entryId)) return 'Out';
  const other = stage === 'a' ? 'b' : 'a';
  const finished = w[other]!.filter(row => row.status === 'finished').length;
  return 'Transfer · ' + names[other] + ' had ' + finished + ' finishers';
}

export function renderSeason(host: HTMLElement, season: Season, actions: Actions) {
  const { weekends, size, next, standings } = season;
  const entries = entrants(season);
  const seats = new Map(entries.map(e => [e.entryId, e]));
  const drivers = new Map(entries.map(e => [e.driver.id, '#' + e.driver.number + ' ' + e.driver.name]));
  const teams = new Map(entries.map(e => [e.organisationId, e.teamName]));
  const latest = weekends.length - 1;
  const current = weekends[latest];
  const label = (i: number) => 'Round ' + (i + 1) + ' · ' + tracks[weekends[i].track];
  const ready = next && !needsPlan(season);
  const canWatch = next && race(next) && grid(size, current, next).length > 0;
  host.classList.add('championship');
  host.innerHTML = `
    <h1>C1 · ${size} cars · ${next ? label(latest) : 'Season complete'}</h1>
    <div class="tools">
      ${canWatch && next ? '<button id="watch">Watch ' + names[next] + '</button>' : ''}
      ${ready ? '<button id="next">Simulate ' + names[next] + '</button>' : ''}
      ${ready && season.career ? '<button id="weekend">Simulate weekend</button>' : ''}
      ${ready ? '<button id="auto">' + (season.career ? 'Delegate rest of season' : 'Simulate rest of season') + '</button>' : ''}
      ${season.career ? '' : `<button id="new-54">New 54-car season</button>
      <button id="new-24">New 24-car test</button>
      <a href="?m4">M4 careers</a> <a href="?m2">M2 race</a>`}
    </div>
    <p>${season.career ? "Career" : "Spectator"} · ${size === 24 ? 'Hockenheim test weekend' : 'Hockenheim → Fuji → Spa'} · AI crews · Independent teams keep their colours when suppliers change.</p>
    <div class="data">
      <section>
        <div class="tools">
          <select id="round" aria-label="Round"></select>
          <select id="session" aria-label="Session"></select>
          <button id="replay" hidden>Replay</button>
        </div>
        <p id="cut"></p>
        <div class="scroll"><table id="results" aria-label="Session results"></table></div>
      </section>
      <section>
        <div class="tools">
          <strong>${next ? 'Season standings' : 'Final standings'}</strong>
          <select id="table" aria-label="Championship">
            <option value="drivers">Drivers</option><option value="teams">Teams</option>
            <option value="manufacturers">Manufacturers</option><option value="independents">Independents</option>
          </select>
        </div>
        <p id="criteria"></p>
        <div class="scroll"><table id="standings" aria-label="Championship standings"></table></div>
      </section>
    </div>`;
  const find = <T extends HTMLElement = HTMLElement>(id: string) => host.querySelector<T>('#' + id)!;
  const round = find<HTMLSelectElement>('round');
  const session = find<HTMLSelectElement>('session');
  const championship = find<HTMLSelectElement>('table');
  const replay = find<HTMLButtonElement>('replay');
  const results = find<HTMLTableElement>('results');
  const cut = find('cut');

  if (ready) {
    find('next').onclick = () => actions.next(false);
    if (canWatch) find('watch').onclick = () => actions.next(true);
    if (season.career) find('weekend').onclick = () => actions.auto(true);
    find('auto').onclick = () => actions.auto(false);
  }
  if (!season.career) for (const n of [24, 54] as const) {
    find('new-' + n).onclick = () => {
      if (!weekends[0].practice || confirm('Replace this season and its results with a new ' + n + '-car field?'))
        actions.reset(n);
    };
  }

  function showSession() {
    const index = Number(round.value);
    const w = weekends[index];
    const s = session.value as View;
    replay.hidden = !race(s) || !w[s]?.length;
    replay.onclick = () => { if (race(s) && w[s]?.length) actions.replay(index, s); };
    const identity = (id: string) => {
      const e = seats.get(id)!;
      return [drivers.get(e.driver.id)!, e.teamName, e.make];
    };
    const columns = ['Driver', 'Team', 'Make'];
    if (s === 'entries') {
      cut.textContent = teams.size + ' teams · ' + new Set(entries.map(e => e.make)).size + ' manufacturers';
      const add = table(results, [...columns, 'Entry']);
      for (const e of entries) add([...identity(e.entryId), e.independent ? 'Independent' : 'Works']);
      return;
    }
    if (s === 'weekend') {
      cut.textContent = (w.feature?.length ? 'Heat points survive elimination.' : 'No finalists. Feature cancelled.')
        + ' Prize figures use trial units.';
      const add = table(results, ['P', ...columns, 'Qual.', 'Heat', 'Feature', 'Pts', 'Prize']);
      for (const p of standings.payments.filter(payment => payment.roundId === w.id)) {
        let total = 0;
        const place = (stage: Stage) => {
          const rows = w[stage]!;
          const i = rows.findIndex(row => row.entryId === p.entryId);
          if (i < 0) return '—';
          const r = rows[i];
          if (race(stage)) total += points(stage, i + 1, r.status);
          return status[r.status] || (r.timeMs === null ? 'No time' : 'P' + (i + 1));
        };
        const heat = w.a!.some(r => r.entryId === p.entryId) ? 'a' : 'b';
        const heatPlace = place(heat);
        add([p.rank, ...identity(p.entryId), place('qualifying'),
          heatPlace === '—' ? '—' : heat.toUpperCase() + ' ' + heatPlace, place('feature'), total, p.amount]);
      }
      return;
    }
    const rows = w[s]!;
    const driver = (i: number) => drivers.get(seats.get(rows[i - 1].entryId)!.driver.id)!;
    const boundary = (n: number) => rows.length <= n ? '' :
      'P' + n + ' ' + driver(n) + ' / P' + (n + 1) + ' ' + driver(n + 1);
    if (s === 'practice') cut.textContent = 'Best lap · Practice sets no grid positions.';
    const heats = s === 'qualifying' ? heatGrids(w) : null;
    if (s === 'qualifying') cut.textContent = boundary(48) || 'Valid laps seed alternate heats.';
    if (s === 'a' || s === 'b') {
      cut.textContent = [
        rows.length > 10 ? 'Feature cut ' + boundary(10) : 'Up to ten finishers advance.',
        rows.length > 15 ? 'Points cut ' + boundary(15) : '',
        w.b ? '' : 'Reserves provisional until Heat B.',
        ...(w.transfers ?? []).map(id => {
          const other = w.a!.some(r => r.entryId === id) ? 'b' : 'a';
          return drivers.get(seats.get(id)!.driver.id) + ' fills a vacancy from ' + names[other];
        }),
      ].filter(Boolean).join(' · ');
    }
    if (s === 'feature') cut.textContent = rows.length ? rows.length + ' entries · Finishers score through P15.' : 'No finalists. Feature cancelled.';
    const add = table(results, ['P', ...columns, race(s) ? 'Time' : 'Best lap',
      ...(race(s) ? ['Pts'] : []), ...(s === 'qualifying' ? ['Grid'] : s === 'a' || s === 'b' ? ['Feature'] : [])]);
    rows.forEach((r, i) => {
      const p = i + 1;
      const cells = [p, ...identity(r.entryId), time(r)];
      if (race(s)) cells.push(points(s, p, r.status));
      if (s === 'a' || s === 'b') cells.push(advancement(w, s, r, p));
      if (heats) {
        const heat = heats.a.includes(r.entryId) ? 'a' : 'b';
        const slot = heats[heat].indexOf(r.entryId);
        cells.push(slot < 0 ? 'Out' : heat.toUpperCase() + ' P' + (slot + 1));
      }
      add(cells, (s === 'qualifying' && p === 48) || (race(s) && p === 15) || ((s === 'a' || s === 'b') && p === 10));
    });
  }

  function showRound() {
    const w = weekends[Number(round.value)];
    session.replaceChildren(new Option(names.entries, 'entries'));
    for (const s of stages) if (w[s]) session.add(new Option(names[s], s));
    if (w.feature) session.add(new Option(names.weekend, 'weekend'));
    session.selectedIndex = session.options.length - 1;
    showSession();
  }

  function showStandings() {
    const which = championship.value as Exclude<keyof typeof standings, 'payments'>;
    const name = which === 'drivers' ? drivers : which === 'manufacturers' ? null : teams;
    const add = table(find<HTMLTableElement>('standings'), ['P', 'Name', 'Pts', 'Countback']);
    find('criteria').textContent = 'Completed rounds · ' + (which === 'drivers' ? '' : 'Best two finishers per race · ')
      + 'Ties use wins, then seconds and lower places.';
    standings[which].forEach((row, i) => {
      const finishes = row.countback.flatMap((n, j) => n ? [n + '×P' + (j + 1)] : []);
      add([i + 1, name?.get(row.id) ?? row.id, row.points, finishes.join(' · ') || '—']);
    });
  }

  weekends.forEach((_, i) => round.add(new Option(label(i), String(i))));
  round.value = String(latest && !current.practice ? latest - 1 : latest);
  round.onchange = showRound;
  session.onchange = showSession;
  championship.onchange = showStandings;
  showRound();
  showStandings();
}
