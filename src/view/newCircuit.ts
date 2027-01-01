// The newest circuits with Parc Fermé's own newest scenery (its world.ts and broadcast.ts): real land, night,
// and roofs that let the cars show from above. The other circuits keep the older scenery of circuit.ts.
import * as THREE from 'three';
import { Track } from 'race-manager-3d-engine';
import { buildTrackModel, createStage } from 'race-manager-3d-engine/render';
import { buildGround } from '../../content/generated/parc-ferme-circuits/client/src/race/ground';
import { buildLand, OVER_TOWN } from '../../content/generated/parc-ferme-circuits/client/src/race/land';
import { buildScenery } from '../../content/generated/parc-ferme-circuits/client/src/race/scenery';
import { paintAngola } from '../../content/generated/parc-ferme-circuits/client/src/race/trackside/angolaPaint';
import { paintBoards } from '../../content/generated/parc-ferme-circuits/client/src/race/trackside/boards';
import { buildHorizon } from '../../content/generated/parc-ferme-circuits/client/src/race/trackside/horizon';
import { lookOf } from '../../content/generated/parc-ferme-circuits/client/src/race/trackside/looks';
import { lightCircuit } from './circuit.ts';

/** Seconds in which a roof fades, and how much of it is left then. */
const ROOF_FADE = 0.35, ROOF_LEFT = 0.12;
type Place = { x: number; y: number; z: number };
type Floors = { floorAt(x: number, z: number): number; floorUnderHelicopter(x: number, z: number, y: number): number };
type Roof = { over: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>[]; covers(x: number, z: number): boolean; indoors?(x: number, y: number, z: number): boolean };

export function newCircuit(canvas: HTMLCanvasElement, track: Track) {
  const look = lookOf(track.def.id), { palette, night } = look;
  // The cameras ask for the land's height, so the land goes first.
  const land = buildLand(track), scenery = buildScenery(track, land);
  paintBoards(scenery.group, look.towns, look.banners);
  paintAngola(scenery.group);
  const stage = createStage(canvas, track, { sky: palette.sky, ground: palette.bounce,
    ...(night && { sun: night.lamps, sunFrom: [0.12, 1, 0.08] as [number, number, number] }) });
  if (look.haze && stage.scene.fog instanceof THREE.Fog) [stage.scene.fog.near, stage.scene.fog.far] = look.haze;
  const roads = buildTrackModel(track), plain = roads.getObjectByName('Ground') as THREE.Mesh;
  plain.removeFromParent();
  plain.geometry.dispose();
  const horizon = buildHorizon(look);
  horizon.position.y = scenery.group.getObjectByName('Land')!.position.y;
  stage.scene.add(...(land ? [land.ground, ...(land.roof ? [land.roof] : [])] : [scenery.ground?.mesh ?? buildGround(track, palette.grass, scenery.ground)]),
    roads, scenery.group, horizon);
  lightCircuit(stage.scene);
  if (night) stage.scene.traverse(o => {
    if (o instanceof THREE.DirectionalLight) o.intensity = night.strength;
    if (o instanceof THREE.HemisphereLight) { o.color.set(night.fill); o.intensity = night.fillStrength; }
  });
  const road = roads.getObjectByName('Road_main_asphalt');
  if (!road) throw new Error(track.def.id + ' asphalt missing');

  const heightAt = track.heightAt.bind(track);
  const floors: Floors | null = land ?? (look.over ? { floorAt: heightAt, floorUnderHelicopter: (x, z, y) => Math.max(heightAt(x, z), y + OVER_TOWN) } : null);
  const roof: Roof | null = land ? { over: land.over, covers: land.inTunnel } : scenery.roof;
  const cover = {
    /** Before the camera moves: what it has to stay above. */
    before(car: Place, flying: boolean) {
      if (floors) stage.groundAt = flying ? (x, z) => floors.floorUnderHelicopter(x, z, car.y) : floors.floorAt;
    },
    /** After it: from above, a roof would hide the car the picture is about. At a cut it doesn't fade. */
    after(car: Place, cut: boolean, seconds: number) {
      if (!roof) return;
      const { x, y, z } = stage.camera.position;
      const hidden = y > car.y + 5 && roof.covers(car.x, car.z) && !roof.indoors?.(x, y, z);
      const share = cut ? 1 : 1 - Math.exp(-seconds / ROOF_FADE);
      for (const { material } of roof.over) {
        material.opacity += ((hidden ? ROOF_LEFT : 1) - material.opacity) * share;
        const solid = material.opacity > 0.99;
        if (material.transparent !== solid) continue;
        material.transparent = !solid;
        material.depthWrite = solid;
        material.needsUpdate = true;
      }
    },
  };
  return { stage, track, road, horizon, solids: [...scenery.solids, ...(land?.solids ?? [])], cover, clouds: night?.clouds as string | undefined };
}
