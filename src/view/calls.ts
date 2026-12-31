// The player's calls during a race of the alpha world: buttons on the panel of each of their cars (hud.ts), and a
// row of the keyboard for each row of buttons (Luke: Q to P for the first car, A to ; for the second,
// the Z row for a third, with the key on each button). A format says which calls it takes on its
// WorldView (src/view/worldRace.ts); the panel only passes them on as RaceOrders.
import type { RaceOrder } from '../universe/types.ts';

export type CallButton = {
  kind: string; value?: unknown; label: string;
  /** The frame channel and value that show this call is the car's current choice. */
  lit?: { channel: string; value: number };
};
export type CallSpec = {
  /** At most ten: a keyboard row. */
  buttons: CallButton[];
};
export type CallCar = { entryId: string; index: number; label: string };

export const KEY_ROWS = ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'] as const;

const GROUPS: Record<string, string> = { style: 'Driving style', engine: 'Engine', pit: 'Pit stop' };
/** The tyre a stop puts on, in the colours of the timing (hud.ts). */
const PAINT: Record<string, string> = { soft: '#ff4b4b', medium: '#ffd23c', slick: '#f4f5f6', hard: '#f4f5f6', intermediate: '#43c96b', wet: '#4aa3ff' };

export type CallsPanel = {
  /** Redraw from the frame on screen. `read` gives a channel of a car at the playback time. */
  update(read: (car: number, channel: string) => number): void;
  notice(text: string): void;
  end(): void;
};

/** `hosts` has a place for the buttons of each car, in the order of `cars`; `status` tells the last call. */
export function callsPanel(hosts: HTMLElement[], status: HTMLElement, cars: CallCar[], spec: CallSpec, send: (order: Omit<RaceOrder, 'tick'>) => void): CallsPanel {
  const mine = cars.slice(0, KEY_ROWS.length);
  const buttons = spec.buttons.slice(0, 10);
  const kinds = [...new Set(buttons.map(b => b.kind))];
  // Where there is only one kind of tyre its colour says nothing.
  const painted = buttons.filter(b => PAINT[String(b.value)]).length > 1;
  for (const [row, car] of mine.entries()) {
    const host = hosts[row];
    host.setAttribute('role', 'group');
    host.setAttribute('aria-label', 'Calls for ' + car.label);
    host.style.setProperty('--first', String(buttons.filter(b => b.kind !== 'pit').length));
    host.innerHTML = kinds.map(kind => `<div class="${kind}" role="group" aria-label="${GROUPS[kind] ?? kind}" style="--n:${buttons.filter(b => b.kind === kind).length}">` +
      buttons.map((b, i) => b.kind !== kind ? '' : `<button data-row="${row}" data-call="${i}" aria-keyshortcuts="${KEY_ROWS[row][i].toUpperCase()}"${b.lit ? ' aria-pressed="false"' : ''}` +
        `${painted && PAINT[String(b.value)] ? ` style="--tyre:${PAINT[String(b.value)]}"` : ''}><kbd>${KEY_ROWS[row][i].toUpperCase()}</kbd><span>${b.label}</span></button>`).join('') + '</div>').join('');
  }
  const all = hosts.flatMap(host => [...host.querySelectorAll<HTMLButtonElement>('button')]);
  let over = false;
  const press = (row: number, i: number) => {
    const car = mine[row], call = buttons[i];
    if (over || !car || !call) return;
    send({ entryId: car.entryId, kind: call.kind, value: call.value });
    status.textContent = car.label + ' · ' + call.label;
    const pressed = all.find(b => Number(b.dataset.row) === row && Number(b.dataset.call) === i)!;
    pressed.classList.remove('sent');
    void pressed.offsetWidth; // so that a second press flashes again
    pressed.classList.add('sent');
  };
  for (const b of all) b.onclick = () => press(Number(b.dataset.row), Number(b.dataset.call));
  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey ||
        (e.target instanceof HTMLElement && e.target.closest('input,select,textarea,[contenteditable]'))) return;
    const key = e.key.toLowerCase();
    const row = KEY_ROWS.findIndex(keys => keys.includes(key));
    if (row < 0 || key.length !== 1) return;
    const i = KEY_ROWS[row].indexOf(key);
    if (!mine[row] || !buttons[i]) return;
    e.preventDefault();
    press(row, i);
  };
  document.addEventListener('keydown', onKey);
  return {
    update(read) {
      for (const [row, car] of mine.entries()) {
        const get = (channel: string) => read(car.index, channel);
        for (const b of all) {
          if (Number(b.dataset.row) !== row) continue;
          const lit = buttons[Number(b.dataset.call)].lit;
          if (lit) b.setAttribute('aria-pressed', String(Math.round(get(lit.channel)) === lit.value));
        }
      }
    },
    notice(text) { status.textContent = text; },
    end() {
      over = true;
      document.removeEventListener('keydown', onKey);
      for (const b of all) b.disabled = true;
    },
  };
}
