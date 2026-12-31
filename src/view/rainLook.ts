// What rain does to the picture: the sky clouds over, the light goes flat, the haze closes in and the
// road darkens and shines. One place for every race of the world that reports its weather in 'weather'
// events, whichever lane's rules it runs on. Only the picture: nothing here reaches the race.
import * as THREE from 'three';

const CLOUD = new THREE.Color('#8c959c');
const WET_ROAD = 0.5;

export type RainLook = {
  /** `rain` and `water` from 0 to 1, as the rules report them; `dt` in seconds of playback, 0 to jump. */
  set(rain: number, water: number, dt: number): void;
};

export function rainLook(scene: THREE.Scene, horizon: THREE.Object3D): RainLook {
  const sky = (scene.background as THREE.Color).clone();
  const fog = scene.fog instanceof THREE.Fog ? scene.fog : undefined;
  const far = fog?.far ?? 0;
  const lights: { light: THREE.Light; intensity: number; colour: THREE.Color; dim: number }[] = [];
  const roads: { material: THREE.MeshStandardMaterial; colour: THREE.Color; roughness: number }[] = [];
  const backdrop: { material: THREE.Material & { color: THREE.Color }; colour: THREE.Color }[] = [];
  scene.traverse(o => {
    if (o instanceof THREE.HemisphereLight) lights.push({ light: o, intensity: o.intensity, colour: o.color.clone(), dim: 0.8 });
    else if (o instanceof THREE.DirectionalLight) lights.push({ light: o, intensity: o.intensity, colour: o.color.clone(), dim: 0.3 });
    else if (o instanceof THREE.Mesh && o.name.startsWith('Road_') && o.material instanceof THREE.MeshStandardMaterial)
      roads.push({ material: o.material, colour: o.material.color.clone(), roughness: o.material.roughness });
  });
  // The horizon is lit and hazed into the sky's colour when it is built, so it is tinted as a whole.
  horizon.traverse(o => {
    const material = (o as THREE.Mesh).material as (THREE.Material & { color?: THREE.Color }) | undefined;
    if (material?.color) backdrop.push({ material: material as THREE.Material & { color: THREE.Color }, colour: material.color.clone() });
  });
  const tint = new THREE.Color(CLOUD.r / Math.max(0.01, sky.r), CLOUD.g / Math.max(0.01, sky.g), CLOUD.b / Math.max(0.01, sky.b));
  let cloud = -1, wet = -1;
  return {
    set(rain, water, dt) {
      // Clouds come before the rain and stay while the road is still wet.
      const overcast = Math.min(1, Math.max(rain * 1.5, water * 1.2, 0.5));
      const soaked = Math.min(1, water / 0.6);
      const ease = cloud < 0 || dt <= 0 ? 1 : Math.min(1, dt * 0.25);
      const nextCloud = cloud < 0 ? overcast : cloud + (overcast - cloud) * ease;
      const nextWet = wet < 0 ? soaked : wet + (soaked - wet) * ease;
      if (Math.abs(nextCloud - cloud) < 1e-4 && Math.abs(nextWet - wet) < 1e-4) return;
      cloud = nextCloud; wet = nextWet;
      (scene.background as THREE.Color).lerpColors(sky, CLOUD, cloud);
      if (fog) {
        fog.color.copy(scene.background as THREE.Color);
        fog.far = far * (1 - 0.45 * cloud);
      }
      for (const l of lights) {
        l.light.intensity = l.intensity * (1 - (1 - l.dim) * cloud);
        l.light.color.lerpColors(l.colour, CLOUD, cloud * 0.6);
      }
      for (const b of backdrop) b.material.color.copy(b.colour).lerp(b.colour.clone().multiply(tint), cloud);
      for (const r of roads) {
        r.material.color.copy(r.colour).multiplyScalar(1 - (1 - WET_ROAD) * wet);
        r.material.roughness = r.roughness + (0.3 - r.roughness) * wet;
      }
    },
  };
}
