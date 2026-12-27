import type { CarSpec, LiveryLayout } from 'race-manager-3d-engine/render';

// Type-only boundary for Garage model specifications. Keep its gallery,
// logo editor and game list out of the race build.
type Vec3 = [number, number, number];
export interface SeriesCar<Id extends string> {
  id: Id;
  name: string;
  spec: CarSpec & { layout: LiveryLayout };
  badge: { center: Vec3; normal: Vec3; width: number; height: number }[];
  liveries: { id: string; name: string; race?: string }[];
  helmet?: Vec3;
  spaces: unknown[];
}
