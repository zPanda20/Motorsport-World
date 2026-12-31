// Sponsors with goals: offers on the table, signing one, and how the signed ones are going.
import type { Ctx, Deal, Id, World, WorldData } from '../types.ts';
import type { SignSponsor, SponsorGoal, SponsorOffer, SponsorProgress, SponsorsView } from './types.ts';
import { TUNE } from './config.ts';
import { def, entriesIn, entriesOf, isPlayers, money, peek, reached, season, seriesOf, st, weeksOn } from './state.ts';
import { no, type Step } from './teams.ts';

const SLOTS = { title: 1, sponsor: 2 };
const signed = (w: World, orgId: Id, year: number) => Object.values(w.deals).filter(x => x.holder.kind === 'org' && x.holder.id === orgId && (x.role === 'title' || x.role === 'sponsor') && x.from <= year && x.until >= year);
const freeSlots = (w: World, orgId: Id, year: number) => ({ title: SLOTS.title - signed(w, orgId, year).filter(x => x.role === 'title').length, sponsor: SLOTS.sponsor - signed(w, orgId, year).filter(x => x.role === 'sponsor').length });

/** The series a sponsor judges a team by (its biggest), and where the team should finish among the teams there. */
function yardstick(w: World, d: WorldData, orgId: Id) {
  const sid = seriesOf(w, orgId).sort((a, b) => (def(d, b)?.money.carCost ?? 0) - (def(d, a)?.money.carCost ?? 0) || a.localeCompare(b))[0];
  if (!sid) return null;
  const classId = entriesOf(w, orgId, sid)[0].classId;
  const teams = [...new Set(entriesIn(w, sid, classId).map(e => e.orgId))].map(id => w.orgs[id]).sort((a, b) => b.reputation - a.reputation || a.id.localeCompare(b.id));
  return { seriesId: sid, classId, expected: teams.findIndex(o => o.id === orgId) + 1, teams: teams.length };
}

/** Put new offers on the table for a team with room for a sponsor. Called in the winter and for a new team. */
export function makeOffers(w: World, d: WorldData, orgId: Id, ctx: Ctx) {
  const s = st(w), org = w.orgs[orgId], year = season(w), y = yardstick(w, d, orgId);
  s.offers = s.offers.filter(o => o.orgId !== orgId);
  if (!y || !org) return;
  const free = freeSlots(w, orgId, year);
  const taken = new Set(signed(w, orgId, year).map(x => x.partnerId));
  const partners = Object.values(w.partners).filter(p => p.kind === 'sponsor' && p.active && !taken.has(p.id)).sort((a, b) => a.id.localeCompare(b.id));
  const rng = ctx.rng('owner', 'sponsors', orgId, year);
  const running = entriesOf(w, orgId).reduce((n, e) => n + (def(d, e.seriesId)?.money.carCost ?? 0), 0);
  const mood = s.mood[orgId] ?? 50;
  const base = running * TUNE.sponsor.cover * (TUNE.sponsor.level + TUNE.sponsor.reputation * org.reputation / 100) * (0.8 + 0.4 * mood / 100);
  const slots: ('title' | 'sponsor')[] = [...Array(Math.max(0, free.title)).fill('title'), ...Array(Math.max(0, free.sponsor)).fill('sponsor')];
  for (const role of slots) for (const style of ['steady', 'ambitious'] as const) {
    if (!partners.length) return;
    const partner = partners.splice(rng.int(partners.length), 1)[0];
    const size = 0.7 + 0.15 * (partner.size - 1);
    const full = base * (role === 'title' ? TUNE.sponsor.title : TUNE.sponsor.minor) * size * rng.range(0.9, 1.1);
    const pay = Math.max(10, Math.round(full * (style === 'steady' ? 1 : TUNE.sponsor.ambitiousPay) / 10) * 10);
    const bonus = (share: number) => Math.max(10, Math.round(full * share / 10) * 10);
    const goals: SponsorGoal[] = style === 'steady'
      ? [{ kind: 'finish', seriesId: y.seriesId, value: Math.min(y.teams, y.expected + 1), bonus: bonus(TUNE.sponsor.steadyBonus) }]
      : [{ kind: 'finish', seriesId: y.seriesId, value: Math.max(1, y.expected - Math.max(2, Math.round(y.teams * 0.2))), bonus: bonus(TUNE.sponsor.ambitiousBonus) },
         { kind: 'wins', seriesId: y.seriesId, value: 1, bonus: bonus(TUNE.sponsor.winBonus) }];
    const offer: SponsorOffer = { id: ctx.id('offer'), orgId, partnerId: partner.id, role, pay, years: 1 + rng.int(3), goals, expires: weeksOn(w.date, TUNE.sponsor.offerWeeks), style };
    s.offers.push(offer);
    if (isPlayers(w, orgId)) ctx.ask({ type: 'owner/sponsor-offer', refs: { orgId, partnerId: partner.id, seriesId: y.seriesId }, values: { offerId: offer.id, pay, years: offer.years }, expires: offer.expires });
  }
}
export function expireOffers(w: World) { const s = st(w); if (s.offers.length) s.offers = s.offers.filter(o => !reached(w.date, o.expires) || (o.expires.year === w.date.year && o.expires.week === w.date.week)); }

export function signSponsor(w: World, _d: WorldData, x: SignSponsor): Step {
  const s = peek(w), offer = s.offers.find(o => o.id === x.offerId && o.orgId === x.orgId), org = w.orgs[x.orgId];
  if (!offer || !org) return no('That offer is no longer on the table');
  const year = season(w);
  if (freeSlots(w, org.id, year)[offer.role] <= 0) return no(offer.role === 'title' ? `${org.short} already has a title sponsor for ${year}` : `${org.short} has no room for another sponsor in ${year}`);
  return { verdict: { ok: true, cost: 0, note: `Pays ${money(offer.pay)} a season until ${year + offer.years - 1}` }, run: ctx => {
    const id = ctx.id('deal');
    w.deals[id] = { id, partnerId: offer.partnerId, holder: { kind: 'org', id: org.id }, role: offer.role, from: year, until: year + offer.years - 1, pay: offer.pay, goals: offer.goals, effects: [] };
    const state = st(w), left = freeSlots(w, org.id, year)[offer.role];
    state.offers = state.offers.filter(o => o.id !== offer.id && !(o.orgId === org.id && o.partnerId === offer.partnerId) && !(o.orgId === org.id && o.role === offer.role && left <= 0));
    for (const i of w.inbox) if (i.type === 'owner/sponsor-offer' && i.values?.offerId === offer.id) i.answered = true;
    ctx.news({ type: 'owner/sponsor-signed', weight: 2, refs: { orgId: org.id, partnerId: offer.partnerId }, values: { role: offer.role, until: year + offer.years - 1 } });
  } };
}

/** Where a goal stands: the team's place or wins in the series this season. */
export function goalNow(w: World, orgId: Id, g: SponsorGoal, year: number): { now: number | null; met: boolean } {
  const rows = w.date.year === year || !w.history.seasons.some(r => r.year === year && r.seriesId === g.seriesId)
    ? w.standings.filter(t => t.seriesId === g.seriesId && t.year === year).map(t => t.teams)
    : w.history.seasons.filter(r => r.year === year && r.seriesId === g.seriesId).map(r => r.teams);
  const table = rows.find(t => t.some(r => r.id === orgId));
  if (!table) return { now: null, met: false };
  const i = table.findIndex(r => r.id === orgId), row = table[i];
  if (g.kind === 'wins') return { now: row.wins, met: row.wins >= g.value };
  return { now: i + 1, met: i + 1 <= g.value };
}
const goalText = (g: SponsorGoal, d: WorldData) => {
  const s = def(d, g.seriesId)?.short ?? g.seriesId;
  return g.kind === 'wins' ? `Win ${g.value === 1 ? 'a race' : g.value + ' races'} in ${s}` : g.kind === 'title' ? `Win the ${s} title` : g.value === 1 ? `Win the ${s} teams' title` : `Finish in the top ${g.value} teams in ${s}`;
};

export function sponsorsView(w: World, d: WorldData, orgId: Id): SponsorsView {
  const year = season(w), s = peek(w), shown = w.phase === 'winter' ? w.date.year : year;
  const progress = (x: Deal): SponsorProgress => ({ dealId: x.id, partnerId: x.partnerId, role: x.role, pay: x.pay, until: x.until, mood: Math.round(s.mood[orgId] ?? 50),
    goals: (x.goals ?? []).map(g => { const n = goalNow(w, orgId, g.kind === 'title' ? { ...g, kind: 'finish', value: 1 } : g, shown); return { ...g, now: n.now, onTrack: n.met, text: goalText(g, d) }; }) });
  const free = freeSlots(w, orgId, year);
  return { slots: { title: Math.max(0, free.title), sponsor: Math.max(0, free.sponsor) }, signed: signed(w, orgId, year).map(progress), offers: s.offers.filter(o => o.orgId === orgId) };
}

/** After the last race: sponsors look at their goals, and a team's name with sponsors rises or falls. */
export function judge(w: World, year: number) {
  const s = st(w);
  for (const org of Object.values(w.orgs)) {
    const deals = signed(w, org.id, year).filter(x => x.goals?.length);
    if (!deals.length) continue;
    let mood = s.mood[org.id] ?? 50;
    for (const x of deals) {
      const main = x.goals![0], met = goalNow(w, org.id, main.kind === 'title' ? { ...main, kind: 'finish', value: 1 } : main, year).met;
      mood += met ? TUNE.sponsor.moodUp : -TUNE.sponsor.moodDown;
    }
    s.mood[org.id] = Math.max(0, Math.min(100, mood));
  }
}
