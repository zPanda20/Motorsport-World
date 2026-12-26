import * as THREE from 'three';
import { configureLiveryTexture, loadCar, RaceCar } from 'race-manager-3d-engine/render';
import glb from '../../content/generated/livery-garage/assets/class-1/mazda.glb?url';
import badge from '../../content/generated/livery-garage/assets/class-1/badges/mazda.png';
import factory from '../../content/generated/livery-garage/liveries/class-1/mazda-motorsports-1.webp';
import { mazdaSpec } from './mazdaSpec.ts';

export async function loadMazda() {
  // Load explicitly. The engine's general-purpose applyLivery falls back to generated paint.
  const loader = new THREE.TextureLoader();
  const [template, paint, map] = await Promise.all([
    loadCar(glb, mazdaSpec), loader.loadAsync(factory), loader.loadAsync(badge),
  ]);
  const { width, height } = template.layout;
  const image = paint.image as HTMLImageElement;
  if (image.width !== width || image.height !== height) throw new Error('Factory texture size mismatch');

  // Garage games.ts badge material and class1.ts front/rear placements.
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshStandardMaterial({
    map, transparent: true, roughness: 0.4, metalness: 0.1, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  for (const [y, z, w, h] of [[0.428, 2.455, 0.22, 0.182], [0.62, -2.2, 0.16, 0.132]]) {
    const emblem = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
    emblem.position.set(0, y, z);
    if (z < 0) emblem.rotation.y = Math.PI;
    template.root.add(emblem);
  }
  const car = new RaceCar(template);
  car.setColours('#1f55b5', '#e9e7e0');
  car.setLiveryTexture(configureLiveryTexture(paint));
  car.setNumber(27, { plate: 'white' });
  return car;
}
