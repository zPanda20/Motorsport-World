import * as THREE from 'three';
import { Track, type TrackDef } from 'race-manager-3d-engine';
import { buildTrackModel, createStage } from 'race-manager-3d-engine/render';
import cameras from '../../content/generated/parc-ferme/tracks/cameras/hockenheim.json';
import definition from '../../content/hockenheim.json';
import { buildGround } from '../../content/generated/parc-ferme/client/src/race/ground';
import { buildScenery } from '../../content/generated/parc-ferme/client/src/race/scenery';
import { buildHorizon } from '../../content/generated/parc-ferme/client/src/race/trackside/horizon';
import { lookOf } from '../../content/generated/parc-ferme/client/src/race/trackside/looks';

// Parc Fermé world.ts, dry Hockenheim only. No TV, rooms or worker dependencies.
export function circuit(canvas: HTMLCanvasElement) {
  const track = new Track({ ...definition, cameras } as unknown as TrackDef);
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
  stage.scene.traverse(o => {
    if (o instanceof THREE.HemisphereLight) o.intensity = 2.35;
    if (o instanceof THREE.DirectionalLight) {
      // The default depth bias is too large for the low C1 bodywork.
      o.shadow.bias = -0.00005;
      o.shadow.normalBias = 0.008;
    }
  });
  const road = roads.getObjectByName('Road_main_asphalt');
  if (!road) throw new Error('Hockenheim asphalt missing');
  return { stage, track, road, horizon, solids: scenery.solids };
}
