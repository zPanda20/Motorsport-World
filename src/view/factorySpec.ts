import { liveryLayout, type CarSpec } from 'race-manager-3d-engine/render';
import type { teams } from '../race/grid.ts';

type Badge = [y: number, z: number, ny: number, nz: number, width: number, height: number];
type Body = {
  door: [number, number, number, number];
  roof: [number, number, number];
  badges: Badge[];
  colours: [string, string];
};

// Garage src/class1.ts. Local +X is driver's left, +Z is forward.
export const bodies: Record<keyof typeof teams, Body> = {
  mazda: {
    door: [0.864, 0.56, 0.1, -0.08], roof: [1.146, -0.3, 0],
    badges: [[0.428, 2.455, 0, 1, 0.22, 0.182], [0.62, -2.2, 0, -1, 0.16, 0.132]],
    colours: ['#1f55b5', '#e9e7e0'],
  },
  peugeot: {
    door: [0.864, 0.55, 0.03, -0.08], roof: [1.146, -0.58, -0.024],
    badges: [[0.42, 2.472, 0.3, 0.954, 0.2, 0.217], [0.703, -2.178, 0, -1, 0.115, 0.125]],
    colours: ['#1c2f63', '#e9e7e0'],
  },
  lamborghini: {
    door: [0.866, 0.55, 0.32, -0.11], roof: [1.146, -0.26, -0.035],
    badges: [[0.534, 2.28, 0.97, 0.25, 0.16, 0.184], [0.56, -2.198, 0, -1, 0.085, 0.098]],
    colours: ['#6fae1c', '#16181b'],
  },
  volvo: {
    door: [0.864, 0.55, 0, -0.08], roof: [1.133, -0.74, -0.045],
    badges: [[0.413, 2.5, 0, 1, 0.19, 0.19], [0.745, -2.196, 0.2, -0.98, 0.13, 0.13]],
    colours: ['#1b57a6', '#16181b'],
  },
};

export function factorySpec(model: keyof typeof teams): CarSpec {
  const { door: [x, y, z, lean], roof: [top, offset, slope] } = bodies[model];
  return {
    livery: { Paint: 1, Paint2: 2 },
    layout: liveryLayout({ length: 5.2, width: 2, height: 1.2 }),
    plates: [
      { name: 'left', center: [x, y, z], normal: [1, lean, 0], up: [0, 1, 0], width: 0.36 },
      { name: 'right', center: [-x, y, z], normal: [-1, lean, 0], up: [0, 1, 0], width: 0.36 },
      { name: 'roof', center: [0, top, offset], normal: [0, 1, slope], up: [0, 0, 1], width: 0.36 },
    ],
    lamps: { Headlight: { color: '#fff4dc', strength: 1.2 }, Taillight: { color: '#ff2a2a', strength: 1.5 } },
  };
}
