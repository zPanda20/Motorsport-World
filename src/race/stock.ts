import type { TrackDef } from 'race-manager-3d-engine';
import { stockTracks, type StockTrack } from './stockTracks.ts';

export type StockTrial = { format: 'stock'; track: StockTrack; seed: 27 | 51 | 83; laps: 5 | 12 | 25; cautions?: boolean;
  /** Extra laps after a late caution. Only with cautions. */
  overtime?: boolean };

export function parseStock(params: URLSearchParams): StockTrial {
  const track = params.get('track'), laps = params.get('laps'), seed = params.get('seed');
  const cautions = params.get('cautions') ?? 'on', overtime = params.get('overtime') ?? 'on';
  if (params.get('stock') !== 'race' || params.get('format') !== 'stock' || !track || !Object.hasOwn(stockTracks, track)
    || !laps || !['5', '12', '25'].includes(laps) || !seed || !['27', '51', '83'].includes(seed)
    || !['on', 'off'].includes(cautions) || !['on', 'off'].includes(overtime))
    throw Error('Unavailable Gen 4 race');
  return { format: 'stock', track, laps: Number(laps), seed: Number(seed), cautions: cautions === 'on',
    overtime: cautions === 'on' && overtime === 'on' } as StockTrial;
}

export async function loadStockLayout(id: StockTrack): Promise<TrackDef> {
  const files = import.meta.glob<TrackDef>('../../content/generated/parc-ferme-gen4/tracks/*-oval.json', { import: 'default' });
  const data = id === 'watkins-glen-short' ?
    (await import('../../content/generated/parc-ferme/tracks/watkins-glen-short.json')).default :
    await files['../../content/generated/parc-ferme-gen4/tracks/' + id + '.json']();
  if (data.id !== id) throw Error('Inconsistent Gen 4 layout');
  return data as TrackDef;
}
