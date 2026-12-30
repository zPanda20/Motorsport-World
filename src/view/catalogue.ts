import { circuits, layouts, makes, models } from '../race/catalogue.ts';
import { prototypeModels } from '../race/prototypes.ts';
import { gtModels, mixedSeeds, mixedTracks } from '../race/multiclass.ts';
import { enduranceSeeds, enduranceTracks } from '../race/lmp1.ts';
import { stages } from '../rules/lmp1.ts';
import { stockTracks } from '../race/stockTracks.ts';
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
  const mixed = element('details', '', 'mixed-trial');
  mixed.open = params.has('mixed');
  mixed.append(element('summary', 'LMP900 + GT1 · ' + mixedTracks.length + ' circuits'));
  const options = tools();
  const layout = select(options, 'mixed-track', 'Circuit', Object.fromEntries(mixedTracks.map(id => [id, layouts[id][0]])));
  const seed = select(options, 'mixed-seed', 'Seed', Object.fromEntries(mixedSeeds.map(n => [n, String(n)])));
  const prototype = select(options, 'mixed-model', 'LMP900 pole', prototypeModels);
  const gt = select(options, 'mixed-gt', 'GT1 pole', gtModels);
  const size = select(options, 'mixed-size', 'Grid', { 20: '10 + 10 cars', 40: '20 + 20 cars' });
  const laps = select(options, 'mixed-laps', 'Distance', { 12: '12 laps', 5: '5 laps' });
  const control = select(options, 'mixed-control', 'Race control', {
    auto: 'Automatic', demo: 'Flag demonstration', off: 'Green running only',
  });
  for (const [input, key, fallback] of [[layout, 'track', 'daytona'], [seed, 'seed', '27'],
    [prototype, 'model', 'audi'], [gt, 'gt', 'viper'],
    [size, 'size', '20'], [laps, 'laps', '12'], [control, 'control', 'auto']] as const) {
    input.value = mixed.open ? params.get(key) ?? fallback : fallback;
    if (!input.value) input.value = fallback;
  }
  const start = element('button', 'Load mixed race', 'load-mixed');
  start.onclick = () => {
    location.search = new URLSearchParams({ mixed: 'race', track: layout.value, seed: seed.value, format: 'mixed',
      model: prototype.value, gt: gt.value, size: size.value, laps: laps.value, control: control.value }).toString();
  };
  options.append(start);
  mixed.append(options, element('p', 'Choose 12 laps for lapping traffic. Flag demonstration calls local yellow at 0:30, full-course yellow at 1:00 and the safety car at 1:30. Dry race, no stops or career changes.'));
  const stock = element('details', '', 'stock-trial');
  stock.open = params.has('stock');
  stock.append(element('summary', 'Gen 4 stock cars · 14 ovals and Watkins Glen short'));
  const stockOptions = tools();
  const stockTrack = select(stockOptions, 'stock-track', 'Circuit', stockTracks);
  const stockLaps = select(stockOptions, 'stock-laps', 'Distance', { 5: '5 laps', 12: '12 laps', 25: '25 laps' });
  const stockSeed = select(stockOptions, 'stock-seed', 'Seed', { 27: '27', 51: '51', 83: '83' });
  const stockCautions = select(stockOptions, 'stock-cautions', 'Cautions', { on: 'Yellow flags, stops and restarts', off: 'Green running only' });
  const stockOvertime = select(stockOptions, 'stock-overtime', 'Overtime', { on: 'Finish under green', off: 'Scheduled laps only' });
  for (const [input, key, fallback] of [[stockTrack, 'track', 'daytona-oval'], [stockLaps, 'laps', '12'],
    [stockSeed, 'seed', '27'], [stockCautions, 'cautions', 'on'], [stockOvertime, 'overtime', 'on']] as const) {
    input.value = stock.open ? params.get(key) ?? fallback : fallback;
    if (!input.value) input.value = fallback;
  }
  // Overtime only follows a caution.
  const cautionsChanged = () => { stockOvertime.disabled = stockCautions.value === 'off'; };
  stockCautions.onchange = cautionsChanged;
  cautionsChanged();
  const launch = element('button', 'Load Gen 4 race', 'load-stock');
  launch.onclick = () => {
    location.search = new URLSearchParams({ stock: 'race', format: 'stock', track: stockTrack.value,
      seed: stockSeed.value, laps: stockLaps.value, cautions: stockCautions.value, overtime: stockOvertime.value }).toString();
  };
  stockOptions.append(launch);
  stock.append(stockOptions, element('p', '24 cars · Dry race · Separate from the saved career. After a crash the field lines up behind the pace car, pit road opens and the race restarts two by two. With overtime, a late caution adds laps so that the race ends with two green laps, three times at most.'));
  // LMP1 with GTE: the early cars of each make or the late ones, on any road circuit.
  const endurance = element('details', '', 'endurance-trial');
  endurance.open = params.has('lmp1');
  endurance.append(element('summary', 'LMP1 + GTE · ' + enduranceTracks.length + ' circuits'));
  const enduranceOptions = tools();
  const eTrack = select(enduranceOptions, 'endurance-track', 'Circuit', Object.fromEntries(enduranceTracks.map(id => [id, layouts[id][0]])));
  const eStage = select(enduranceOptions, 'endurance-stage', 'Cars', stages);
  const eSeed = select(enduranceOptions, 'endurance-seed', 'Seed', Object.fromEntries(enduranceSeeds.map(n => [n, String(n)])));
  const eSize = select(enduranceOptions, 'endurance-size', 'Grid', { 40: '21 + 19 cars', 20: '10 + 10 cars' });
  const eLaps = select(enduranceOptions, 'endurance-laps', 'Distance', { 5: '5 laps', 10: '10 laps', 12: '12 laps' });
  eTrack.value = 'le-mans';
  eSize.value = '40';
  for (const [key, input] of Object.entries({ track: eTrack, stage: eStage, seed: eSeed, size: eSize, laps: eLaps })) {
    const wanted = endurance.open ? params.get(key) : null;
    if (wanted && [...input.options].some(o => o.value === wanted)) input.value = wanted;
  }
  const eStart = element('button', 'Load LMP1 and GTE race', 'load-endurance');
  eStart.onclick = () => {
    location.search = new URLSearchParams({ lmp1: 'race', format: 'lmp1', track: eTrack.value, stage: eStage.value,
      seed: eSeed.value, size: eSize.value, laps: eLaps.value }).toString();
  };
  enduranceOptions.append(eStart);
  endurance.append(enduranceOptions, element('p', 'Hybrid LMP1 prototypes and GTE cars, three per team. Early 2010s cars or late 2010s cars, each at its own pace. Dry race with automatic race control, separate from the saved career.'));
  host.append(stock, endurance, mixed, prototypes, overlap, box);
}
