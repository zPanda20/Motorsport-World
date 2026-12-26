import { createRaceContext, initPhysics, Track, type RulesPlugin, type TrackDef } from 'race-manager-3d-engine';
import hockenheim from '../../content/hockenheim.json' with { type: 'json' };
import { c1Rules } from '../rules/c1/rules.ts';

export async function prepareContext(rules: RulesPlugin = c1Rules) {
  await initPhysics();
  // Build the lines from this car, surface and track on each invocation.
  // JSON imports widen coordinate pairs to number[]; Track validates the definition.
  const track = new Track(hockenheim as unknown as TrackDef);
  const ctx = createRaceContext(track, rules);
  const line = ctx.lines.main;
  for (let i = 0; i < line.path.count; i++) {
    const edge = Math.abs(line.d[i]) + rules.vehicle.width / 2;
    if (!(edge <= line.path.halves[i]) || !Number.isFinite(line.vCap[i]) || line.vCap[i] <= 0) {
      throw new Error(`Invalid C1 racing line at sample ${i}`);
    }
  }
  return ctx;
}
