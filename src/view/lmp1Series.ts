import type { CarSpec, LiveryLayout, NumberStyle } from 'race-manager-3d-engine/render';

// Type-only boundary for the Garage's LMP1 and GTE lists (its src/lmp1.ts and src/gte.ts),
// which are a later revision than the lists behind ./series.ts and say a little more.
type Vec3 = [number, number, number];
/** One painting: `plate` is the team's own number plate, `oneOff` marks a special that comes out sometimes. */
export interface FactoryLivery { id: string; name: string; race?: string; colours?: [string, string]; plate?: NumberStyle; oneOff?: 'now and then' | 'often' }
export interface SeriesCar<Id extends string> {
  id: Id;
  name: string;
  spec: CarSpec & { layout: LiveryLayout };
  badge: { center: Vec3; normal: Vec3; width: number; height: number }[];
  liveries: FactoryLivery[];
  twoTone?: boolean;
  spaces: unknown[];
}
