// What the viewer shows for an endurance race of the alpha world: LMP900 with GT1, or LMP1 with GTE.
// A team wears its Garage livery where it has one for the car it runs, else the car's plain paint.
import type { RaceSetup } from '../universe/types.ts';
import { enduranceFieldOf, loadEnduranceLayout } from '../race/endurance.ts';
import { layouts } from '../race/catalogue.ts';
import { stages } from '../rules/lmp1.ts';
import type { CarState, ViewEntry, WorldView } from './worldRace.ts';
import type { CallSpec } from './calls.ts';

const TITLE = { lmp900: 'LMP900 + GT1', gt1: 'GT1', lmp1: 'LMP1 + GTE', gte: 'GTE' } as const;
const paints = import.meta.glob('../../content/generated/{livery-garage,livery-garage-endurance}/liveries/{lmp900,gt1,lmp1,gte}/*.webp');
const folderOf = (classId: string) => classId === 'lmp1' || classId === 'gte' ? 'livery-garage-endurance' : 'livery-garage';

async function garage(classId: string): Promise<readonly { id: string; liveries: { id: string; name: string }[] }[]> {
  if (classId === 'lmp900') return (await import('../../content/generated/livery-garage/src/lmp900.ts')).LMP900;
  if (classId === 'gt1') return (await import('../../content/generated/livery-garage/src/gt1.ts')).GT1;
  if (classId === 'lmp1') return (await import('../../content/generated/livery-garage-endurance/src/lmp1.ts')).LMP1;
  return (await import('../../content/generated/livery-garage-endurance/src/gte.ts')).GTE;
}

// The team's calls (src/rules/endurancePits.ts, src/rules/strategy.ts): how the driver drives, what the engine burns, and when to stop and for what.
const style = (label: string, value: string, index: number) => ({ kind: 'style', value, label, lit: { channel: 'style', value: index } });
const engine = (label: string, value: string, index: number) => ({ kind: 'engine', value, label, lit: { channel: 'engine', value: index } });
const calls = (rain: boolean): CallSpec => ({
  buttons: [style('Push', 'push', 0), style('Balanced', 'balanced', 1), style('Gentle', 'gentle', 2), style('Lift and coast', 'coast', 3),
    engine('Rich', 'rich', 0), engine('Lean', 'lean', 2),
    // A row has ten keys. In the rain a stop names its tyres, so the two plain stops make way.
    ...(rain ? [{ kind: 'pit', value: 'slick', label: 'Box slicks' }, { kind: 'pit', value: 'intermediate', label: 'Box inters' }, { kind: 'pit', value: 'wet', label: 'Box wets' }]
      : [{ kind: 'pit', value: 'both', label: 'Box', lit: { channel: 'box', value: 1 } }, { kind: 'pit', value: 'fuel', label: 'Box fuel only' }]),
    { kind: 'pit', value: 'stay', label: 'Stay out' }],
});
// Slicks are the only tyres on a dry road, so they get no letter.
const state = (read: (channel: string) => number): CarState => {
  const stop = Math.round(read('stop')), tyre = Math.round(read('tyre'));
  return {
    ...(tyre > 0 ? { tyre: tyre + 2 } : {}), wear: read('wear'), fuel: { tank: read('fuel') }, stops: Math.round(read('stops')),
    ...(stop ? { plan: 'Box lap ' + stop } : {}), ...(read('rolling') > 0.5 ? { note: 'Lifting' } : {}),
  };
};

export function enduranceView(setup: RaceSetup): WorldView {
  const field = enduranceFieldOf(setup);
  const { era, layout, laps, cars } = field.plan;
  const classes = [...new Set(field.entries.map(e => e.classId))];
  const mixed = classes.length > 1;
  const entries: ViewEntry[] = field.entries.map(e => ({ ...e, make: e.make[0].toUpperCase() + e.make.slice(1) }));
  const [name, credit] = (layouts as Record<string, readonly [string, string]>)[layout];
  return {
    trial: { format: 'open', track: layout, laps, seed: setup.seed },
    title: (mixed ? TITLE[era === 'lmp900' ? 'lmp900' : 'lmp1'] : TITLE[classes[0] as keyof typeof TITLE]) + (era === 'lmp900' ? '' : ' · ' + stages[era]),
    trackName: name, credit,
    classes,
    state,
    // A race too short for a stop still takes the pace calls.
    calls: calls(field.plan.weather !== 'dry'),
    field: { seed: setup.seed, laps, weather: field.plan.weather, entries },
    layout: () => loadEnduranceLayout(layout, cars),
    cars: async () => {
      const lists = new Map(await Promise.all(classes.map(async c => [c, await garage(c)] as const)));
      const taken = new Set<string>();
      const painted = entries.map(e => {
        // A team's cars take its paintings in order. A second team of the same name on the same car goes plain.
        const own = lists.get(e.classId)!.find(c => c.id === e.model)?.liveries.filter(l => l.name === e.teamName) ?? [];
        const livery = own.find(l => !taken.has(e.classId + '/' + l.id)
          && `../../content/generated/${folderOf(e.classId)}/liveries/${e.classId}/${l.id}.webp` in paints)?.id ?? '';
        if (livery) taken.add(e.classId + '/' + livery);
        return { classId: e.classId, model: e.model, livery, driver: e.driver };
      });
      return (await import('./factory.ts')).loadField(painted as never);
    },
  };
}
