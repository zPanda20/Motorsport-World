import type { WorldData } from '../types.ts';
import { classes, disciplines, eras, makes, models, points } from './static.ts';
import { tracks } from './tracks.ts';
import { series } from './series.ts';
import { VOLTX_DATA } from '../../series/voltx/data.ts';

// A series that brings its own data replaces the stand-ins here: same ids win, the rest is added.
const mine = <T extends { id: string }>(ours: T[], theirs: T[]): T[] => [...ours.filter(t => !theirs.some(o => o.id === t.id)), ...theirs];
const withVoltx = <T extends { id: string }>(ours: T[], theirs: T[], drop: (t: T) => boolean): T[] => {
  const kept = ours.filter(t => !drop(t));
  // Keep the series in its place in the list, so the order of a weekend stays the same.
  const at = ours.findIndex(drop);
  const rest = mine(kept, theirs);
  return at < 0 ? rest : [...rest.filter(t => kept.indexOf(t) >= 0 && kept.indexOf(t) < at), ...rest.filter(t => kept.indexOf(t) < 0), ...rest.filter(t => kept.indexOf(t) >= at)];
};

export const DATA: WorldData = {
  eras, disciplines, makes, classes,
  tracks: withVoltx(tracks, VOLTX_DATA.tracks, t => t.source?.catalogue === 'voltx'),
  models: withVoltx(models, VOLTX_DATA.models, m => m.classId === 'voltx'),
  points: mine(points, VOLTX_DATA.points),
  series: withVoltx(series, VOLTX_DATA.series, s => s.id === 'voltx'),
};
