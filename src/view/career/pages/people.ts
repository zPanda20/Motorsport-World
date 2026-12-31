// Drivers and staff: the list, and one person's page.
import { countryName, ownsTeam, personView } from '../../../universe/api.ts';
import type { Contract, Id, Person, StaffRole } from '../../../universe/types.ts';
import { crownMark, dateText, link, money, numberOf, personLink, plural, roleNames, teamLink } from '../format.ts';
import { html, none } from '../html.ts';
import { carPicture } from '../art.ts';
import { faceOf, figure } from '../portraits/faces.ts';
import { seatOf } from '../stage.ts';
import type { Page, PageView } from '../page.ts';

const ratingNames = { pace: 'Pace', starts: 'Starts', racecraft: 'Racecraft', consistency: 'Consistency', aggression: 'Aggression' };
const meter = (value: number) => html`<span class="meter"><i style="width:${Math.max(0, Math.min(100, value))}%"></i></span>`;
const current = (c: Contract, year: number) => !c.ended && c.from <= year && c.until >= year;

export function people(page: Page): PageView {
  const { world, ui } = page;
  const role = (ui.role || 'driver') as StaffRole;
  const find = (ui.find ?? '').trim().toLowerCase();
  const jobs = new Map<Id, Contract[]>();
  for (const c of Object.values(world.contracts)) if (current(c, world.date.year) && !c.guest) jobs.set(c.personId, [...jobs.get(c.personId) ?? [], c]);
  const score = (p: Person) => role === 'driver' ? p.ratings.pace : p.skill ?? 0;
  const all = Object.values(world.people).filter(p => p.roles.includes(role) && !p.retired && (!find || p.name.toLowerCase().includes(find)) && (!ui.free || !jobs.has(p.id)))
    .sort(ui.sort === 'age' ? (a, b) => b.born - a.born : ui.sort === 'name' ? (a, b) => a.name.localeCompare(b.name) : (a, b) => score(b) - score(a));
  const shown = all.slice(0, 150);
  return {
    title: 'People',
    body: html`<p class="tools">${page.select('role', Object.entries(roleNames).map(([id, name]) => [id, name] as const), 'Show')}
        ${page.select('sort', [['skill', 'Best first'], ['age', 'Youngest first'], ['name', 'By name']], 'Order')}
        <label class="pick"><span>Find</span><input type="search" data-ui="find" value="${ui.find ?? ''}"></label>
        <label class="tick"><input type="checkbox" data-ui="free"${ui.free ? html` checked` : none}> Without a team</label>
        <span class="quiet">${all.length > shown.length ? 'First 150 of ' + all.length : plural(all.length, 'person', 'people')}</span></p>
      <table><thead><tr><th></th><th>Name</th><th>Country</th><th class="num">Age</th>${role === 'driver' ? Object.values(ratingNames).map(n => html`<th class="num">${n}</th>`) : html`<th class="num">Skill</th>`}<th>Team</th><th class="num">Contract until</th></tr></thead>
      <tbody>${shown.map(p => { const own = jobs.get(p.id) ?? []; return html`<tr class="${own.some(c => world.player.orgIds.includes(c.orgId)) ? 'mine' : ''}"><td class="who">${faceOf(world, p.id)}</td><td>${personLink(world, p.id)}${p.injury ? html` <span class="tag warn">Injured</span>` : none}</td><td>${p.country}</td><td class="num">${world.date.year - p.born}</td>
        ${role === 'driver' ? Object.keys(ratingNames).map(k => html`<td class="num">${Math.round(p.ratings[k as 'pace'])}</td>`) : html`<td class="num">${Math.round(p.skill ?? 0)}</td>`}
        <td>${own.length ? [...new Set(own.map(c => c.orgId))].map((id, i) => html`${i ? ', ' : ''}${teamLink(world, id)}`) : html`<span class="quiet">Free</span>`}</td><td class="num">${own.length ? Math.max(...own.map(c => c.until)) : ''}</td></tr>`; })}</tbody></table>
      ${shown.length ? none : html`<p class="empty">Nobody fits. Change the filters.</p>`}`,
  };
}

export function person(page: Page): PageView {
  const { world, data } = page;
  if (!world.people[page.args[0]]) return people(page);
  const { person: p, age, contracts, seasons, transfers } = personView(world, page.args[0]);
  const driver = p.roles.includes('driver'), owned = ownsTeam(world, p.id);
  const experience = Object.entries(p.experience).filter(([, v]) => v >= 1).sort((a, b) => b[1] - a[1]);
  const seat = contracts.find(c => current(c, world.date.year) && !c.guest) ?? contracts.find(c => current(c, world.date.year));
  const entry = world.entries[seat?.entryId ?? ''], home = world.orgs[seat?.orgId ?? ''];
  const job = home && { org: home, car: entry && carPicture(world, entry, 'front').text ? entry : undefined, number: entry && numberOf(page, entry) };
  return {
    title: p.name,
    stage: {
      ...job ? { colours: job.org.colours, car: job.car ?? seatOf(world, job.org.id), logo: job.org.id } : { colours: ['#3a434a', '#aab4bb'] },
      person: figure(world, p.id),
      kicker: html`${crownMark(world, p.id)}${owned && !owned.folded ? 'Owner and team principal' : p.roles.map(r => roleNames[r]).join(', ')}, ${age}, ${countryName(p.country) ?? p.country}. ${p.retired ? 'Retired in ' + p.retired + '.' : p.injury ? 'Injured, back around ' + dateText(p.injury.until) + '.' : ''} ${link('people', 'All people')}`,
      body: job ? html`<p>${teamLink(world, job.org.id)}${job.number ? ', no. ' + job.number : ''}</p>` : p.retired ? none : html`<p>Without a team</p>`,
    },
    body: html`<div class="halves">${driver ? html`<section><h2>Ability this season</h2><table class="meters"><tbody>${Object.entries(ratingNames).map(([k, n]) => html`<tr><th scope="row">${n}</th><td>${meter(p.ratings[k as 'pace'])}</td><td class="num">${Math.round(p.ratings[k as 'pace'])}</td></tr>`)}</tbody></table></section>
        <section><h2>Experience</h2>${experience.length ? html`<table class="meters"><tbody>${experience.map(([d, v]) => html`<tr><th scope="row">${data.disciplines.find(x => x.id === d)?.name ?? d}</th><td>${meter(v)}</td><td class="num">${Math.round(v)}</td></tr>`)}</tbody></table>` : html`<p class="empty">A complete beginner.</p>`}</section>`
        : html`<section><h2>Skill</h2><table class="meters"><tbody><tr><th scope="row">Skill</th><td>${meter(p.skill ?? 0)}</td><td class="num">${Math.round(p.skill ?? 0)}</td></tr></tbody></table></section>`}</div>
      <section><h2>Contracts</h2>${contracts.length ? html`<table><thead><tr><th>Team</th><th>Role</th><th>Series</th><th class="num">From</th><th class="num">Until</th><th class="num">Salary</th><th class="num">Buyout</th><th></th></tr></thead><tbody>${[...contracts].sort((a, b) => b.from - a.from).map(c => html`<tr><td>${teamLink(world, c.orgId)}</td><td>${roleNames[c.role]}</td><td>${data.series.find(s => s.id === (c.seriesId ?? world.entries[c.entryId ?? '']?.seriesId))?.name}</td>
        <td class="num">${c.from}</td><td class="num">${c.until}</td><td class="num">${money(c.salary)}</td><td class="num">${money(c.buyout)}</td><td class="quiet">${c.ended ? { expired: 'Ended', 'bought-out': 'Bought out', released: 'Released', retired: 'Retired', folded: 'Team closed' }[c.endedBy ?? 'expired'] : ''}</td></tr>`)}</tbody></table>` : html`<p class="empty">No contract.</p>`}</section>
      ${seasons.length ? html`<section><h2>Seasons</h2><table><thead><tr><th>Season</th><th>Series</th><th>Class</th><th>Team</th><th class="num">Position</th><th class="num">Points</th></tr></thead><tbody>${[...seasons].sort((a, b) => b.record.year - a.record.year).map(s => html`<tr><td>${s.record.year}</td><td>${data.series.find(x => x.id === s.record.seriesId)?.name}</td><td>${data.classes.find(x => x.id === s.record.classId)?.name}</td><td>${teamLink(world, s.orgId)}</td><td class="num">${s.position || ''}</td><td class="num">${s.points}</td></tr>`)}</tbody></table></section>` : none}
      ${transfers.length ? html`<section><h2>Moves</h2><ol class="news">${[...transfers].reverse().map(t => html`<li><time>${dateText(t.date)}</time> ${moveText(page, t)}</li>`)}</ol></section>` : none}`,
  };
}
export function moveText({ world }: Page, t: { kind: string; fromOrgId?: Id; toOrgId?: Id; fee?: number }) {
  const names: Record<string, string> = { signed: 'Signed for', renewed: 'Renewed with', released: 'Released by', 'bought-out': 'Bought out by', retired: 'Retired from', debut: 'First drive for', guest: 'Guest drive for' };
  const id = t.toOrgId ?? t.fromOrgId;
  return html`${names[t.kind] ?? t.kind} ${id ? teamLink(world, id) : none}${t.fromOrgId && t.toOrgId && t.fromOrgId !== t.toOrgId ? html`, from ${teamLink(world, t.fromOrgId)}` : none}${t.fee ? ', ' + money(t.fee) : ''}`;
}
