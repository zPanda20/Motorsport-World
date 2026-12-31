// The words for this module's news and inbox items, for src/universe/news.ts.
// It returns null for a type it does not know.
import type { Id, Inbox, NewsItem, World, WorldData } from '../types.ts';

type Item = Pick<NewsItem, 'type' | 'refs' | 'values'> | Pick<Inbox, 'type' | 'refs' | 'values'>;
type Text = { text: string; links: { text: string; ref: string }[] };
const money = (k: number) => k < 1000 ? `$${Math.round(k)}k` : `$${(k / 1000).toFixed(k < 10000 ? 2 : k < 100000 ? 1 : 0)}m`;

export function tiersText(w: World, item: Item, d: WorldData): Text | null {
  const r = item.refs, v = item.values ?? {}, links: Text['links'] = [];
  const link = (text: string | undefined, ref: string) => { if (text) links.push({ text, ref }); return text ?? 'someone'; };
  const org = (id = r.orgId) => link(w.orgs[id ?? '']?.name, `org:${id}`);
  const series = (id: Id | undefined = r.seriesId) => link(d.series.find(s => s.id === id)?.name, `series:${id}`);
  const make = () => link(d.makes.find(m => m.id === r.makeId)?.name, `make:${r.makeId}`);
  // The class only matters where a series has more than one.
  const cls = () => {
    const def = d.series.find(s => s.id === r.seriesId), name = d.classes.find(c => c.id === v.classId)?.name;
    return name && def?.cycles.some(c => c.classes.length > 1) ? ` (${name})` : '';
  };
  let text: string;
  switch (item.type) {
    case 'tiers/promotion-offer': text = `${org()} have earned a place in ${series()}${cls()} for next season. Do you want to go up?`; break;
    case 'tiers/promoted': text = `${org()} are promoted from ${series(String(v.from))} to ${series()}${cls()}.`; break;
    case 'tiers/relegated': text = `${org()} are relegated from ${series()}${cls()} to ${series(String(v.to))}.`; break;
    case 'tiers/refused': text = `${org()} turn down a place in ${series()}${cls()} and stay in ${series(String(v.from))}.`; break;
    case 'tiers/left': text = `${org()} leave ${series()}${cls()}.`; break;
    case 'tiers/folded': text = `${org()} have run out of money and close their doors.`; break;
    case 'tiers/rescued': text = `A new backer saves ${org()}.`; break;
    case 'tiers/entered': text = `${org()} enter ${series()}${cls()}.`; break;
    case 'tiers/new-team': text = `A new team: ${org()} join ${series()}${cls()}.`; break;
    case 'tiers/factory-enters': text = `${make()} enter ${series()}${cls()} with a factory team, ${org()}.`; break;
    case 'tiers/comeback': text = `${make()} give ${org()} more money to win back their place in ${series()}${cls()}.`; break;
    case 'tiers/challenge': text = `${org()} spend ${money(Number(v.cost))} to catch ${org(r.otherOrgId)} in ${series()}${cls()}.`; break;
    case 'tiers/bought-out': text = `${org()} buy ${link(w.people[r.personId ?? '']?.name, `person:${r.personId}`)} out of the contract with ${org(r.otherOrgId)}${Number(v.fee) ? ` for ${money(Number(v.fee))}` : ''}.`; break;
    case 'tiers/series-struggles': text = `${series()} has a hard year: sponsors and spectators are staying away.`; break;
    default: return null;
  }
  return { text, links };
}
