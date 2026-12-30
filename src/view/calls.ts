// The player's calls during a race of the alpha world: a row of buttons for each of their cars, and a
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
  /** A line on the car's state, from its frame channels. */
  info?(read: (channel: string) => number): string;
};
export type CallCar = { entryId: string; index: number; label: string };

export const KEY_ROWS = ['qwertyuiop', 'asdfghjkl;', 'zxcvbnm,./'] as const;

export type CallsPanel = {
  /** Redraw from the frame on screen. `read` gives a channel of a car at the playback time. */
  update(read: (car: number, channel: string) => number, place: (car: number) => number): void;
  notice(text: string): void;
  end(): void;
};

export function callsPanel(host: HTMLElement, cars: CallCar[], spec: CallSpec, send: (order: Omit<RaceOrder, 'tick'>) => void): CallsPanel {
  const mine = cars.slice(0, KEY_ROWS.length);
  const buttons = spec.buttons.slice(0, 10);
  host.classList.add('calls');
  host.innerHTML = mine.map((car, row) => `<section aria-label="Calls for ${car.label}">
    <strong>${car.label}</strong> <small></small>
    <div>${buttons.map((b, i) => `<button data-row="${row}" data-call="${i}" aria-keyshortcuts="${KEY_ROWS[row][i].toUpperCase()}" aria-pressed="false">` +
      `<kbd>${KEY_ROWS[row][i].toUpperCase()}</kbd>${b.label}</button>`).join('')}</div>
  </section>`).join('') + '<small role="status"></small>';
  const status = host.querySelector<HTMLElement>(':scope > small')!;
  const all = [...host.querySelectorAll<HTMLButtonElement>('button')];
  const infos = [...host.querySelectorAll<HTMLElement>('section > small')];
  let over = false;
  const press = (row: number, i: number) => {
    const car = mine[row], call = buttons[i];
    if (over || !car || !call) return;
    send({ entryId: car.entryId, kind: call.kind, value: call.value });
    status.textContent = car.label + ' · ' + call.label;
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
    update(read, place) {
      for (const [row, car] of mine.entries()) {
        const get = (channel: string) => read(car.index, channel);
        infos[row].textContent = 'P' + place(car.index) + (spec.info ? ' · ' + spec.info(get) : '');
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
