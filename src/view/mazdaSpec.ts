import { liveryLayout, type CarSpec } from 'race-manager-3d-engine/render';

// Livery Garage src/class1.ts, Mazda. +Z is forward and +X is driver's left.
export const mazdaSpec: CarSpec = {
  livery: { Paint: 1, Paint2: 2 },
  layout: liveryLayout({ length: 5.2, width: 2, height: 1.2 }),
  plates: [
    { name: 'left', center: [0.864, 0.56, 0.1], normal: [1, -0.08, 0], up: [0, 1, 0], width: 0.36 },
    { name: 'right', center: [-0.864, 0.56, 0.1], normal: [-1, -0.08, 0], up: [0, 1, 0], width: 0.36 },
    { name: 'roof', center: [0, 1.146, -0.3], normal: [0, 1, 0], up: [0, 0, 1], width: 0.36 },
  ],
  lamps: { Headlight: { color: '#fff4dc', strength: 1.2 }, Taillight: { color: '#ff2a2a', strength: 1.5 } },
};
