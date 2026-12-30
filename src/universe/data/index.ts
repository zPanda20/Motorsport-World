import type { WorldData } from '../types.ts';
import { classes, disciplines, eras, makes, models, points } from './static.ts';
import { tracks } from './tracks.ts';
import { series } from './series.ts';

export const DATA: WorldData = { eras, disciplines, tracks, makes, models, classes, points, series };
