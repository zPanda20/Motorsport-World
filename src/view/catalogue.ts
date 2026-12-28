import { circuits, layouts, makes, models } from '../race/catalogue.ts';
import { prototypeModels } from '../race/prototypes.ts';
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
    input.value = params.has('m6') ? params.get(input.id) ?? fallback : fallback;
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
  const prototypes = element('details', '', 'prototypes');
  prototypes.open = params.has('lmp900');
  prototypes.append(element('summary', 'LMP900 race trial · 10 models · ' + circuits.length + ' circuits'));
  const controls = tools();
  const circuit = select(controls, 'prototype-track', 'Circuit', Object.fromEntries(circuits.map(id => [id, layouts[id][0]])));
  const pole = select(controls, 'prototype-model', 'Pole car', prototypeModels);
  circuit.value = prototypes.open && Object.hasOwn(layouts, params.get('track') ?? '') ? params.get('track')! : 'le-mans';
  pole.value = prototypes.open && Object.hasOwn(prototypeModels, params.get('model') ?? '') ? params.get('model')! : 'audi';
  const load = element('button', 'Load LMP900 race', 'load-prototypes');
  load.onclick = () => {
    location.search = new URLSearchParams({ lmp900: 'race', track: circuit.value, model: pole.value, format: 'lmp900' }).toString();
  };
  controls.append(load);
  prototypes.append(controls, element('p', '20 prototypes · Two cars per team · Five dry laps without stops · Separate from the saved career.'));
  host.append(prototypes, overlap, box);
}
