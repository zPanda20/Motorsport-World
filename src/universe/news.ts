// News as words. Items are data; this is the only place that turns them into sentences.
import type { Inbox, NewsItem, World, WorldData } from './types.ts';
import { ownerText } from './owner/text.ts';
import { tiersText } from './tiers/text.ts';
import { areRivals } from './stories.ts';

const nth = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
type Text = { text: string; links: { text: string; ref: string }[] };
const CROWN = { 'le-mans': 'the 24 Hours of Le Mans', 'indy-500': 'the Indianapolis 500', monaco: 'the Monaco Grand Prix' } as const;

export function textOf(world: World, item: NewsItem | Inbox, data: WorldData): Text {
  try {
    if (item.type.startsWith('owner/')) { const t = ownerText(world, item as NewsItem, data); if (t) return t; }
    if (item.type.startsWith('tiers/')) { const t = tiersText(world, item as NewsItem, data); if (t) return t; }
    return core(world, item, data);
  } catch { return { text: item.type, links: [] }; }
}

function core(world: World, item: NewsItem | Inbox, data: WorldData): Text {
  const links: Text['links'] = [];
  const r = item.refs ?? {}, v = item.values ?? {};
  const link = (text: string | undefined, ref: string) => { if (text) links.push({ text, ref }); return text ?? 'Someone'; };
  const person = (id = r.personId) => link(id && world.people[id]?.name, 'person:' + id);
  const org = (id = r.orgId) => link(id && world.orgs[id]?.name, 'org:' + id);
  const series = () => link(data.series.find(s => s.id === r.seriesId)?.name, 'series:' + r.seriesId);
  const make = () => link(data.makes.find(m => m.id === r.makeId)?.name, 'make:' + r.makeId);
  const event = () => link(String(v.name ?? world.calendar.find(e => e.id === r.eventId)?.name ?? 'the race'), 'event:' + r.eventId);
  const both = () => r.otherPersonId ? person() + ' and ' + person(r.otherPersonId) : person();
  let text: string;
  switch (item.type) {
    case 'race/won': text = `${both()} won ${event()} for ${org()} (${series()}, round ${v.round} of ${v.rounds}).`; break;
    case 'race/crown': text = `${both()} won ${link(CROWN[v.crown as keyof typeof CROWN], 'event:' + r.eventId)} for ${org()}.`; break;
    case 'injury': text = `${person()} is hurt and out for ${v.weeks} ${v.weeks === 1 ? 'week' : 'weeks'}.`; break;
    case 'season/champion': text = `${person()} is the ${v.year} ${series()} champion${r.orgId ? ' with ' + org() : ''}.`; break;
    case 'retired': text = `${person()} retires at ${v.age}${Number(v.titles) ? ', a ' + (Number(v.titles) > 1 ? v.titles + '-time ' : '') + 'champion' : ''}.`; break;
    case 'rules/rumour': text = `Paddock talk: ${series()} is working on new rules (${v.name}), some time between ${v.from} and ${v.to}.`; break;
    case 'rules/announced': text = `${series()} will change its rules in ${v.year}: ${v.name}. Every car will be new.`; break;
    case 'rules/starts': text = `New rules in ${series()} from ${v.year}: ${v.name}.`; break;
    case 'series/rumour': text = `Paddock talk: a new series, ${series()}, could start between ${v.from} and ${v.to}.`; break;
    case 'series/announced': text = `${series()} is confirmed. Its first season is ${v.year}.`; break;
    case 'series/opens': text = `${series()} holds its first season in ${v.year}.`; break;
    case 'team/folded': text = `${org()} has closed its doors.`; break;
    case 'team/left': text = `${org()} leaves ${series()}: ${make()} has no car for the new rules.`; break;
    case 'team/entered': text = `${org()} enters ${series()}${v.factory ? ' as the ' + make() + ' factory team' : ''}.`; break;
    case 'support/up': text = `${make()} steps up its support for ${org()} in ${series()}.`; break;
    case 'support/down': text = `${make()} cuts its support for ${org()} in ${series()}.`; break;
    case 'evo': text = `${make()} brings a new car: the ${v.model}, from ${v.year}.`; break;
    case 'gt3/joins': text = `${org()} comes into ${series()} with the ${v.model}.`; break;
    case 'gt3/new-make': text = `${org()} buys the ${v.model} for ${series()}.`; break;
    case 'stories/rivals': text = v.first === 1 ? `${org()} takes the ${series()} team title, with its rival ${org(r.otherOrgId)} ${nth(Number(v.second))}.`
      : `${org()} finishes ahead of its rival ${org(r.otherOrgId)} in ${series()}, ${nth(Number(v.first))} to ${nth(Number(v.second))}.`; break;
    case 'tiers/challenge': text = `${org()} spends big to catch ${r.orgId && r.otherOrgId && areRivals(r.orgId, r.otherOrgId) ? 'its rival ' : ''}${org(r.otherOrgId)} in ${series()}.`; break;
    default: text = item.type.replace(/[/-]/g, ' ');
  }
  return { text, links };
}
