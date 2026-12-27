import { circuits, layouts, makes, models } from '../race/catalogue.ts';
import { formats } from '../race/trial.ts';
import { element, select, tools } from './career.ts';

// Temporary controls. A link encodes the full setup and never touches a career.
export function renderCatalogue(host: HTMLElement) {
  const box = element('details', '', 'catalogue');
  box.open = new URLSearchParams(location.search).has('m6');
  box.append(element('summary', 'C1 race trial · ' + models.length + ' makes · ' + circuits.length + ' circuits'));
  const row = tools();
  const track = select(row, 'track', 'Circuit', Object.fromEntries(circuits.map(id => [id, layouts[id][0]])));
  const model = select(row, 'model', 'Pole car', Object.fromEntries([...models].sort().map(id => [id, makes[id]])));
  const format = select(row, 'format', 'Grid', formats);
  const params = new URLSearchParams(location.search);
  for (const [input, fallback] of [[track, 'hockenheim'], [model, 'lexus'], [format, 'works']] as const) {
    input.value = params.get(input.id) ?? fallback;
    if (!input.value) input.value = fallback;
  }
  const go = element('button', 'Load race', 'load-trial');
  go.onclick = () => {
    location.search = new URLSearchParams({ m6: 'race', track: track.value, model: model.value, format: format.value }).toString();
  };
  row.append(go);
  box.append(row, element('p', 'Five dry laps · AI crews · Separate from the saved career. Heats run without stops. ' +
    'The shared pit test sends the field in on lap two.'));
  const overlap = element('a', 'Two C1 competitions · Mazda trial');
  overlap.href = '?overlap';
  host.append(overlap, box);
}
