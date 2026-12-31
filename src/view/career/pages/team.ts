// A team: its cars, people, deals and past seasons. The player's own teams come first.
import { countryName, ownerOf, rivalsOf, seriesViews, teamView, standingsOf } from '../../../universe/api.ts';
import type { Id } from '../../../universe/types.ts';
import { crownMark, numberOf, link, money, personLink, plural, regionNames, roleNames, teamLink, teamsOfPlayer } from '../format.ts';
import { html, none } from '../html.ts';
import { carPicture } from '../art.ts';
import { faceOf } from '../portraits/faces.ts';
import { poster, seatOf } from '../stage.ts';
import type { Page, PageView } from '../page.ts';
import { placeOf } from './standings.ts';

const supportNames = ['No support', 'Some support', 'Strong support', 'Most support'];

export function team(page: Page, inside = false): PageView {
  const { world, data, args } = page;
  const org = world.orgs[args[0]];
  if (!org) return list(page);
  const { entries, staff, seasons } = teamView(world, org.id);
  const views = seriesViews(world, data);
  const own = org.owner === 'player';
  const home = countryName(org.country), boss = ownerOf(world, org.id), rivals = rivalsOf(world, org.id);
  // Everybody who works here, the boss first, once each.
  const crew = new Map<Id, string>();
  if (boss) crew.set(boss.id, 'Owner and team boss');
  for (const { contract, person } of staff) if (contract.role === 'principal' && !crew.has(person.id)) crew.set(person.id, roleNames.principal);
  for (const e of entries) for (const d of e.drivers) if (!crew.has(d.id)) crew.set(d.id, [data.series.find(s => s.id === e.seriesId)?.short, numberOf(page, e)].join(', no. '));
  for (const { contract, person } of staff) if (!crew.has(person.id)) crew.set(person.id, roleNames[contract.role]);
  const deals = Object.values(world.deals).filter(d => d.until >= world.date.year && d.from <= world.date.year
    && (d.holder.kind === 'org' && d.holder.id === org.id || d.holder.kind === 'entry' && entries.some(e => e.id === d.holder.id)));
  const series = [...new Set(entries.map(e => e.seriesId))];
  return {
    title: org.name,
    stage: {
      colours: org.colours, car: seatOf(world, org.id), logo: org.id,
      kicker: html`${crownMark(world, org.id)}${org.kind === 'factory' ? 'Factory team' : 'Independent team'} from ${home ? html`${home} (${regionNames[org.region]})` : regionNames[org.region]}. ${org.folded ? 'Closed in ' + org.folded + '.' : 'Founded in ' + org.founded + '.'} ${link('team', 'All teams')}`,
      body: html`<dl class="facts"><div><dt>Money</dt><dd>${money(org.money)}</dd></div><div><dt>Reputation</dt><dd>${Math.round(org.reputation)} of 100</dd></div>
        <div><dt>Cars</dt><dd>${entries.length}</dd></div><div><dt>Series</dt><dd>${series.length}</dd></div></dl>`,
    },
    body: html`${own && !inside ? html`<p><a class="go" href="#mine/${org.id}">Run this team</a></p>` : none}
      ${boss || rivals.length ? html`<p class="lead">${boss ? html`Owner and team boss: ${personLink(world, boss.id)}${rivals.length ? '. ' : ''}` : none}${rivals.length ? html`${rivals.length > 1 ? 'Rivals' : 'Rival'}: ${rivals.map((r, i) => html`${i ? ', ' : ''}${teamLink(world, r.org.id)}${r.where ? ' ' + r.where : ''}`)}` : none}</p>` : none}
      ${crew.size ? html`<section><h2>The people</h2><ul class="crew">${[...crew].map(([id, job]) => html`<li><a href="#person/${id}" tabindex="-1" aria-hidden="true">${faceOf(world, id, org.id)}</a>${personLink(world, id)}<small>${job}</small></li>`)}</ul></section>` : none}
      ${series.map(id => {
        const v = views.find(x => x.def.id === id)!;
        const cars = entries.filter(e => e.seriesId === id);
        const { place } = placeOf(standingsOf(world, id, cars[0].classId)?.teams, org.id);
        return html`<section><h2>${link('standings/' + id + '/' + cars[0].classId, v.def.name)}${place ? html` <small>${ordinal(place)} in the team standings</small>` : none}</h2><table><thead><tr><th class="num">No.</th><th>Drivers</th><th>Car</th><th>Class</th><th>Status</th><th>Under contract until</th><th></th></tr></thead>
          <tbody>${cars.map(e => html`<tr><td class="pos">${numberOf(page, e)}</td><td>${e.drivers.length ? e.drivers.map((d, i) => html`${i ? ', ' : ''}${personLink(world, d.id)}${d.injury ? html` <span class="tag warn">Injured</span>` : none}`) : html`<span class="tag warn">No driver</span>`}</td>
          <td>${data.models.find(m => m.id === e.modelId)?.name ?? data.makes.find(m => m.id === e.makeId)?.name}${e.engineMakeId && e.engineMakeId !== e.makeId ? ', ' + data.makes.find(m => m.id === e.engineMakeId)?.name + ' engine' : ''}</td>
          <td>${data.classes.find(c => c.id === e.classId)?.name}</td><td>${e.status === 'factory' ? 'Factory' : supportNames[e.support] ?? 'Independent'}</td>
          <td>${Object.values(world.contracts).filter(c => c.entryId === e.id && !c.ended && c.kind === 'driver').map(c => c.until).join(', ')}</td><td class="ride">${carPicture(world, e, 'side')}</td></tr>`)}</tbody></table></section>`;
      })}
      ${entries.length ? none : html`<p class="empty">Not racing this season.</p>`}
      <div class="halves"><section><h2>Key staff</h2>${staff.length ? html`<table><thead><tr><th>Name</th><th>Role</th><th class="num">Skill</th><th class="num">Salary</th><th class="num">Until</th></tr></thead><tbody>${staff.map(({ contract, person }) => html`<tr><td>${personLink(world, person.id)}</td><td>${roleNames[contract.role]}</td><td class="num">${person.skill === undefined ? '' : Math.round(person.skill)}</td><td class="num">${money(contract.salary)}</td><td class="num">${contract.until}</td></tr>`)}</tbody></table>` : html`<p class="empty">No key staff.</p>`}</section>
      <section><h2>Partners</h2>${deals.length ? html`<table><thead><tr><th>Partner</th><th>Deal</th><th class="num">A season</th><th class="num">Until</th></tr></thead><tbody>${deals.map(d => html`<tr><td>${world.partners[d.partnerId]?.name}</td><td>${{ factory: 'Factory', support: 'Support', supply: 'Supplier', title: 'Title sponsor', sponsor: 'Sponsor', spec: 'Series supplier' }[d.role]}</td><td class="num">${money(d.pay)}</td><td class="num">${d.until}</td></tr>`)}</tbody></table>` : html`<p class="empty">No partners.</p>`}</section></div>
      ${seasons.length ? html`<section><h2>Past seasons</h2><table><thead><tr><th>Season</th><th>Series</th><th>Class</th><th class="num">Position</th><th class="num">Points</th><th class="num">Wins</th></tr></thead><tbody>${[...seasons].reverse().map(s => { const { place, row } = placeOf(s.teams, org.id); return html`<tr><td>${s.year}</td><td>${data.series.find(x => x.id === s.seriesId)?.name}</td><td>${data.classes.find(x => x.id === s.classId)?.name}</td><td class="num">${place ?? ''}</td><td class="num">${row?.points ?? 0}</td><td class="num">${row?.wins ?? 0}</td></tr>`; })}</tbody></table></section>` : none}`,
  };
}
export const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');

function list(page: Page): PageView {
  const { world, data, ui } = page;
  const views = seriesViews(world, data).filter(v => v.open);
  const cars = new Map<Id, Set<string>>();
  const count = new Map<Id, number>();
  for (const v of views) for (const e of v.entries) {
    (cars.get(e.orgId) ?? cars.set(e.orgId, new Set()).get(e.orgId)!).add(v.def.short);
    count.set(e.orgId, (count.get(e.orgId) ?? 0) + 1);
  }
  const inSeries = views.find(v => v.def.id === ui.series);
  const rows = Object.values(world.orgs).filter(o => !o.folded && (!inSeries || inSeries.entries.some(e => e.orgId === o.id)))
    .sort((a, b) => Number(b.owner === 'player') - Number(a.owner === 'player') || b.reputation - a.reputation);
  return {
    title: 'Teams',
    body: html`${teamsOfPlayer(world).length ? none : html`<p class="lead">You don’t own a team. You can look into any of them.</p>`}
      <p class="tools">${page.select('series', [['', 'Every series'], ...views.map(v => [v.def.id, v.def.name] as const)], 'Racing in')} <span class="quiet">${plural(rows.length, 'team')}</span></p>
      <div class="wall">${rows.slice(0, 8).map(o => poster(world, { href: 'team/' + o.id, title: o.name, kicker: [...cars.get(o.id) ?? []].join(', '), colours: o.colours, car: seatOf(world, o.id, inSeries?.def.id) }))}</div><br>
      <table><thead><tr><th></th><th>Team</th><th>Home</th><th>Races in</th><th class="num">Cars</th><th class="num">Money</th><th class="num">Reputation</th></tr></thead><tbody>${rows.map(o => html`<tr class="${o.owner === 'player' ? 'mine' : ''}"><td class="ride">${carPicture(world, seatOf(world, o.id, inSeries?.def.id), 'side')}</td><td>${teamLink(world, o.id)}</td><td>${regionNames[o.region]}</td><td>${[...cars.get(o.id) ?? []].join(', ')}</td><td class="num">${count.get(o.id) ?? 0}</td><td class="num">${money(o.money)}</td><td class="num">${Math.round(o.reputation)}</td></tr>`)}</tbody></table>`,
  };
}
