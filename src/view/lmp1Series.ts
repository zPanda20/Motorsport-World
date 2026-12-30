import type { CarSpec, LiveryLayout } from 'race-manager-3d-engine/render';

// Type-only boundary for the Garage's LMP1 and GTE lists (its src/lmp1.ts and src/gte.ts),
// which are a later revision than the lists behind ./series.ts and say a little more.
type Vec3 = [number, number, number];
export interface SeriesCar<Id extends string> {
  id: Id;
  name: string;
  spec: CarSpec & { layout: LiveryLayout };
  badge: { center: Vec3; normal: Vec3; width: number; height: number }[];
  liveries: { id: string; name: string; race?: string; colours?: [string, string] }[];
  twoTone?: boolean;
  spaces: unknown[];
}
