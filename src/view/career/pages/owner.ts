// The owner's decisions: contracts, hiring, sponsors, the budget, series and cars, and more teams.
// Every price and every yes or no comes from the world's own check.
import { faceOf } from '../portraits/faces.ts';
import { teamView } from '../../../universe/api.ts';
import { cars as carViews, market as marketRows, marketRow, money as moneyView, seriesOptions, sponsors as sponsorsView, teamsForSale } from '../../../universe/owner/views.ts';
import type { Heading, MoneyLine, SponsorGoal, UpgradeRun, Willingness } from '../../../universe/owner/types.ts';
import type { Id, StaffRole } from '../../../universe/types.ts';
import { numberOf, chip, dateText, link, money, personLink, plural, regionNames, roleNames, teamLink } from '../format.ts';
import { html, none } from '../html.ts';
import { lastAnswers, noTeam, orgOf, ownerNav, stepper } from '../owner.ts';
import type { Page, PageView } from '../page.ts';
import { ordinal, team } from './team.ts';

const staffRoles = ['principal', 'technical', 'scout'] as const;
const years = (n: number) => plural(n, 'year');
const share = (n: number) => (n * 100).toFixed(1) + '%';
const salaryStep = (n: number) => n >= 5000 ? 250 : n >= 1000 ? 50 : n >= 200 ? 10 : 5;

export function mine(page: Page): PageView {
  const org = orgOf(page);
  if (!org) return noTeam;
  const view = team({ ...page, args: [org.id] }, true);
  return { ...view, body: html`${ownerNav(page, org, 'mine')}${view.body}` };
}

// ───────────────────────── contracts ─────────────────────────
export function contracts(page: Page): PageView {
  const { world, data, ui } = page;
  const org = orgOf(page);
  if (!org) return noTeam;
  const { entries } = teamView(world, org.id);
  const list = Object.values(world.contracts).filter(c => c.orgId === org.id && !c.ended)
    .sort((a, b) => Number(b.kind === 'driver') - Number(a.kind === 'driver') || (a.entryId ?? '').localeCompare(b.entryId ?? '') || a.until - b.until);
  const chosen = list.find(c => c.id === (page.args[1] ?? ui.contract)) ?? list.find(c => c.id === ui.contract);
  const job = (entryId?: Id) => { const e = world.entries[entryId ?? '']; return e ? 'No. ' + numberOf(page, e) + ', ' + (data.series.find(s => s.id === e.seriesId)?.short ?? '') : 'Whole team'; };
  const panel = () => {
    if (!chosen) return html`<p class="empty">Pick someone to renew, move or release them.</p>`;
    const person = world.people[chosen.personId];
    const row = marketRow(world, data, org.id, chosen.personId, chosen.role, chosen.entryId);
    const start = row?.asking.salary ?? chosen.salary;
    const salary = stepper(page, 'salary-' + chosen.id, start, salaryStep(start), money, { min: 5 });
    const term = stepper(page, 'years-' + chosen.id, row?.asking.years ?? 1, 1, years, { min: 1, max: 5 });
    const others = entries.filter(e => e.id !== chosen.entryId);
    const target = others.find(e => e.id === ui['move-' + chosen.id]) ?? others[0];
    return html`<div class="asked">${faceOf(world, person.id, org.id)}<h2>${personLink(world, person.id)}</h2></div><p class="quiet">${roleNames[chosen.role]}, ${job(chosen.entryId)}. ${money(chosen.salary)} a season until ${chosen.until}.</p>
      <dl class="form"><dt>New salary</dt><dd>${salary.control}</dd><dt>For</dt><dd>${term.control} more</dd></dl>
      ${row ? html`<p class="quiet">Asks for ${money(row.asking.salary)}. ${row.reasons.join('. ')}</p>` : none}
      <p>${page.decide('Offer the new contract', { type: 'owner/renew', orgId: org.id, contractId: chosen.id, salary: salary.value, years: term.value })}</p>
      ${chosen.kind === 'driver' && target ? html`<h3>Another car</h3><p>${page.select('move-' + chosen.id, others.map(e => [e.id, job(e.id)] as const), 'Move to')} ${page.decide('Move', { type: 'owner/move-driver', orgId: org.id, contractId: chosen.id, entryId: target.id })}</p>` : none}
      <h3>End it early</h3><p>${page.decide('Release', { type: 'owner/release', orgId: org.id, contractId: chosen.id }, { confirm: 'Yes, release and pay off' })}</p>`;
  };
  return {
    title: 'Contracts',
    body: html`${ownerNav(page, org, 'contracts')}<div class="board"><div class="wide">${list.length ? html`<table class="pickable"><thead><tr><th></th><th>Name</th><th>Role</th><th>Works for</th><th class="num">Salary</th><th class="num">Buyout</th><th class="num">Until</th></tr></thead><tbody>${list.map(c => html`<tr data-set="contract=${c.id}" class="${c === chosen ? 'chosen' : ''}"><td class="who">${faceOf(world, c.personId, org.id)}</td><td><button class="link" data-set="contract=${c.id}">${world.people[c.personId]?.name}</button></td><td>${roleNames[c.role]}${c.guest ? ', guest' : ''}</td><td>${job(c.entryId)}</td><td class="num">${money(c.salary)}</td><td class="num">${money(c.buyout)}</td><td class="num">${c.until === world.date.year ? html`<span class="tag warn">${c.until}</span>` : c.until}${c.from > world.date.year ? html` <span class="quiet">from ${c.from}</span>` : none}</td></tr>`)}</tbody></table>` : html`<p class="empty">Nobody is under contract. ${link('market/' + org.id, 'Hire people')}</p>`}
      ${lastAnswers(page, org)}</div><aside class="panel"><section>${panel()}</section></aside></div>`,
  };
}

// ───────────────────────── market ─────────────────────────
const willing: Record<Willingness, string> = { keen: 'Keen', open: 'Open to it', reluctant: 'Not sure', no: 'Says no' };
export function market(page: Page): PageView {
  const { world, data, ui, args } = page;
  const org = orgOf(page);
  if (!org) return noTeam;
  const { entries, staff } = teamView(world, org.id);
  const seats = (classId: Id) => data.classes.find(c => c.id === classId)?.driversPerCar ?? 1;
  const holder = (role: StaffRole) => staff.find(s => s.contract.role === role)?.person.name ?? 'nobody';
  const engineer = (entryId: Id) => staff.find(s => s.contract.role === 'engineer' && s.contract.entryId === entryId)?.person.name ?? 'nobody';
  const jobs: { id: string; name: string; role: StaffRole; entryId?: Id; seat?: number }[] = [
    ...entries.flatMap(e => Array.from({ length: seats(e.classId) }, (_, i) => ({ id: ['driver', e.id, i + 1].join('|'), role: 'driver' as const, entryId: e.id, seat: i + 1,
      name: 'Driver, no. ' + numberOf(page, e) + ' in ' + data.series.find(s => s.id === e.seriesId)?.short + (seats(e.classId) > 1 ? ', seat ' + (i + 1) : '') + ' (now ' + (e.drivers[i]?.name ?? 'nobody') + ')' }))),
    ...entries.map(e => ({ id: 'engineer|' + e.id, role: 'engineer' as const, entryId: e.id, name: 'Race engineer, no. ' + numberOf(page, e) + ' in ' + data.series.find(s => s.id === e.seriesId)?.short + ' (now ' + engineer(e.id) + ')' })),
    ...staffRoles.map(r => ({ id: r, role: r, name: roleNames[r] + ' (now ' + holder(r) + ')' })),
  ];
  const asked = args[1] ? jobs.find(j => j.role === args[1] && (!args[2] || j.entryId === args[2]) && (!args[3] || j.seat === Number(args[3]))) : undefined;
  if (asked && ui.asked !== args.join('/')) { ui.asked = args.join('/'); ui.job = asked.id; }
  const job = jobs.find(j => j.id === ui.job) ?? jobs[0];
  if (!job) return { title: 'Hire', body: html`${ownerNav(page, org, 'market')}<p class="empty">Enter a series first, then you can hire drivers.</p>` };
  const find = (ui.find ?? '').trim().toLowerCase();
  const all = marketRows(world, data, org.id, job.role, job.entryId).filter(r => r.status !== 'yours' && (!find || world.people[r.personId]?.name.toLowerCase().includes(find))
    && (!ui.status || (ui.status === 'free' ? r.status === 'free' : r.status !== 'contracted')) && (ui.unwilling || r.willing !== 'no'));
  const middle = (r: typeof all[number]) => r.rating.low + r.rating.high;
  const rows = all.sort(ui.order === 'salary' ? (a, b) => a.asking.salary - b.asking.salary : ui.order === 'age' ? (a, b) => a.age - b.age : ui.order === 'willing' ? (a, b) => b.score - a.score : (a, b) => middle(b) - middle(a)).slice(0, 100);
  const chosen = rows.find(r => r.personId === ui.person);
  const panel = () => {
    if (!chosen) return html`<p class="empty">Pick someone to make an offer.</p>`;
    const p = world.people[chosen.personId], key = '-' + p.id + '-' + job.id;
    const salary = stepper(page, 'salary' + key, chosen.asking.salary, salaryStep(chosen.asking.salary), money, { min: 5 });
    const term = stepper(page, 'years' + key, chosen.asking.years, 1, years, { min: 1, max: 5 });
    const buyout = stepper(page, 'buyout' + key, chosen.asking.buyout, salaryStep(chosen.asking.buyout), money);
    const offer = { orgId: org.id, personId: p.id, salary: salary.value, years: term.value };
    return html`<div class="asked">${faceOf(world, p.id)}<h2>${personLink(world, p.id)}</h2></div><p class="quiet">${chosen.age}, ${p.country}. ${chosen.orgId ? html`With ${teamLink(world, chosen.orgId)} until ${chosen.until}.` : 'Free now.'} ${chosen.startsNextSeason ? 'Would start next season.' : ''}</p>
      <p><strong>${willing[chosen.willing]}</strong>${chosen.reasons.length ? html`</p><ul class="reasons">${chosen.reasons.map(r => html`<li>${r}</li>`)}</ul><p>` : none}</p>
      <dl class="form"><dt>Salary</dt><dd>${salary.control}</dd><dt>For</dt><dd>${term.control}</dd>${job.role === 'driver' ? html`<dt>Buyout clause</dt><dd>${buyout.control}</dd>` : none}</dl>
      <p class="quiet">Asks for ${money(chosen.asking.salary)} a season for ${years(chosen.asking.years)}.${chosen.fee ? ' Their team wants ' + money(chosen.fee) + ' to let them go.' : ''}</p>
      <p>${page.decide('Make the offer', job.role === 'driver' ? { type: 'owner/offer-driver', ...offer, entryId: job.entryId!, seat: job.seat, buyout: buyout.value }
        : { type: 'owner/offer-staff', ...offer, role: job.role, entryId: job.entryId })}</p>`;
  };
  return {
    title: 'Hire',
    body: html`${ownerNav(page, org, 'market')}<p class="tools">${page.select('job', jobs.map(j => [j.id, j.name] as const), 'Job')}
      ${page.select('order', [['rating', 'Best first'], ['willing', 'Most willing first'], ['salary', 'Cheapest first'], ['age', 'Youngest first']], 'Order')}
      ${page.select('status', [['', 'Everyone'], ['free', 'Free now'], ['soon', 'Free now or after this season']], 'Show')}
      <label class="tick"><input type="checkbox" data-ui="unwilling"${ui.unwilling ? html` checked` : none}> Also who says no</label>
      <label class="pick"><span>Find</span><input type="search" data-ui="find" value="${ui.find ?? ''}"></label></p>
      <div class="board"><div class="wide">${rows.length ? html`<table class="pickable"><thead><tr><th></th><th>Name</th><th class="num">Age</th><th class="num">${job.role === 'driver' ? 'Ability' : 'Skill'}</th><th>Team</th><th class="num">Until</th><th class="num">Asks for</th><th class="num">Buyout</th><th>Interest</th></tr></thead><tbody>${rows.map(r => html`<tr data-set="person=${r.personId}" class="${r === chosen ? 'chosen' : ''}"><td class="who">${faceOf(world, r.personId)}</td><td><button class="link" data-set="person=${r.personId}">${world.people[r.personId]?.name}</button></td><td class="num">${r.age}</td><td class="num">${Math.round(r.rating.low)} to ${Math.round(r.rating.high)}</td>
        <td>${r.orgId ? teamLink(world, r.orgId) : html`<span class="quiet">Free</span>`}</td><td class="num">${r.until ?? ''}</td><td class="num">${money(r.asking.salary)}</td><td class="num">${r.fee ? money(r.fee) : ''}</td><td class="w-${r.willing}">${willing[r.willing]}</td></tr>`)}</tbody></table>
        ${all.length > rows.length ? html`<p class="quiet">The first ${rows.length} of ${all.length}.</p>` : none}` : html`<p class="empty">Nobody fits. Change the filters.</p>`}</div>
      <aside class="panel"><section>${panel()}</section>${lastAnswers(page, org)}<p class="quiet">Ability is your scout’s guess. A better scout guesses closer.</p></aside></div>`,
  };
}

// ───────────────────────── sponsors ─────────────────────────
export function sponsors(page: Page): PageView {
  const { world, data } = page;
  const org = orgOf(page);
  if (!org) return noTeam;
  const { slots, signed, offers } = sponsorsView(world, data, org.id);
  const taken = (role: 'title' | 'sponsor') => signed.filter(s => s.role === role).length;
  const role = { title: 'Title sponsor', sponsor: 'Sponsor' } as Record<string, string>;
  const goalText = (g: SponsorGoal & { text?: string }) => {
    if (g.text) return g.text;
    const where = data.series.find(x => x.id === g.seriesId)?.name ?? '';
    return g.kind === 'title' ? 'Win the ' + where + ' title' : g.kind === 'wins' ? 'Win ' + plural(g.value, 'race') + ' in ' + where : 'Finish ' + ordinal(g.value) + ' or better in ' + where;
  };
  return {
    title: 'Sponsors',
    body: html`${ownerNav(page, org, 'sponsors')}<p class="lead">${taken('title')} of ${plural(taken('title') + slots.title, 'title sponsor')}, ${taken('sponsor')} of ${plural(taken('sponsor') + slots.sponsor, 'smaller sponsor')}.</p>
      <section><h2>Signed</h2>${signed.length ? html`<div class="cards">${signed.map(s => html`<article><h3>${world.partners[s.partnerId]?.name}</h3><p>${role[s.role] ?? 'Partner'}, ${money(s.pay)} a season until ${s.until}</p>
        ${s.goals.length ? html`<ul class="goals">${s.goals.map(g => html`<li class="${g.onTrack ? 'yes' : 'no'}"><span>${goalText(g)}</span><small>${g.now === null ? 'Not started' : 'Now ' + g.now}. ${g.onTrack ? 'On track' : 'Behind'}${g.bonus ? '. Bonus ' + money(g.bonus) : ''}</small></li>`)}</ul>` : html`<p class="quiet">No goals.</p>`}
        <p class="mood"><span>Mood</span><span class="meter"><i style="width:${Math.max(0, Math.min(100, s.mood))}%"></i></span></p></article>`)}</div>` : html`<p class="empty">No sponsors yet.</p>`}</section>
      <section><h2>Offers</h2>${offers.length ? html`<div class="cards">${offers.map(o => html`<article><h3>${world.partners[o.partnerId]?.name}</h3><p>${role[o.role]}, ${money(o.pay)} a season for ${years(o.years)}</p>
        <p class="quiet">${o.style === 'steady' ? 'Pays more up front.' : 'Pays for results.'} Open until ${dateText(o.expires)}.</p>
        ${o.goals.length ? html`<ul class="goals">${o.goals.map(g => html`<li><span>${goalText(g)}</span><small>${g.bonus ? 'Bonus ' + money(g.bonus) : ''}</small></li>`)}</ul>` : none}
        <p>${page.decide('Sign', { type: 'owner/sign-sponsor', orgId: org.id, offerId: o.id })}</p></article>`)}</div>` : html`<p class="empty">No offers on the table. New ones come during the season and in the winter.</p>`}</section>`,
  };
}

// ───────────────────────── money ─────────────────────────
const lineNames: Record<MoneyLine['key'], string> = {
  prize: 'Prize money', sponsors: 'Sponsors', support: 'Support from makers', 'driver-pay': 'Drivers’ salaries', 'staff-pay': 'Staff salaries', cars: 'Running the cars',
  upgrades: 'Upgrades', fees: 'Entry fees', buyouts: 'Buyouts', payoffs: 'Ending contracts early', teams: 'Buying and selling teams', other: 'Other',
};
const headings: Record<Heading, [string, string]> = {
  drivers: ['Drivers', 'Salaries and buyouts of drivers'], car: ['Cars', 'Buying, running and improving the cars'], staff: ['Staff', 'Key people and their salaries'],
};
export function budget(page: Page): PageView {
  const { world, data } = page;
  const org = orgOf(page);
  if (!org) return noTeam;
  const v = moneyView(world, data, org.id);
  const keys = Object.keys(headings) as Heading[];
  const step = Math.max(10, 10 ** Math.floor(Math.log10(Math.max(100, ...keys.map(k => Math.max(v.budget[k].set, v.budget[k].committed))))) / 10);
  const set = Object.fromEntries(keys.map(k => [k, stepper(page, ['b', org.id, v.year, k].join('-'), v.budgetSet ? v.budget[k].set : Math.ceil(v.budget[k].committed / step) * step, step, money)])) as Record<Heading, ReturnType<typeof stepper>>;
  const total = keys.reduce((n, k) => n + set[k].value, 0);
  const changed = !v.budgetSet || keys.some(k => set[k].value !== v.budget[k].set);
  const income = v.lines.filter(l => l.forecast > 0 || l.soFar > 0), costs = v.lines.filter(l => !income.includes(l) && (l.forecast || l.soFar));
  const sum = (list: MoneyLine[], key: 'soFar' | 'forecast') => list.reduce((n, l) => n + l[key], 0);
  const lines = (name: string, list: MoneyLine[]) => html`<tbody><tr class="sub"><th scope="rowgroup">${name}</th><td class="num">${money(sum(list, 'soFar'))}</td><td class="num">${money(sum(list, 'forecast'))}</td></tr>${list.map(l => html`<tr><td>${lineNames[l.key]}</td><td class="num">${money(l.soFar)}</td><td class="num">${money(l.forecast)}</td></tr>`)}</tbody>`;
  const debtText = () => {
    const { limit, past, lastChance } = v.debt;
    if (!past && lastChance === undefined && v.endOfSeason >= -limit) return none;
    return html`<p class="lead bad">${lastChance !== undefined ? 'The last season ended with too much debt. If ' + org.name + ' still owes more than ' + money(limit) + ' when the ' + lastChance + ' season ends, a backer takes the team over.'
      : past ? org.name + ' owes too much to hire or buy. If two seasons in a row end like this, a backer takes the team over.'
      : 'At this rate the season ends with more debt than the team may have. If that happens two seasons in a row, a backer takes the team over.'}${past || lastChance !== undefined ? ' You can still sign sponsors, hand cars back, release people and leave a series.' : ''}</p>`;
  };
  return {
    title: 'Budget',
    body: html`${ownerNav(page, org, 'money')}<dl class="facts"><div><dt>In the bank</dt><dd class="${v.money < 0 ? 'bad' : ''}">${money(v.money)}</dd></div><div><dt>Expected at the end of ${v.year}</dt><dd class="${v.endOfSeason < 0 ? 'bad' : ''}">${money(v.endOfSeason)}</dd></div><div><dt>Most it may owe</dt><dd>${money(v.debt.limit)}</dd></div></dl>
      ${debtText()}
      <section><h2>How you split the money</h2><p class="quiet">${v.budgetSet ? 'Offers and upgrades are refused when their part is spent.' : 'You haven’t set a budget for ' + v.year + ', so nothing is held back yet.'}</p>
        <table class="budget"><thead><tr><th>For</th><th></th><th class="num">Your limit</th><th class="num">Promised already</th><th class="num">Left</th></tr></thead><tbody>${keys.map(k => { const b = v.budget[k], left = set[k].value - b.committed; return html`<tr><td><strong>${headings[k][0]}</strong><br><small>${headings[k][1]}</small></td><td><span class="meter${left < 0 ? ' over' : ''}"><i style="width:${set[k].value ? Math.min(100, b.committed / set[k].value * 100) : b.committed ? 100 : 0}%"></i></span></td><td class="num">${set[k].control}</td><td class="num">${money(b.committed)}</td><td class="num${left < 0 ? ' bad' : ''}">${money(left)}</td></tr>`; })}
        <tr class="sub"><td>Together</td><td></td><td class="num">${money(total)}</td><td class="num">${money(keys.reduce((n, k) => n + v.budget[k].committed, 0))}</td><td></td></tr></tbody></table>
        <p>${changed ? page.decide(v.budgetSet ? 'Change the budget' : 'Set this budget', { type: 'owner/set-budget', orgId: org.id, drivers: set.drivers.value, car: set.car.value, staff: set.staff.value }) : html`<span class="quiet">This is your budget for ${v.year}.</span>`}</p></section>
      <section><h2>The season so far</h2>${v.lines.length ? html`<table class="sheet"><thead><tr><th></th><th class="num">So far</th><th class="num">Whole season</th></tr></thead>${lines('Income', income)}${lines('Costs', costs)}<tfoot><tr><th scope="row">Together</th><td class="num">${money(sum(v.lines, 'soFar'))}</td><td class="num">${money(sum(v.lines, 'forecast'))}</td></tr></tfoot></table>` : html`<p class="empty">Nothing in or out yet this season.</p>`}</section>`,
  };
}

// ───────────────────────── series and cars ─────────────────────────
const areas = { engine: 'Engine', aero: 'Aero', chassis: 'Chassis', reliability: 'Reliability', preparation: 'Preparation' };
export function cars(page: Page): PageView {
  const { world, data, ui } = page;
  const org = orgOf(page);
  if (!org) return noTeam;
  const { entries } = teamView(world, org.id);
  const views = carViews(world, data, org.id);
  const options = seriesOptions(world, data, org.id);
  const name = (seriesId: Id, classId: Id) => { const def = data.series.find(s => s.id === seriesId); return (def?.name ?? seriesId) + (options.filter(o => o.seriesId === seriesId).length > 1 || entries.some(e => e.seriesId === seriesId && e.classId !== classId) ? ', ' + data.classes.find(c => c.id === classId)?.name : ''); };
  const stat = (s: 'pace' | 'reliability') => s === 'pace' ? 'faster' : 'more reliable';
  const run = (r: UpgradeRun) => html`<li>${r.name}: ${r.done ? (r.done.gain > 0 ? share(r.done.gain) + ' ' + stat(r.done.stat) : 'brought nothing') : r.arrives === 'next-season' ? 'ready for next season' : 'ready around ' + dateText(r.arrives)}</li>`;
  const chosen = options.find(o => o.seriesId + '|' + o.classId === ui.enter);
  const model = chosen?.models.find(m => m.modelId === ui.model) ?? chosen?.models[0];
  const count = chosen ? stepper(page, 'cars-' + ui.enter, Math.min(2, chosen.maxCars, Math.max(1, chosen.free)), 1, n => plural(n, 'car'), { min: 1, max: Math.max(1, chosen.maxCars) }) : undefined;
  const racing = [...new Set(entries.map(e => e.seriesId + '|' + e.classId))].map(k => k.split('|'));
  return {
    title: 'Series and cars',
    body: html`${ownerNav(page, org, 'cars')}
      ${racing.map(([seriesId, classId]) => {
        const own = entries.filter(e => e.seriesId === seriesId && e.classId === classId), v = views.find(x => x.seriesId === seriesId && x.classId === classId);
        const total = stepper(page, 'total-' + seriesId + classId, own.length, 1, n => plural(n, 'car'), { min: 1, max: 6 });
        return html`<section class="ruled"><h2>${link('standings/' + seriesId + '/' + classId, name(seriesId, classId))}</h2><p>${plural(own.length, 'car')}: ${own.map((e, i) => html`${i ? ', ' : ''}no. ${numberOf(page, e)}, ${data.models.find(m => m.id === e.modelId)?.name ?? data.makes.find(m => m.id === e.makeId)?.name}`)}.${v?.rank ? ' Your car is ranked ' + v.rank.position + ' of ' + v.rank.of + ' for pace.' : ''}</p>
          ${v ? html`<p class="quiet">${v.modeText}</p>${v.offers.length ? html`<table><thead><tr><th>Upgrade</th><th>Part</th><th>Could bring</th><th class="num">Risk</th><th>Ready</th><th class="num">Cost</th><th></th></tr></thead><tbody>${v.offers.map(o => html`<tr><td>${o.name}</td><td>${areas[o.area]}</td><td>${share(o.gain.low)} to ${share(o.gain.high)} ${stat(o.gain.stat)}</td><td class="num">${Math.round(o.risk * 100)}%</td><td>${o.arrives === 'next-season' ? 'Next season' : dateText(o.arrives)}</td><td class="num">${money(o.cost)}</td><td class="end">${o.blocked ? html`<span class="quiet">${o.blocked}</span>` : page.decide('Start', { type: 'owner/develop', orgId: org.id, seriesId, classId, upgradeId: o.id }, { quiet: true })}</td></tr>`)}</tbody></table>` : none}
          ${v.running.length || v.done.length ? html`<ul class="reasons">${v.running.map(run)}${v.done.slice(-5).map(run)}</ul>` : none}` : none}
          <p class="tools">${total.control}${total.value !== own.length ? page.decide(total.value > own.length ? 'Add cars' : 'Hand cars back', { type: 'owner/set-cars', orgId: org.id, seriesId, classId, cars: total.value }) : none}
            ${page.decide('Leave after this season', { type: 'owner/leave-series', orgId: org.id, seriesId }, { confirm: 'Yes, leave ' + name(seriesId, classId) })}</p></section>`;
      })}
      <section><h2>${racing.length ? 'Race somewhere else too' : 'Pick a series'}</h2><div class="board"><div class="wide"><table class="pickable"><thead><tr><th>Series</th><th class="num">Free places</th><th class="num">Entry a car</th><th class="num">Running a car</th><th class="num">Cars from</th><th></th></tr></thead><tbody>${options.filter(o => !racing.some(([s, c]) => s === o.seriesId && c === o.classId)).map(o => { const key = o.seriesId + '|' + o.classId; return html`<tr data-set="enter=${key}" class="${o === chosen ? 'chosen' : ''}"><td><button class="link" data-set="enter=${key}">${name(o.seriesId, o.classId)}</button>${o.opensIn ? html` <span class="tag">Opens ${o.opensIn}</span>` : none}</td><td class="num">${o.free}</td><td class="num">${money(o.entryFee)}</td><td class="num">${money(o.seasonCost)}</td><td class="num">${o.models.length ? money(Math.min(...o.models.map(m => m.price))) : ''}</td><td class="quiet">${o.blocked ?? ''}</td></tr>`; })}</tbody></table>${options.length ? none : html`<p class="empty">No series is open to you right now.</p>`}</div>
        <aside class="panel"><section>${chosen && count ? html`<h2>${name(chosen.seriesId, chosen.classId)}</h2>${chosen.blocked ? html`<p>${chosen.blocked}</p>` : none}
          <p>${page.select('model', chosen.models.map(m => [m.modelId, (data.models.find(x => x.id === m.modelId)?.name ?? m.modelId) + ', ' + money(m.price) + (m.support ? ', with support' : '')] as const), 'Car')}</p>
          <dl class="form"><dt>How many</dt><dd>${count.control}</dd></dl><p class="quiet">About ${money(count.value * (chosen.entryFee + chosen.seasonCost + (model?.price ?? 0)))} for the first season, before drivers.</p>
          <p>${page.decide('Enter the series', { type: 'owner/enter-series', orgId: org.id, seriesId: chosen.seriesId, classId: chosen.classId, cars: count.value, modelId: model?.modelId })}</p>` : html`<p class="empty">Pick a series to see its cars and costs.</p>`}</section></aside></div></section>`,
  };
}

// ───────────────────────── more teams ─────────────────────────
export function buy(page: Page): PageView {
  const { world, data, ui } = page;
  const org = orgOf(page);
  if (world.player.mode !== 'owner') return noTeam;
  const sale = teamsForSale(world, data, org?.id).filter(t => t.series.some(s => data.series.find(x => x.id === s.seriesId)?.ownable));
  const shown = sale.filter(t => (!ui.series || t.series.some(s => s.seriesId === ui.series)) && (org && !ui.can || !t.blocked)).slice(0, 80);
  const chosen = shown.find(t => t.orgId === ui.team);
  const inSale = data.series.filter(s => sale.some(t => t.series.some(x => x.seriesId === s.id)));
  const colours = [ui.c1 ?? '#1d4f91', ui.c2 ?? '#f2c230'] as [string, string];
  return {
    title: org ? 'More teams' : 'Pick a team',
    body: html`${org ? ownerNav(page, org, 'buy') : none}<p class="lead">${org ? 'You can own one team in each series. ' + org.name + ' pays.' : 'You have no team now. These smaller teams would have you, and the first one costs nothing. You can also found your own.'}</p>
      <section><h2>For sale</h2><p class="tools">${page.select('series', [['', 'Every series'], ...inSale.map(s => [s.id, s.name] as const)], 'Racing in')}${org ? html`<label class="tick"><input type="checkbox" data-ui="can"${ui.can ? html` checked` : none}> Only what I can buy</label>` : none}</p>
      <div class="board"><div class="wide"><table class="pickable"><thead><tr><th>Team</th><th>Races in</th><th class="num">Money</th><th class="num">Reputation</th><th>Difficulty</th><th class="num">Price</th></tr></thead><tbody>${shown.map(t => html`<tr data-set="team=${t.orgId}" class="${t === chosen ? 'chosen' : ''}"><td><button class="link" data-set="team=${t.orgId}">${t.name}</button></td><td>${t.series.map(s => data.series.find(x => x.id === s.seriesId)?.short).join(', ')}</td><td class="num">${money(t.money)}</td><td class="num">${Math.round(t.reputation)}</td><td>${{ easy: 'Easy', medium: 'Medium', hard: 'Hard' }[t.difficulty]}</td><td class="num">${t.free ? 'Free' : money(t.price)}</td></tr>`)}</tbody></table>${shown.length ? none : html`<p class="empty">No team fits.</p>`}</div>
        <aside class="panel"><section>${chosen ? html`<h2>${teamLink(world, chosen.orgId)}</h2><p>${chosen.why}</p><ul class="reasons">${chosen.series.map(s => html`<li>${data.series.find(x => x.id === s.seriesId)?.name}: ${plural(s.cars, 'car')}${s.lastPosition ? ', last season ' + s.lastPosition + ' of ' + s.teams : ''}</li>`)}</ul>
          <p>${page.decide('Buy the team', { type: 'owner/buy-team', orgId: chosen.orgId, payerId: org?.id }, { confirm: 'Yes, buy ' + chosen.name, then: 'mine/' + chosen.orgId })}</p>` : html`<p class="empty">Pick a team to see more.</p>`}</section></aside></div></section>
      <section><h2>Found a new one</h2><div class="fields"><label>Team name <input data-ui="name" value="${ui.name ?? ''}" maxlength="40" autocomplete="off"></label><label>Short name <input data-ui="short" value="${ui.short ?? ''}" maxlength="12" autocomplete="off"></label>
        <label>First colour <input type="color" data-ui="c1" value="${colours[0]}"></label><label>Second colour <input type="color" data-ui="c2" value="${colours[1]}"></label>${page.select('region', Object.entries(regionNames), 'Home')}</div>
        <p>${chip(colours)}${(ui.name ?? '').trim() && (ui.short ?? '').trim() ? page.decide('Found ' + ui.name.trim(), { type: 'owner/found-team', name: ui.name.trim(), short: ui.short.trim(), colours, region: ui.region || 'europe', payerId: org?.id }, { confirm: 'Yes, found it' }) : html`<span class="quiet">Give it a name and a short name.</span>`}</p></section>`,
  };
}
