import { setup, teams } from '../race/grid.ts';
import type { RaceSummary } from '../race/protocol.ts';
import type { Model, Order, Telemetry } from '../race/strategy.ts';
import './strategy.css';

const phases = ['', 'Pit entry', 'Queued', 'Changing tyres', 'Pit exit'];
const seconds = (s: number) => s.toFixed(1) + 's';
const life = (row: Telemetry) => Math.round(100 * (1 - row.wear)) + '% tyre life';

function live(row: Telemetry) {
  const plan = row.stops ? 'Stop done' : row.stop ? 'Pit L' + row.stop : 'Stay out';
  const phase = row.phase === 3 && row.hold > 0 ? 'Held for traffic' : phases[row.phase];
  const main = [life(row), row.pace, phase || plan];
  const detail = [];
  if (row.phase === 2 || row.queue > 0) detail.push('Queue ' + seconds(row.queue));
  if (row.hold > 0) detail.push('Hold ' + seconds(row.hold));
  if (row.lastLap > 0) detail.push('Last ' + seconds(row.lastLap));
  return [main.join(' · '), detail.join(' · ')].filter(Boolean).join('\n');
}

function debrief(row: Telemetry, final: RaceSummary) {
  const result = final.classification.find(r => r.car === row.car)!;
  const laps = result.lapTimes.map(seconds);
  const held = row.hold > 0 ? ` Waited ${seconds(row.hold)} for safe release.` : '';
  const pit = row.stops
    ? `Pit lane ${seconds(row.lane)} including ${seconds(row.service)} service and ${seconds(row.queue)} in queue.` + held
    : 'Stayed out on the starting set.';
  const gap = result.lapTimes.at(-1)! - Math.min(...result.lapTimes);
  const delta = gap < 0.05 ? 'Final lap matched best.' : 'Final lap +' + seconds(gap) + ' vs best.';
  return [
    `#${setup.entries[row.car].driver.number} · P${result.position} · ${life(row)} left`,
    pit,
    'Laps ' + laps.join(' / '),
    result.status === 'finished' ? delta : 'Retired',
  ].join('\n');
}

// Only the worker applies decisions. Selections express intent, the live lines show actual race state.
export function strategyControls(host: HTMLElement, send: (order: Order) => void) {
  host.classList.add('strategy');
  host.innerHTML = `
    <select id="team" aria-label="Manage a team">
      <option value="">Spectate · AI manages all cars</option>
      ${Object.entries(teams).map(([key, team]) => `<option value="${key}">${team.name}</option>`).join('')}
    </select>
    <div id="orders"></div>
    <div id="strategy-notice" role="status"></div>
    <div id="debrief" hidden></div>`;
  const choose = host.querySelector<HTMLSelectElement>('#team')!;
  const panel = host.querySelector<HTMLElement>('#orders')!;
  const message = host.querySelector<HTMLElement>('#strategy-notice')!;
  const report = host.querySelector<HTMLElement>('#debrief')!;
  let started = false;
  let team: Model | null = null;

  function controls(car: number) {
    const { entryId, driver } = setup.entries[car];
    const name = '#' + driver.number + ' ' + driver.code;
    const line = document.createElement('div');
    line.innerHTML = `
      <div class="choices">
        <strong>${name}</strong>
        <select id="pace-${driver.number}" aria-label="${name} pace">
          <option value="auto">AI pace</option>
          <option value="save">Save</option>
          <option value="balanced">Balanced</option>
          <option value="push">Push</option>
        </select>
        <select id="stop-${driver.number}" aria-label="${name} tyre stop">
          <option value="auto">AI stop</option>
          <option value="0">Stay out</option>
          ${Array.from({ length: setup.laps - 1 }, (_, i) => `<option value="${i+1}">Pit lap ${i+1}</option>`).join('')}
        </select>
      </div>
      <div class="telemetry" id="state-${driver.number}"></div>`;
    panel.append(line);
    const pace = line.querySelector<HTMLSelectElement>('#pace-' + driver.number)!;
    const stop = line.querySelector<HTMLSelectElement>('#stop-' + driver.number)!;
    const state = line.querySelector<HTMLElement>('.telemetry')!;
    const mode = () => pace.value as NonNullable<Order['pace']>;
    const lap = (): number | 'auto' => stop.value === 'auto' ? 'auto' : Number(stop.value);
    // A late refusal restores the last accepted selection, even after
    // multiple edits while paused.
    let acceptedPace = 'auto', acceptedStop = 'auto';
    pace.onchange = () => {
      if (started) send({ entryId, pace: mode() });
    };
    stop.onchange = () => {
      if (started) send({ entryId, stop: lap() });
    };
    return {
      car,
      resolve(order: Order, accepted: boolean) {
        if (order.entryId !== entryId) return;
        if (accepted) {
          if (order.pace !== undefined) acceptedPace = order.pace;
          if (order.stop !== undefined) acceptedStop = String(order.stop);
        } else {
          if (order.pace === pace.value) pace.value = acceptedPace;
          if (String(order.stop) === stop.value) stop.value = acceptedStop;
        }
      },
      initial(): Order[] {
        if (pace.value === 'auto' && stop.value === 'auto') return [];
        const order: Order = { entryId };
        if (pace.value !== 'auto') order.pace = mode();
        if (stop.value !== 'auto') order.stop = lap();
        return [order];
      },
      show(row: Telemetry) {
        state.textContent = live(row);
        for (const option of stop.options) {
          option.disabled = Number(option.value) > 0 && Number(option.value) <= row.lockedThrough;
        }
        pace.disabled = row.finished;
        stop.disabled = row.finished || row.phase > 0 || row.stops > 0 || row.lockedThrough >= setup.laps - 1 ||
          (row.stop > 0 && row.stop <= row.lockedThrough);
      },
    };
  }

  let cars: ReturnType<typeof controls>[] = [];
  choose.onchange = () => {
    if (started) return;
    team = choose.value ? choose.value as Model : null;
    panel.replaceChildren();
    cars = setup.entries.flatMap((e, i) => e.model === team ? [controls(i)] : []);
    message.textContent = team ? 'AI handles unset orders. Teammates share one box.' : '';
  };
  return {
    start() {
      started = choose.disabled = true;
      message.textContent = '';
      return { team, orders: cars.flatMap(c => c.initial()) };
    },
    notice(text: string) { message.textContent = text; },
    resolve(order: Order, accepted: boolean) {
      for (const c of cars) c.resolve(order, accepted);
    },
    update(rows: Telemetry[], final?: RaceSummary) {
      if (!started) return;
      if (final) {
        panel.hidden = choose.hidden = message.hidden = true;
        report.hidden = false;
        report.textContent = [
          'Debrief · Push wears tyres faster. A stop restores tyre life but takes time in the lane.',
          ...rows.map(r => debrief(r, final)),
        ].join('\n\n');
      } else if (team) {
        for (const c of cars) {
          const row = rows.find(r => r.car === c.car);
          if (row) c.show(row);
        }
      } else if (rows.length) {
        const row = rows[0];
        panel.className = 'telemetry';
        panel.id = 'state-' + setup.entries[row.car].driver.number;
        panel.textContent = '#' + setup.entries[row.car].driver.number + ' · ' + live(row);
      }
    },
  };
}
