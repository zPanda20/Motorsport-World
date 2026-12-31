// What the viewer shows for a race of the alpha world, by SeriesDef.runner. Each racing lane adds its own line.
// `trial` is what src/view/race.ts reads in place of a trial from the address bar; `field` is the cars in start order.
import type { TrackDef } from 'race-manager-3d-engine';
import type { RaceSetup } from '../universe/types.ts';
import { fieldOf, loadOpenLayout } from '../race/open.ts';
import { openClasses, openEras } from '../rules/open.ts';
import { stockTracks } from '../race/stockTracks.ts';
import { layouts } from '../race/catalogue.ts';
import { enduranceView } from './enduranceView.ts';
import type { RaceCar } from 'race-manager-3d-engine/render';
import type { CallSpec } from './calls.ts';

export type WorldView = {
  /** `format` picks the viewer's branch: 'stock' is its Gen 4 one, 'open' the plain single-class one. */
  trial: { format: 'stock' | 'open'; track: string; laps: number; seed: number; cautions?: boolean; overtime?: boolean };
  title: string; trackName: string;
  /** The classes of a race with more than one, quickest first: the timing can then show one of them. */
  classes?: string[];
  /** Who the heights of the circuit come from. */
  credit: string;
  field: { seed: number; laps: number; weather: string; entries: ViewEntry[] };
  layout(): Promise<TrackDef>;
  cars(): Promise<RaceCar[]>;
  /** The calls a player can make in this race (src/view/calls.ts). Absent: watch only. */
  calls?: CallSpec;
  /** What the race screen shows of a car, out of its frame channels. */
  state(read: (channel: string) => number): CarState;
};
export type CarState = {
  /** 0 soft, 1 medium, 2 hard, 3 intermediate, 4 wet. Absent where there is only one kind. */
  tyre?: number;
  /** 0 new, 1 worn out. */
  wear: number;
  /** In laps, or as a share of a full tank. Absent where fuel doesn't count. */
  fuel?: { laps: number; tank?: undefined } | { tank: number; laps?: undefined };
  stops: number;
  /** The next stop the crew has planned. */
  plan?: string;
  /** What the driver is doing about the fuel. */
  note?: string;
};
export type ViewEntry = {
  entryId: string; classId: string; model: string; make: string; teamName: string; livery?: string;
  org: string; car: number; colours: [string, string];
  driver: { id: string; name: string; code: string; number: number; team: string };
};

// The team's calls: how the driver drives and what the engine burns (src/rules/strategy.ts), and Parc Fermé's stop on the next lap past the pit entry or not at all.
const TYRES = ['Soft', 'Medium', 'Hard', 'Inter', 'Wet'];
const style = (label: string, value: string, index: number) => ({ kind: 'style', value, label, lit: { channel: 'style', value: index } });
const engine = (label: string, value: string, index: number) => ({ kind: 'engine', value, label, lit: { channel: 'engine', value: index } });
function openCalls(stock: boolean, rain: boolean): CallSpec {
  return {
    buttons: [style('Push', 'push', 0), style('Balanced', 'balanced', 1), style('Gentle', 'gentle', 2), style('Lift and coast', 'coast', 3),
      engine('Rich', 'rich', 0), engine('Lean', 'lean', 2),
      // A row has ten keys: in the rain the soft and hard slicks make way for the rain tyres.
      ...(stock ? [{ kind: 'pit', value: 'medium', label: 'Box' }]
        : rain ? [{ kind: 'pit', value: 'medium', label: 'Box slicks' }, { kind: 'pit', value: 'intermediate', label: 'Box inter' }, { kind: 'pit', value: 'wet', label: 'Box wet' }]
          : [{ kind: 'pit', value: 'soft', label: 'Box soft' }, { kind: 'pit', value: 'medium', label: 'Box medium' }, { kind: 'pit', value: 'hard', label: 'Box hard' }]),
      { kind: 'pit', value: 'stay', label: 'Stay out' }],
  };
}
const openState = (stock: boolean) => (read: (channel: string) => number): CarState => {
  const plan = Math.round(read('plan')), fuel = read('fuel'), lifting = Math.round(read('rolling'));
  return {
    ...(stock ? {} : { tyre: Math.round(read('tyre')) }), wear: read('wear'), stops: Math.round(read('stops')),
    ...(fuel >= 0 ? { fuel: { laps: fuel } } : {}),
    ...(plan ? { plan: 'Box lap ' + Math.floor(plan / 16) + (stock ? '' : ', ' + TYRES[Math.floor((plan % 16) / 2)].toLowerCase()) } : {}),
    ...(lifting ? { note: lifting >= 2 ? 'Saving fuel' : 'Lifting' } : {}),
  };
};

const MAKES: Record<string, string> = { bmw: 'BMW', mclaren: 'McLaren', 'aston-martin': 'Aston Martin' };
const NAMES: Record<string, string> = { monaco: 'Monaco', hockenheim: 'Hockenheim' };

function open(setup: RaceSetup): WorldView {
  const field = fieldOf(setup);
  const { kind, layout, laps, cautions, overtime } = field.plan;
  const oval = layout.endsWith('-oval');
  // The picture's own names: the class decides the loader, the model the file.
  const entries: ViewEntry[] = field.entries.map(e => ({
    ...e, classId: kind.cls,
    model: kind.cls === 'stock' || kind.cls === 'gt3' ? e.model.split('/').pop()! : kind.era + (kind.cls === 'r500' ? (oval ? '-oval' : '-road') : ''),
    make: MAKES[e.make] ?? e.make[0].toUpperCase() + e.make.slice(1),
  }));
  return {
    trial: kind.cls === 'stock' ? { format: 'stock', track: layout, laps, seed: setup.seed, cautions, overtime }
      : { format: 'open', track: layout, laps, seed: setup.seed },
    title: kind.cls === 'stock' ? 'Gen 4' : kind.cls === 'gt3' ? 'GT3' : openClasses[kind.cls] + ' · ' + openEras[kind.era],
    trackName: (stockTracks as Record<string, string>)[layout] ?? (layouts as Record<string, readonly [string, string]>)[layout]?.[0] ?? NAMES[layout] ?? layout,
    credit: (layouts as Record<string, readonly [string, string]>)[layout]?.[1] ?? 'USGS',
    field: { seed: setup.seed, laps, weather: field.plan.weather, entries },
    layout: async () => {
      const def = await loadOpenLayout(layout);
      // Monaco comes from a later revision of Parc Fermé than the other circuits, with its cameras beside it.
      return layout === 'monaco' ? { ...def, cameras: (await import('../../content/generated/parc-ferme-gen4/tracks/cameras/monaco.json')).default } as unknown as TrackDef : def;
    },
    state: openState(kind.cls === 'stock'),
    calls: openCalls(kind.cls === 'stock', field.plan.weather !== 'dry'),
    cars: async () => kind.cls === 'gt3' ? (await import('./gt3Cars.ts')).loadGt3Field(entries)
      : (await import('./openCars.ts')).loadOpenField(entries, kind.cls === 'stock' ? null : kind.era),
  };
}

export const worldViews: Record<string, (setup: RaceSetup) => WorldView> = {
  gp1: open, r500: open, stock: open, gt3: open,
  endurance: enduranceView,
};
