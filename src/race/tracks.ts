import type { TrackDef } from 'race-manager-3d-engine';
import type { TrackId } from '../world/season.ts';
import hockenheim from '../../content/hockenheim.json' with { type: 'json' };
import fuji from '../../content/generated/parc-ferme/tracks/fuji.json' with { type: 'json' };
import spa from '../../content/generated/parc-ferme/tracks/spa.json' with { type: 'json' };

export const tracks = { hockenheim, fuji, spa } as unknown as Record<TrackId, TrackDef>;
