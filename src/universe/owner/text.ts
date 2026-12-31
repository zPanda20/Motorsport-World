// The words for this module's news and inbox items. src/universe/news.ts can hand any item whose type
// starts with 'owner/' to ownerText; it returns null for a type it does not know.
import type { Inbox, NewsItem, World, WorldData } from '../types.ts';
import { def, money } from './state.ts';

type Item = Pick<NewsItem, 'type' | 'refs' | 'values'> | Pick<Inbox, 'type' | 'refs' | 'values'>;
type Text = { text: string; links: { text: string; ref: string }[] };

export function ownerText(w: World, item: Item, d: WorldData): Text | null {
  const r = item.refs, v = item.values ?? {}, links: Text['links'] = [];
  const link = (text: string | undefined, ref: string) => { if (text) links.push({ text, ref }); return text ?? 'someone'; };
  const person = () => link(w.people[r.personId ?? '']?.name, `person:${r.personId}`);
  const org = () => link(w.orgs[r.orgId ?? '']?.name, `org:${r.orgId}`);
  const other = () => link(w.orgs[r.otherOrgId ?? '']?.name, `org:${r.otherOrgId}`);
  const series = () => link(def(d, r.seriesId ?? '')?.name, `series:${r.seriesId}`);
  const partner = () => link(w.partners[r.partnerId ?? '']?.name, `partner:${r.partnerId}`);
  const make = () => d.makes.find(m => m.id === r.makeId)?.name;
  const n = (k: string) => Number(v[k] ?? 0);
  let text: string;
  switch (item.type) {
    case 'owner/signed': text = `${person()} signs for ${org()}${r.seriesId ? ` in ${series()}` : ''}, ${n('from') === n('until') ? `for ${n('until')}` : `${n('from')} to ${n('until')}`}`; break;
    case 'owner/bought-out': text = `${org()} buy ${person()} out of the contract with ${other()}${n('fee') ? ` for ${money(n('fee'))}` : ''}`; break;
    case 'owner/offer-refused': text = `${person()} turns ${org()} down${v.reason ? `: ${String(v.reason).replace(/\.$/, '')}` : ''}`; break;
    case 'owner/renewed': text = `${person()} stays with ${org()} until ${n('until')}`; break;
    case 'owner/released': text = `${org()} release ${person()}`; break;
    case 'owner/sponsor-offer': text = `${partner()} offer ${org()} ${money(n('pay'))} a season for ${n('years') === 1 ? 'one season' : `${n('years')} seasons`}`; break;
    case 'owner/sponsor-signed': text = `${partner()} ${v.role === 'title' ? 'become title sponsor of' : 'sponsor'} ${org()} until ${n('until')}`; break;
    case 'owner/team-bought': text = `${org()} have a new owner${n('price') ? `. The price was ${money(n('price'))}` : ''}`; break;
    case 'owner/debt-warning': text = `${org()} are deep in debt. If they still owe more than ${money(n('limit'))} when the ${n('year')} season ends, a backer takes the team over`; break;
    case 'owner/taken-over': text = `A backer pays the ${money(n('owed'))} ${org()} owe and takes the team over from its owner`; break;
    case 'owner/team-founded': text = `A new team: ${org()}`; break;
    case 'owner/grid-places-sold': text = `${org()} sell their places in ${series()} to ${other()}`; break;
    case 'owner/series-entered': { const m = make(); text = `${org()} enter ${series()} with ${n('cars') === 1 ? 'one car' : `${n('cars')} cars`}${m ? ` from ${m}` : ''}`; break; }
    case 'owner/series-left': text = `${org()} leave ${series()}`; break;
    case 'owner/upgrade-arrived': text = n('flop') ? `${org()}: the ${String(v.name).toLowerCase()} is on the car and it did not work` : `${org()}: the ${String(v.name).toLowerCase()} is on the car, worth ${n('gain')}% ${v.stat}`; break;
    default: return null;
  }
  return { text, links };
}
