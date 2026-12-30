// The paper, as a plain list of headlines for now.
import { headline } from '../../../universe/api.ts';
import type { NewsItem } from '../../../universe/types.ts';
import { dateText } from '../format.ts';
import { html, none, type Html } from '../html.ts';
import type { Page, PageView } from '../page.ts';
import { poster, seatOf } from '../stage.ts';

/** A link target as the world names it ("person:id") in the pages' own addresses. */
export function routeOf(ref: string) {
  const [kind, ...rest] = ref.split(/[:/]/), id = rest.join(':');
  return ({ person: 'person/', org: 'team/', team: 'team/', series: 'standings/', event: 'result/' } as Record<string, string>)[kind]?.concat(id);
}
export function newsLine(item: NewsItem, { text, links }: ReturnType<typeof headline>) {
  const parts: (string | Html)[] = [text];
  for (const l of links) {
    const route = routeOf(l.ref);
    const at = parts.findIndex(p => typeof p === 'string' && p.includes(l.text));
    if (!route || at < 0 || !l.text) continue;
    const s = parts[at] as string, i = s.indexOf(l.text);
    parts.splice(at, 1, s.slice(0, i), html`<a href="#${route}">${l.text}</a>`, s.slice(i + l.text.length));
  }
  return html`<li class="w${item.weight}"><time>${dateText(item.date, false)}</time> <span>${parts}</span></li>`;
}

export function news(page: Page): PageView {
  const { world, data, ui } = page;
  const list = [...world.news].reverse().filter(n => (!ui.series || n.refs.seriesId === ui.series)
    && (ui.level === 'all' || (ui.level === 'mine' ? world.player.orgIds.includes(n.refs.orgId ?? '') || world.player.orgIds.includes(n.refs.otherOrgId ?? '') : n.weight > 1)));
  const shown = list.slice(0, 200);
  const years = [...new Set(shown.map(n => n.date.year))];
  // The latest big stories that have a team to show.
  const lead = shown.filter(n => n.weight > 2 && world.orgs[n.refs.orgId ?? '']).slice(0, 3).map(n => ({ n, org: world.orgs[n.refs.orgId!], h: headline(world, n) }));
  return {
    title: 'News',
    body: html`${lead.length ? html`<div class="wall three">${lead.map(({ n, org, h }) => poster(world, { href: routeOf(h.links.find(l => /^event/.test(l.ref))?.ref ?? '') ?? 'team/' + org.id, className: 'story', title: h.text.replace(/\.$/, ''), kicker: dateText(n.date, false), colours: org.colours, car: seatOf(world, org.id, n.refs.seriesId) }))}</div><br>` : none}<p class="tools">${page.select('level', [['big', 'Main stories'], ['all', 'Everything'], ...(world.player.orgIds.length ? [['mine', 'About my teams'] as const] : [])], 'Show')}
      ${page.select('series', [['', 'Every series'], ...data.series.filter(s => world.series[s.id]?.cycleId).map(s => [s.id, s.name] as const)], 'Series')}</p>
      ${years.map(y => html`<section><h2>${y}</h2><ol class="news">${shown.filter(n => n.date.year === y).map(n => newsLine(n, headline(world, n)))}</ol></section>`)}
      ${shown.length ? none : html`<p class="empty">No stories here yet.</p>`}`,
  };
}
