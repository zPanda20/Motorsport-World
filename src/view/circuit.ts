import * as THREE from 'three';
import { Track, type TrackDef } from 'race-manager-3d-engine';
import { buildTrackModel, createStage } from 'race-manager-3d-engine/render';
import type { Layout } from '../race/catalogue.ts';
import { tracks } from '../race/tracks.ts';
import type { TrackId } from '../world/season.ts';
import { isNewCircuit } from '../race/newCircuits.ts';
import { newCircuit } from './newCircuit.ts';
import { buildGround } from '../../content/generated/parc-ferme/client/src/race/ground';
import { buildScenery } from '../../content/generated/parc-ferme/client/src/race/scenery';
import { buildHorizon } from '../../content/generated/parc-ferme/client/src/race/trackside/horizon';
import { lookOf } from '../../content/generated/parc-ferme/client/src/race/trackside/looks';

// Parc Fermé world.ts, dry circuits only.
export function circuit(canvas: HTMLCanvasElement, id: Layout = 'hockenheim', override?: TrackDef) {
  const definitions = import.meta.glob('../../content/generated/parc-ferme/tracks/cameras/*.json', { eager: true, import: 'default' });
  const definition = override ?? tracks[id as TrackId];
  const cameras = definitions['../../content/generated/parc-ferme/tracks/cameras/' + id + '.json']
    // A layout from another pinned revision (Monaco, for GP1) brings its cameras along.
    ?? (override as { cameras?: unknown } | undefined)?.cameras;
  if (definition?.id !== id || !Array.isArray(cameras) || !cameras.length) throw Error('Invalid camera or layout for ' + id);
  const track = new Track({ ...definition, cameras } as unknown as TrackDef);
  if (isNewCircuit(track.def.id)) return newCircuit(canvas, track);
  const look = lookOf(track.def.id);
  const { palette } = look;
  const stage = createStage(canvas, track, { sky: palette.sky, ground: palette.bounce });
  const scenery = buildScenery(track);
  const roads = buildTrackModel(track);
  const plain = roads.getObjectByName('Ground') as THREE.Mesh;
  plain.removeFromParent();
  plain.geometry.dispose();
  const horizon = buildHorizon(look);
  horizon.position.y = scenery.group.getObjectByName('Land')!.position.y;
  stage.scene.add(buildGround(track, palette.grass, scenery.ground), roads, scenery.group, horizon);
  lightCircuit(stage.scene);
  const road = roads.getObjectByName('Road_main_asphalt');
  if (!road) throw new Error(id + ' asphalt missing');
  return { stage, track, road, horizon, solids: scenery.solids, cover: undefined, clouds: undefined };
}

export function lightCircuit(scene: THREE.Scene) {
  scene.traverse(o => {
    if (o instanceof THREE.HemisphereLight) o.intensity = 2.35;
    if (o instanceof THREE.DirectionalLight) {
      // The default depth bias is too large for the low C1 bodywork.
      o.shadow.bias = -0.00005;
      o.shadow.normalBias = 0.008;
    }
  });
}
