import * as THREE from 'three';
import { barriersOf, roadLift, Track, type Side, type TrackDef } from 'race-manager-3d-engine';
import { buildTrackModel, createStage } from 'race-manager-3d-engine/render';
import type { Track as ViewTrack } from 'race-manager-3d-engine';
import { apronBeside, runoff } from '../../content/generated/parc-ferme-gen4/rules/openwheel/runoff';
import { buildGround, plainGrass } from '../../content/generated/parc-ferme-gen4/client/src/race/ground';
import { buildPitLane } from '../../content/generated/parc-ferme-gen4/client/src/race/pitLane';
import { band, chequers } from '../../content/generated/parc-ferme-gen4/client/src/race/scenery';
import { paintBoards } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/boards';
import { buildHorizon } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/horizon';
import { lookOf } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/looks';
import { Room } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/room';
import { buildSpeedway } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/speedway';
import { SPEEDWAYS, type Speedway } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/speedways';
import { buildStreet } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/street';
import { drawTrees, plantTrees } from '../../content/generated/parc-ferme-gen4/client/src/race/trackside/trees';
import { lightCircuit } from './circuit.ts';

// Daytona and Indianapolis have palettes and survey data but no dedicated
// Speedway plans in Parc Fermé. Approximate the main stands using its builder.
function stands(indy: boolean): Speedway {
  return {
    grounds: { buildings: [], ponds: [], roads: [], trees: [] },
    stands: indy ? [
      { from: -530, to: 500, depth: 42, rake: 0.6, roof: 21, block: 110 },
      { from: 520, to: 1200, depth: 23, rake: 0.48, block: 73 },
      { from: 2820, to: 3500, depth: 26, rake: 0.5, block: 80 },
    ] : [
      { from: -620, to: 630, depth: 64, rake: 0.62, block: 105, checks: ['#a53136', '#2062a2'] },
    ],
    seats: '#808186', front: '#d8dbde', lane: '#89888a', along: 0,
    towers: [{ from: -150, to: 160, near: indy ? 59 : 84, depth: 14,
      height: indy ? 37 : 53, colour: '#dededd', sign: '#1e3551' }],
    lawn: indy ? undefined : {
      from: -228, to: 228, shades: ['#44833a', '#4a8b38'],
      signs: [{ at: 0, word: 'DAYTONA', size: 95, colours: ['#f4f3ee', '#f4f3ee'] }],
    },
    lots: [{ from: 1270, to: 2560, side: -1, near: 34, far: 120, what: 'campers', full: 0.58 }],
  };
}

// Dry oval subset of Parc Fermé's world.ts, scenery.ts and trackside.ts.
// Draw the wall and apron from the same widths the stock simulation uses.
export function ovalCircuit(canvas: HTMLCanvasElement, id: string, definition: TrackDef) {
  const files = import.meta.glob('../../content/generated/parc-ferme-gen4/tracks/cameras/*-oval.json',
    { eager: true, import: 'default' });
  const cameras = files['../../content/generated/parc-ferme-gen4/tracks/cameras/' + id + '.json'];
  if (definition.id !== id || !Array.isArray(cameras) || !cameras.length) throw Error('Invalid oval or cameras for ' + id);
  const track = new Track({ ...definition, cameras });
  const look = lookOf(id);
  const { palette } = look;
  const stage = createStage(canvas, track, { sky: palette.sky, ground: palette.bounce });
  const roads = buildTrackModel(track);
  const land = roads.getObjectByName('Ground') as THREE.Mesh;
  const plan = SPEEDWAYS[id] ?? stands(id === 'indianapolis-oval');
  const grass = plainGrass(palette.grass);
  const ground = plan.ground?.(track, grass);
  land.geometry.dispose();
  land.geometry = new THREE.PlaneGeometry(40_000, 40_000).rotateX(-Math.PI / 2);
  land.material = new THREE.MeshStandardMaterial({ color: grass, roughness: 1 });
  land.renderOrder = -2;
  const { main } = track.paths;
  let low = Infinity;
  for (let s = 0; s < main.length; s += 10) {
    for (const d of [-24, -12, 0, 12, 24]) low = Math.min(low, track.heightAt(...main.pointAt(s, d)));
  }
  land.position.y = ground?.plain ?? low - 1;
  const horizon = buildHorizon(look);
  horizon.position.y = land.position.y;
  if (look.road) {
    const asphalt = roads.getObjectByName('Road_main_asphalt') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    asphalt.material.color.set(look.road);
    // Keep the engine's 3 cm separation. A large depth offset pushes the
    // pit lane through the ground when seen from the Dover grandstand.
  }
  const barriers = barriersOf(track, runoff.width);
  const room = new Room(track, barriers);
  const heightAt = ground?.heightAt ?? track.heightAt.bind(track);
  const speedway = buildSpeedway(track, plan, room, barriers, heightAt);
  const trees = plantTrees(track, room, palette).filter(({ x, z }) => main.project(x, z).lateral > 0);
  trees.push(...speedway.trees);
  for (const tree of trees) {
    const distance = room.fromRoad(tree.x, tree.z, 150);
    if (distance >= 60) tree.far = distance < 150 ? 1 : 2;
  }
  const pits = buildPitLane(track, look.garages === false ? look.colours : null, look.pitFloors, look.garages !== false);
  const fence = buildStreet(track, barriers, () => null, [{ from: 0, to: main.length, side: 1 }], look);
  const lift = roadLift('main') - 0.02;
  function edges(side: Side) {
    const limits = side === 1 ? barriers.right : barriers.left;
    const wall = (s: number) => limits[main.indexAt(main.wrap(s))];
    const half = (s: number) => main.halfAt(main.wrap(s));
    const paved = (s: number) => Math.min(wall(s), half(s) + apronBeside(track, main.wrap(s), side));
    const crossesPit = (s: number, d: number, gap: number) => {
      const pit = track.paths.pit;
      return pit && pit.project(...main.pointAt(main.wrap(s), side * d)).dist < pit.width / 2 + gap;
    };
    const paints = ((side < 0 || look.bothWalls) && look.wall) || ['#a4a9ad', '#b9bdc0'];
    return [
      band(track, s => [0, 0.1, 0.3, 0.6, 1].map(t => [side * (half(s) + (paved(s) - half(s)) * t), lift]),
        s => paved(s) > half(s) && !crossesPit(s, half(s), 1) ? '#5b5e62' : null, 3),
      band(track, s => {
        const bend = Math.min(paved(s) + 4, wall(s));
        return [[side * paved(s), lift], ...[0, 0.25, 0.5, 0.75, 1].map((t): [number, number] =>
          [side * (bend + (wall(s) - bend) * t), 0])];
      }, s => (side < 0 && plan.lawn && main.wrap(s - plan.lawn.from) < plan.lawn.to - plan.lawn.from)
        || crossesPit(s, paved(s) + 2, 1) || wall(s) <= paved(s) ? null : palette.verge, 3),
      band(track, s => {
        const front = side * wall(s), back = front + side * 0.4;
        return [[front, -0.5], [front, 0.95], [back, 0.95], [back, -0.5]];
      }, s => crossesPit(s, wall(s), 0.5) ? null : paints[Math.floor(s / 3) % 2], 3),
    ];
  }
  stage.scene.add(buildGround(track, palette.grass, ground), roads, horizon, pits.group,
    ...edges(-1), ...edges(1), chequers(track), ...fence, ...speedway.meshes,
    ...(plan.paint?.(track, track) ?? []), ...drawTrees({ heightAt }, trees, palette));
  paintBoards(stage.scene, look.towns, look.banners);
  lightCircuit(stage.scene);
  // Same public camera/placement API, separate private fields across versions.
  // Keep the stock Track instance so wheel and camera heights use progressive banking.
  return { track: track as unknown as ViewTrack, stage, horizon, solids: [...speedway.solids, ...pits.solids], cover: undefined, clouds: undefined };
}
