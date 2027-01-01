// The team and grid planner. Everything it knows comes from data.json (scripts/planner/build.py). Everything the
// user changes is a record: key -> { v: value, t: time, d: device }. Records live in IndexedDB, so the page works
// without internet. Two devices merge by exchanging their records: the newer record of a key wins, notes are joined.
'use strict';
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const slug = s => s.toLowerCase().normalize('NFD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-');
const Y0 = 1990, Y1 = 2029;
const LEVELS = { works: 'Works effort', full: 'Full season', part: 'Part season', oneoff: 'One-off (crown jewel)' };
const WHO = { you: 'you decided', me: 'my suggestion', game: 'in the game', paint: 'has painted cars', new: 'your pick', maybe: 'you said maybe', open: 'open' };
const SPEC = ['gp1', 'r500', 'gp2', 'gp3', 'voltx', 'stock2', 'trucks', 'gt4'];   // grids whose makes aren't car models
const NOFACTORY = ['gt3', 'stock'];
let B, recs = new Map(), hist = [], device, M, db;

// ---------- storage
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('planner', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('meta'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = (store, mode, f) => new Promise((ok, no) => { const t = db.transaction(store, mode), r = f(t.objectStore(store)); t.oncomplete = () => ok(r && r.result); t.onerror = () => no(t.error); });
const put = (k, rec) => tx('kv', 'readwrite', s => s.put(rec, k)).catch(e => toast('Could not save: ' + e));
async function loadAll() {
  db = await idb();
  await tx('kv', 'readonly', s => { const c = s.openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { recs.set(cur.key, cur.value); cur.continue(); } }; });
  device = await tx('meta', 'readonly', s => s.get('device'));
  if (!device) { device = (/iPad|Android|Mobile|Tablet/i.test(navigator.userAgent) ? 'tablet' : 'computer') + '-' + Math.random().toString(36).slice(2, 6); await tx('meta', 'readwrite', s => s.put(device, 'device')); }
  hist = (await tx('meta', 'readonly', s => s.get('hist'))) || [];
}
const val = k => recs.get(k)?.v;
function set(k, v, label, quiet) {
  const prev = recs.get(k);
  if (prev && JSON.stringify(prev.v) === JSON.stringify(v)) return;
  const rec = { v, t: Date.now(), d: device };
  recs.set(k, rec); put(k, rec);
  hist.push({ k, prev: prev ? prev.v : undefined, had: !!prev, label: label || k, t: rec.t });
  if (hist.length > 300) hist.shift();
  tx('meta', 'readwrite', s => s.put(hist.map(h => (h.k.startsWith('pic:') ? { ...h, prev: undefined, nopic: true } : h)), 'hist'));
  if (!quiet) { build(); render(); }
  $('#undo').disabled = false;
}
function undo() {
  const h = hist.pop(); if (!h) return;
  const rec = { v: h.had ? h.prev : null, t: Date.now(), d: device };
  if (h.nopic) { toast('A removed picture can\'t be brought back.'); }
  else { recs.set(h.k, rec); put(h.k, rec); }
  tx('meta', 'readwrite', s => s.put(hist, 'hist'));
  build(); render(); toast('Undone: ' + h.label);
}

// ---------- the model: the data file with the records laid over it
function build() {
  const teams = new Map(), entries = new Map();
  for (const t of B.teams) teams.set(t.id, { ...t, base: t });
  for (const [k, r] of recs) if (k.startsWith('team:') && r.v) teams.set(k.slice(5), { id: k.slice(5), liv: [], plans: [], notes: [], col: ['#555', '#222'], size: 3, quality: 3, custom: true, ...r.v });
  for (const [k, r] of recs) if (k.startsWith('tf:')) { const [, id, f] = k.split(':'); const t = teams.get(id); if (t && r.v !== null && r.v !== undefined) t[f] = r.v; }
  for (const e of B.entries) entries.set(e.id, { ...e, seed: true });
  for (const [k, r] of recs) if (k.startsWith('entry:')) { const id = k.slice(6); if (r.v) entries.set(id, { ...(entries.get(id) || {}), ...r.v, id, changed: true }); else entries.delete(id); }
  const canon = id => { let n = 0; while (teams.get(id)?.into && n++ < 9) id = teams.get(id).into; return id; };
  for (const e of entries.values()) {
    e.as = e.team; e.team = canon(e.team);
    const t = teams.get(e.team), a = teams.get(e.as);
    e.on = !!t && (t.status || 'active') === 'active' && (a?.status || 'active') === 'active';
  }
  M = { teams, entries, canon, list: [...entries.values()] };
}
const T = id => M.teams.get(id);
const nameOf = t => t ? (t.shown || t.name) : '?';
const G = id => B.grids.find(g => g.id === id);
const eraOf = y => Math.min(7, Math.max(0, Math.floor((y - Y0) / 5)));
const eraYears = e => [Y0 + 5 * e, Y0 + 5 * e + 4];
function ge(g, e) { const d = g.eras[e]; if (!d) return null; const cap = val(`gs:${g.id}:${e}`); return cap ? { ...d, cap: +cap, capBy: 'new' } : d; }
function capAt(g, y) { const d = ge(g, eraOf(y)); return !d || (d.from && y < d.from) ? null : d.cap; }
const runs = (g, e) => { const d = ge(g, e); if (!d) return null; const [a, b] = eraYears(e); return [Math.max(a, d.from || a), b]; };
const counts = (g, e) => g.guest || e.level === 'works' || e.level === 'full';
const inGrid = (g, y) => M.list.filter(e => e.grid === g.id && e.from <= y && e.to >= y);
const usedAt = (g, y) => inGrid(g, y).reduce((n, e) => n + (e.on && counts(g, e) ? +e.cars : 0), 0);
/** The fullest and emptiest year of a grid's era: [used at worst year, cap, open at emptiest year]. */
function fill(g, e) {
  const r = runs(g, e); if (!r) return null; const d = ge(g, e);
  let min = Infinity, max = 0;
  for (let y = r[0]; y <= r[1]; y++) { const u = usedAt(g, y); min = Math.min(min, u); max = Math.max(max, u); }
  return { cap: d.cap, min, max, open: Math.max(0, d.cap - min), over: Math.max(0, max - d.cap) };
}
function openings() {
  const out = [];
  for (const g of B.grids) {
    if (g.drivers) continue;
    let run = null;
    for (let y = Y0; y <= Y1 + 1; y++) {
      const cap = y <= Y1 ? capAt(g, y) : null, open = cap === null ? 0 : cap - usedAt(g, y), cls = cap === null ? '' : ge(g, eraOf(y)).cls;
      if (run && (open !== run.open || cls !== run.cls)) { out.push(run); run = null; }
      if (!run && open > 0) run = { g, open, cls, from: y, to: y, per: ge(g, eraOf(y)).per };
      else if (run) run.to = y;
    }
  }
  return out;
}
const match = (a, b) => { a = (a || '').toLowerCase(); b = (b || '').toLowerCase(); return !a || !b || a.includes(b) || b.includes(a) || a.split(' ')[0] === b.split(' ')[0]; };
const liveries = t => [t, ...[...M.teams.values()].filter(x => x.into && M.canon(x.id) === t.id)].flatMap(x => x.liv || []);
function painted(t, g, e, make) { const d = ge(g, e); return !!d && !!d.key && liveries(t).some(l => l.k === d.key && l.e.includes(e) && match(l.m, make)); }
function carBuilt(g, e, make) { const d = ge(g, e); if (!d || d.built === 'no') return false; if (SPEC.includes(g.family) || !d.makes.length || !make) return d.built !== 'no'; return d.makes.some(m => match(m, make)); }
const bestLivery = (t, g, e) => { const d = g && ge(g, e), ls = liveries(t); return (d && (ls.find(l => l.k === d.key && l.e.includes(e)) || ls.find(l => l.k === d.key))) || ls[0]; };
const limitOf = t => [2, 2, 2, 3, 5, 7][t.size || 3];
function warnings() {
  const w = [];
  for (const g of B.grids) for (let e = 0; e < 8; e++) {
    const f = fill(g, e); if (!f || g.drivers) continue; const d = ge(g, e), era = B.eras[e][1], r = runs(g, e);
    if (f.over) w.push({ bad: 1, g, e, t: `${g.name}, ${era}: ${f.over} car${f.over > 1 ? 's' : ''} too many (${f.max} for ${f.cap} places).` });
    const here = M.list.filter(x => x.on && x.grid === g.id && x.from <= r[1] && x.to >= r[0]);
    if (NOFACTORY.includes(g.family)) for (const x of here) if (x.level === 'works') w.push({ g, e, team: x.team, t: `${g.name}, ${era}: ${nameOf(T(x.team))} is entered as a works effort, but this grid has no factory teams.` });
    const works = {}; for (const x of here) if (x.level === 'works' && x.make) (works[x.make.toLowerCase()] ||= []).push(x);
    for (const m in works) if (new Set(works[m].map(x => x.team)).size > 1) w.push({ g, e, t: `${g.name}, ${era}: two works teams for ${works[m][0].make} (${[...new Set(works[m].map(x => nameOf(T(x.team))))].join(' and ')}).` });
    if (!g.guest && f.cap && f.max && f.max < f.cap / 2 && d.built !== 'no') w.push({ thin: 1, g, e, t: `${g.name}, ${era}: thin grid, ${f.max} of ${f.cap} cars.` });
  }
  for (const x of M.list) { const g = G(x.grid); if (!x.on || !g) continue; let lost = []; for (let y = x.from; y <= x.to; y++) if (capAt(g, y) === null) lost.push(y); if (lost.length) w.push({ team: x.team, t: `${nameOf(T(x.team))} is placed in ${g.name} for ${yrs(lost[0], lost[lost.length - 1])}, when it doesn't run.` }); }
  for (const t of M.teams.values()) {
    if ((t.status || 'active') !== 'active' || t.into) continue;
    const mine = M.list.filter(x => x.on && x.team === t.id && !G(x.grid).guest && (x.level === 'works' || x.level === 'full'));
    let worst = 0, when = 0; const twice = new Set();
    for (let y = Y0; y <= Y1; y++) {
      const fams = {}; for (const x of mine) if (x.from <= y && x.to >= y) (fams[G(x.grid).family] ||= new Set()).add(x.grid);
      const n = Object.keys(fams).length; if (n > worst) { worst = n; when = y; }
      for (const f in fams) if (fams[f].size > 1) twice.add([...fams[f]].map(i => G(i).short).join(' and '));
    }
    if (worst > limitOf(t)) w.push({ team: t.id, t: `${nameOf(t)} races in ${worst} series at once in ${when}. For a team of size ${t.size} that is a lot.` });
    for (const s of twice) w.push({ team: t.id, t: `${nameOf(t)} is in ${s} in the same season.` });
  }
  return w;
}
function buildList() {
  const cars = new Map(), liv = new Map();
  for (const x of M.list) {
    if (!x.on) continue; const g = G(x.grid), t = T(x.team);
    for (let e = eraOf(x.from); e <= eraOf(x.to); e++) {
      const d = ge(g, e); if (!d) continue;
      if (!carBuilt(g, e, x.make)) { const spec = SPEC.includes(g.family) || !x.make, k = `car:${slug(d.cls)}:${spec ? '' : slug(x.make)}`; const c = cars.get(k) || { k, kind: 'car', cls: d.cls, e, es: new Set(), make: spec ? '' : x.make, teams: new Set() }; c.es.add(e); c.teams.add(t.id); cars.set(k, c); }
      if (!painted(T(x.as) || t, g, e, x.make) && !painted(t, g, e, x.make)) { const k = `liv:${x.as}:${slug(d.cls)}:${slug(x.make || '')}`, l = liv.get(k) || { k, kind: 'liv', team: T(x.as) ? x.as : x.team, g, cls: d.cls, e, es: new Set(), make: x.make, cars: x.cars, level: x.level }; l.es.add(e); liv.set(k, l); }
    }
  }
  return [...cars.values(), ...liv.values()].map(i => ({ ...i, when: [...i.es].sort().map(e => B.eras[e][1]).join(', '), ...(val('bl:' + i.k) || {}) }));
}

// ---------- small pieces
const logo = (t, big) => t?.logo ? `<img class="logo${big ? ' big' : ''}" src="${esc(t.logo)}" alt="" loading="lazy">` : `<span class="sw${big ? ' big' : ''}" style="background:linear-gradient(135deg,${esc(t?.col?.[0] || '#555')} 60%,${esc(t?.col?.[1] || '#222')} 60%)">${esc((t?.name || '?').replace(/[^A-Za-z0-9 ]/g, '').split(' ').map(s => s[0]).join('').slice(0, 3).toUpperCase())}</span>`;
const tag = w => w ? `<span class="tag ${w}">${WHO[w] || w}</span>` : '';
const region = r => B.regions[r] || (r ? r : 'No home yet');
const yrs = (a, b) => a === b ? String(a) : `${a}–${b}`;
const toast = (s, ms = 2600) => { const t = $('#toast'); t.textContent = s; t.hidden = false; clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), ms); };
const modal = html => { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.hidden = false; };
const closeModal = () => { $('#modal').hidden = true; $('#modal').innerHTML = ''; };
const teamLine = (t, sub, extra = '') => `<span class="grow"><span class="t">${esc(nameOf(t))}</span> ${extra}<br><span class="s">${sub}</span></span>`;
const statusChip = t => t.status === 'cut' ? '<span class="chip bad">cut</span>' : t.status === 'parked' ? '<span class="chip warn">parked</span>' : '';

// ---------- views
const TABS = [['open', 'Openings'], ['teams', 'Teams'], ['build', 'To build'], ['checks', 'Checks'], ['sync', 'Export and sync']];
let ui = { group: '', mode: innerWidth < 700 ? 'list' : 'matrix', q: '', tf: 'all', pick: null };
function render() {
  const [view, a, b] = location.hash.slice(1).split('/');
  const v = view || 'open';
  $('#tabs').innerHTML = TABS.map(([id, n]) => `<a href="#${id}" class="${(v === id || (id === 'open' && v === 'g') || (id === 'teams' && v === 't')) ? 'on' : ''}">${n}</a>`).join('');
  $('#undo').disabled = !hist.length;
  const main = $('#main'), keep = window.scrollY;
  main.innerHTML = v === 'g' ? vGrid(a, +b) : v === 't' ? vTeam(a) : v === 'teams' ? vTeams() : v === 'build' ? vBuild() : v === 'checks' ? vChecks() : v === 'sync' ? vSync() : vOpen();
  if (render.last === location.hash) window.scrollTo(0, keep); else window.scrollTo(0, 0);
  render.last = location.hash;
  if (v === 't') loadPics(a);
}
function vOpen() {
  const groups = [...new Set(B.grids.map(g => g.group))], op = openings(), shown = B.grids.filter(g => !ui.group || g.group === ui.group);
  const total = op.filter(o => !o.g.guest).length;
  let h = `<h1>Open spots on every grid</h1><p class="mu sm">Planner of ${new Date(B.built).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</p><p class="mu">Tap a box to see who is there and fill the gaps. The big number is the cars still open, below it the cars placed and the size of the grid.</p>
  <div class="row" style="margin:10px 0"><div class="chips"><button class="chip ${!ui.group ? 'on' : ''}" data-act="group" data-v="">All</button>${groups.map(x => `<button class="chip ${ui.group === x ? 'on' : ''}" data-act="group" data-v="${esc(x)}">${esc(x)}</button>`).join('')}</div>
  <span class="right chips"><button class="chip ${ui.mode === 'matrix' ? 'on' : ''}" data-act="mode" data-v="matrix">By era</button><button class="chip ${ui.mode === 'list' ? 'on' : ''}" data-act="mode" data-v="list">As a list (${total})</button></span></div>`;
  if (ui.mode === 'list') {
    h += '<div class="list">' + op.filter(o => shown.includes(o.g)).map(o => `<a class="item" href="#g/${o.g.id}/${eraOf(o.from)}"><span class="grow"><span class="t">${esc(o.g.name)}</span> <span class="chip">${esc(o.cls)}</span><br>
      <span class="s">${o.open} car${o.open > 1 ? 's' : ''} open${o.per > 1 ? ` (${Math.ceil(o.open / o.per)} team${o.open > o.per ? 's' : ''} of ${o.per})` : ''} · ${yrs(o.from, o.to)} · ${o.to - o.from + 1} year${o.to > o.from ? 's' : ''}${o.g.region ? ' · ' + esc(region(o.g.region)) : ''}</span></span><span class="chip warn">${o.open}</span></a>`).join('') + '</div>';
    return h;
  }
  h += `<div class="matrix"><table><thead><tr><th class="g">Grid</th>${B.eras.map(e => `<th>${e[1]}<br>${e[2]}–${e[2] + 4}</th>`).join('')}</tr></thead><tbody>`;
  let grp = '';
  for (const g of shown) {
    if (g.group !== grp) { grp = g.group; h += `<tr class="grp"><th colspan="9">${esc(grp)}</th></tr>`; }
    h += `<tr><th class="g">${esc(g.name)}</th>`;
    for (let e = 0; e < 8; e++) {
      const f = fill(g, e), d = ge(g, e);
      if (!f) { h += '<td><span class="cell none">–</span></td>'; continue; }
      if (g.drivers) { h += `<td><a class="cell full" href="#g/${g.id}/${e}" title="${esc(d.cls)}"><b style="color:var(--mu)">${d.cap}</b><i>drivers · ${esc(d.cls.length > 14 ? d.cls.slice(0, 13) + '…' : d.cls)}</i></a></td>`; continue; }
      const c = f.over ? 'over' : f.open === 0 ? 'full' : f.min === 0 ? 'empty' : 'open';
      h += `<td><a class="cell ${c}" href="#g/${g.id}/${e}" title="${esc(d.cls)}"><b>${f.over ? '+' + f.over : f.open === 0 ? '✓' : f.open}</b><i>${f.min}/${f.cap} · ${esc(d.cls.length > 14 ? d.cls.slice(0, 13) + '…' : d.cls)}</i><span class="bar"><u style="width:${Math.min(100, 100 * f.min / f.cap)}%"></u></span></a></td>`;
    }
    h += '</tr>';
  }
  return h + '</tbody></table></div><p class="mu sm" style="margin-top:10px">Pink number: nobody there yet. Yellow: partly filled. Green tick: full. Red plus: too many cars. A dash means the series doesn\'t run in that era. Grid sizes marked "my suggestion" can be changed on the grid\'s page.</p>';
}
function entryItem(x, g, e, showGrid) {
  const t = T(x.team), as = T(x.as), d = ge(g, e), era = e;
  const p = d && (painted(as || t, g, era, x.make) || painted(t, g, era, x.make)), c = d && carBuilt(g, era, x.make);
  const name = x.as !== x.team && as ? `${esc(nameOf(as))} <span class="mu sm">(part of ${esc(nameOf(t))})</span>` : esc(nameOf(t));
  return `<button class="item ${x.on ? '' : 'off'}" data-act="edit" data-id="${esc(x.id)}" data-e="${e}">${logo(as?.logo ? as : t)}<span class="grow"><span class="t">${showGrid ? esc(g.name) : name}</span> ${statusChip(t)}<br>
    <span class="s">${x.cars} car${x.cars > 1 ? 's' : ''} · ${LEVELS[x.level]} · ${yrs(x.from, x.to)}${x.make ? ' · ' + esc(x.make) : ''}${x.note ? ' · “' + esc(x.note) + '”' : ''}</span><br>
    <span class="chips" style="margin-top:4px">${d ? `<span class="chip ${c ? 'ok' : 'warn'}">${c ? 'car built' : 'car to build'}</span><span class="chip ${p ? 'ok' : 'warn'}">${p ? 'livery painted' : 'livery to paint'}</span>` : ''}${tag(x.changed ? 'new' : x.who)}</span></span>
    ${(() => { const l = bestLivery(as?.liv?.length ? as : t, g, e); return l ? `<img class="car" src="${esc(l.i)}" alt="" loading="lazy">` : ''; })()}</button>`;
}
function vGrid(id, e) {
  const g = G(id); if (!g) return '<p>No such grid.</p>';
  const d = ge(g, e), nav = `<div class="row" style="margin:10px 0"><a href="#open">‹ All grids</a><span class="right chips">${B.eras.map((x, i) => g.eras[i] ? `<a class="chip ${i === e ? 'on' : ''}" href="#g/${g.id}/${i}">${x[1]}</a>` : '').join('')}</span></div>`;
  if (!d) return nav + `<h1>${esc(g.name)}</h1><p class="mu">Doesn't run in the ${B.eras[e][1].toLowerCase()}.</p>`;
  const r = runs(g, e), f = fill(g, e);
  if (g.drivers) return nav + `<h1>${esc(g.name)}</h1><div class="mu">${esc(d.cls)} · ${B.eras[e][1]} (${yrs(r[0], r[1])})</div><div class="card" style="margin-top:12px"><p><b>${d.cap} drivers, no team entries.</b> ${tag(d.who)}</p><p>${esc(d.rule || '')}</p><p class="mu">${esc(g.note || '')}</p></div><h3>Your notes on this series</h3><textarea data-ch="txt" data-k="gn:${g.id}:${e}" placeholder="Anything about this series in this era…">${esc(val(`gn:${g.id}:${e}`) || '')}</textarea>`;
  const here = M.list.filter(x => x.grid === g.id && x.from <= r[1] && x.to >= r[0]).sort((a, b) => (b.on - a.on) || ((T(b.team)?.size || 0) - (T(a.team)?.size || 0)) || nameOf(T(a.team)).localeCompare(nameOf(T(b.team))));
  const season = here.filter(x => counts(g, x)), guests = here.filter(x => !counts(g, x));
  const ts = [...new Set(season.filter(x => x.on).map(x => x.team))].map(T), big = ts.filter(t => t.size >= 4).length, mid = ts.filter(t => t.size === 3).length, small = ts.filter(t => t.size <= 2).length;
  const makes = {}; for (const x of season) if (x.on && x.make) makes[x.make] = (makes[x.make] || 0) + +x.cars;
  const ws = warnings().filter(w => w.g === g && w.e === e);
  let years = ''; for (let y = r[0]; y <= r[1]; y++) { const u = usedAt(g, y), o = d.cap - u; years += `<div>${y}<b style="color:var(--${o < 0 ? 'bad' : o ? 'warn' : 'ok'})">${u}/${d.cap}</b>${o > 0 ? o + ' open' : o < 0 ? -o + ' too many' : 'full'}</div>`; }
  return nav + `<div class="head"><div><h1>${esc(g.name)}</h1><div class="mu">${esc(d.cls)} · ${B.eras[e][1]} (${yrs(r[0], r[1])})${g.region ? ' · ' + esc(region(g.region)) : ' · worldwide'}</div></div>
    <span class="right row"><button class="pri" data-act="pick" data-g="${g.id}" data-e="${e}">＋ Fill a spot</button></span></div>
  <div class="years" style="grid-template-columns:repeat(${r[1] - r[0] + 1},1fr)">${years}</div>
  ${ws.map(w => `<div class="warnline ${w.bad ? 'bad' : ''}">⚠ ${esc(w.t)}</div>`).join('')}
  <div class="split"><div>
    <h3>${g.guest ? 'Entries' : 'Season entries'} (${season.filter(x => x.on).reduce((n, x) => n + +x.cars, 0)} of ${d.cap} cars)</h3>
    <div class="list">${season.map(x => entryItem(x, g, e)).join('') || '<p class="mu">Nobody yet.</p>'}
    ${f.open ? `<button class="item" data-act="pick" data-g="${g.id}" data-e="${e}" style="border-style:dashed"><span class="sw" style="background:var(--card2)">＋</span><span class="grow"><span class="t">${f.open} car${f.open > 1 ? 's' : ''} open</span><br><span class="s">${d.per > 1 ? `Room for ${Math.ceil(f.open / d.per)} team${f.open > d.per ? 's' : ''} of ${d.per}. ` : ''}Tap to see who could take it.</span></span></button>` : ''}</div>
    ${g.guest ? '' : `<h3>Guests: part season and one-offs (${guests.length})</h3><div class="list">${guests.map(x => entryItem(x, g, e)).join('') || '<p class="mu sm">None. Guests don\'t take a season place.</p>'}</div>`}
  </div><div>
    <h3>This grid</h3><div class="card">
      <div class="row"><label class="mu sm">Cars on the grid <input type="number" min="0" max="200" style="width:90px" value="${d.cap}" data-ch="gs" data-g="${g.id}" data-e="${e}"></label> ${tag(d.capBy || d.who)}</div>
      <p class="sm">${d.per} car${d.per > 1 ? 's' : ''} per team as a rule. ${esc(d.rule || '')} ${esc(g.note || '')}</p>
      <p class="sm">Cars for this class: <b style="color:var(--${d.built === 'yes' ? 'ok' : 'warn'})">${d.built === 'yes' ? 'built' : d.built === 'some' ? 'some built' : 'not built yet'}</b></p>
      ${d.makes.length ? `<div class="sm mu">${SPEC.includes(g.family) ? 'Makes (engines or powertrains)' : d.built === 'no' ? 'Makes planned' : 'Makes with a car'}</div><div class="chips" style="margin-top:4px">${d.makes.map(m => `<span class="chip">${esc(m)}${makes[m] ? ' · ' + makes[m] : ''}</span>`).join('')}</div>` : ''}
    </div>
    <h3>Balance</h3><div class="card sm"><div class="chips"><span class="chip">${big} strong</span><span class="chip">${mid} middle</span><span class="chip">${small} small</span><span class="chip">${ts.filter(t => t.kind?.startsWith('Factory')).length} factory</span></div>
      ${Object.keys(makes).length ? `<p>By make: ${Object.entries(makes).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${esc(m)} ${n}`).join(' · ')}</p>` : ''}</div>
    <h3>Your notes on this grid</h3><textarea data-ch="txt" data-k="gn:${g.id}:${e}" placeholder="Anything about this grid in this era…">${esc(val(`gn:${g.id}:${e}`) || '')}</textarea>
  </div></div>`;
}
function candidates(g, e) {
  const d = ge(g, e), r = runs(g, e), q = ui.q.toLowerCase();
  const there = new Set(M.list.filter(x => x.grid === g.id && x.on && x.from <= r[1] && x.to >= r[0]).map(x => x.team));
  return [...M.teams.values()].filter(t => !t.into && (t.status || 'active') === 'active' && (!q || nameOf(t).toLowerCase().includes(q))).map(t => {
    const p = d.key && liveries(t).some(l => l.k === d.key && l.e.includes(e)), p2 = d.key && liveries(t).some(l => l.k === d.key);
    const wish = (t.plans || []).find((w, i) => w.f?.includes(g.family) && val(`plan:${t.id}:${i}`) !== 'no');
    const fam = g.guest ? null : M.list.find(x => x.on && x.team === t.id && x.grid !== g.id && G(x.grid).family === g.family && !G(x.grid).guest && x.from <= r[1] && x.to >= r[0]);
    const home = g.region && t.home === g.region, busy = M.list.filter(x => x.on && x.team === t.id && x.from <= r[1] && x.to >= r[0] && !G(x.grid).guest).length;
    const s = (there.has(t.id) ? -50 : 0) + (fam ? -45 : 0) + (p ? 40 : p2 ? 25 : 0) + (wish ? (wish.w === 'you' ? 30 : 12) : 0) + (home ? 8 : g.region && t.home && t.home !== g.region ? -6 : 0) + (busy ? 0 : 3) + (t.custom ? 5 : 0);
    return { t, p, p2, wish, home, busy, s, fam, there: there.has(t.id) };
  }).sort((a, b) => b.s - a.s || nameOf(a.t).localeCompare(nameOf(b.t)));
}
function pickerBody(g, e) {
  return candidates(g, e).map(c => { const l = bestLivery(c.t, g, e); return `<button class="item ${c.there ? 'off' : ''}" data-act="place" data-t="${esc(c.t.id)}" data-g="${g.id}" data-e="${e}">${logo(c.t)}${teamLine(c.t, `${esc(region(c.t.home))} · size ${c.t.size} · ${c.busy ? `in ${c.busy} other grid${c.busy > 1 ? 's' : ''} then` : 'free in these years'}${c.wish ? `<br>“${esc(c.wish.t)}”` : ''}`,
    `${c.there ? '<span class="chip">already here</span>' : c.fam ? `<span class="chip warn">in ${esc(G(c.fam.grid).short)} then</span>` : ''}${c.p ? '<span class="chip ok">painted for this car</span>' : c.p2 ? '<span class="chip">painted in this class</span>' : ''}${c.wish ? tag(c.wish.w) : ''}${c.home ? '<span class="chip">home region</span>' : ''}`)}${l ? `<img class="car" src="${esc(l.i)}" alt="" loading="lazy">` : ''}</button>`; }).join('') || '<p class="mu">No team by that name.</p>';
}
function openPicker(gid, e) {
  const g = G(gid); ui.pick = { g: gid, e }; ui.q = '';
  modal(`<header><h2>Who takes a place in ${esc(g.name)}, ${B.eras[e][1].toLowerCase()}?</h2><button data-act="close">Close</button></header>
    <div class="body"><div class="row" style="margin-bottom:10px"><input id="pq" placeholder="Search a team…" style="flex:1" data-in="pq"><button data-act="newteam" data-g="${gid}" data-e="${e}">＋ New team</button></div>
    <p class="mu sm">On top: teams with a painted car for this class, then the ones you said yes to, then teams at home in this region.</p><div class="list" id="plist">${pickerBody(g, e)}</div></div>`);
}
function entryForm(x, isNew, e) {
  const g = G(x.grid), t = T(x.team), fam = B.grids.filter(o => o.family === g.family || (g.family === 'r500' && o.family === 'r500'));
  const first = Math.min(...g.eras.map((d, i) => d ? (d.from || eraYears(i)[0]) : 9999)), ys = []; for (let y = first; y <= Y1; y++) if (capAt(g, y) !== null) ys.push(y);
  const d = ge(g, e) || {}, r = runs(g, e) || [x.from, x.to];
  modal(`<header>${logo(t)}<h2>${esc(nameOf(T(x.as) || t))}<br><span class="mu sm">${esc(g.name)}</span></h2><button data-act="close">Close</button></header>
  <div class="body"><div class="form" id="ef" data-id="${esc(x.id)}" data-new="${isNew ? 1 : ''}" data-team="${esc(x.as || x.team)}">
    <label>Grid<select name="grid">${fam.map(o => `<option value="${o.id}" ${o.id === g.id ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
    <label>Commitment<select name="level">${Object.entries(LEVELS).map(([k, n]) => `<option value="${k}" ${k === x.level ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Cars<input name="cars" type="number" min="1" max="8" value="${x.cars}"></label>
    <label>From<select name="from">${ys.map(y => `<option ${y === x.from ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
    <label>To (last season)<select name="to">${ys.map(y => `<option ${y === x.to ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
    <label>Make<input name="make" list="mk" value="${esc(x.make || '')}" placeholder="${SPEC.includes(g.family) ? 'engine, if any' : 'which car'}"><datalist id="mk">${(d.makes || []).map(m => `<option value="${esc(m)}">`).join('')}</datalist></label>
    <div class="wide chips"><button class="chip" data-act="span" data-a="${r[0]}" data-b="${r[1]}">Only the ${B.eras[e][1].toLowerCase()}</button><button class="chip" data-act="span" data-a="${r[0]}" data-b="${ys[ys.length - 1]}">From ${r[0]} to the end</button><button class="chip" data-act="span" data-a="${ys[0]}" data-b="${ys[ys.length - 1]}">Every year it runs</button></div>
    <label class="wide">Note<input name="note" value="${esc(x.note || '')}" placeholder="e.g. third car at Le Mans, title sponsor, what has to happen first"></label>
    <p class="wide mu sm">Works effort and full season take a place on the grid. Part season and one-off are guests and don't.</p>
  </div></div>
  <footer>${isNew ? '' : `<button class="danger" data-act="del" data-id="${esc(x.id)}">Remove from this grid</button><a href="#t/${esc(x.team)}" data-act="close" style="margin-right:auto;align-self:center">Team page</a>`}<button data-act="close">Cancel</button><button class="pri" data-act="save">${isNew ? 'Place the team' : 'Save'}</button></footer>`);
}
function vTeams() {
  const q = ui.q.toLowerCase(), all = [...M.teams.values()].filter(t => !t.into);
  const seat = id => M.list.some(x => x.team === id && x.on);
  const f = { all: t => (t.status || 'active') === 'active', free: t => (t.status || 'active') === 'active' && !seat(t.id), new: t => t.custom || t.kind?.startsWith('New'), off: t => t.status === 'cut' || t.status === 'parked', notes: t => val('note:' + t.id) };
  const list = all.filter(f[ui.tf]).filter(t => !q || nameOf(t).toLowerCase().includes(q)).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const n = k => all.filter(f[k]).length;
  return `<div class="head"><h1>Teams</h1><span class="right row"><button class="pri" data-act="newteam">＋ New team</button></span></div>
  <div class="row" style="margin:10px 0"><input placeholder="Search…" value="${esc(ui.q)}" data-in="tq" style="flex:1;min-width:160px"><div class="chips">${[['all', 'Active'], ['free', 'Without a seat'], ['new', 'New'], ['notes', 'With your notes'], ['off', 'Cut or parked']].map(([k, l]) => `<button class="chip ${ui.tf === k ? 'on' : ''}" data-act="tf" data-v="${k}">${l} (${n(k)})</button>`).join('')}</div></div>
  <div class="grid" id="tgrid">${list.map(teamCard).join('') || '<p class="mu">Nothing here.</p>'}</div>`;
}
function teamCard(t) {
  const mine = M.list.filter(x => x.team === t.id), fams = [...new Set(mine.map(x => G(x.grid).short))];
  return `<a class="item ${(t.status || 'active') === 'active' ? '' : 'off'}" href="#t/${esc(t.id)}">${logo(t)}${teamLine(t, `${esc(region(t.home))}${fams.length ? ' · ' + esc(fams.slice(0, 4).join(', ')) + (fams.length > 4 ? '…' : '') : ' · no seat yet'}`, statusChip(t))}</a>`;
}
function vTeam(id) {
  const t = T(id); if (!t) return '<p>No such team.</p>';
  if (t.into) return `<p><a href="#teams">‹ Teams</a></p><h1>${esc(t.name)}</h1><p>This team is part of <a href="#t/${esc(M.canon(id))}">${esc(nameOf(T(M.canon(id))))}</a>.</p><button data-act="tf" data-t="${esc(id)}" data-f="into" data-v="">Make it a team of its own again</button>`;
  const mine = M.list.filter(x => x.team === id).sort((a, b) => a.from - b.from), kids = [...M.teams.values()].filter(x => x.into && M.canon(x.id) === id), runs_ = [...M.teams.values()].filter(x => x.runBy === id);
  const st = t.status || 'active', ws = warnings().filter(w => w.team === id);
  const others = [...M.teams.values()].filter(x => x.id !== id && !x.into).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
  const gridsIn = [...new Set(mine.map(x => x.grid))].map(G);
  const tl = gridsIn.length ? `<div class="tl"><div class="in"><div class="hd"><span class="nm mu">Grid</span><div class="track">${B.eras.map(e => `<span>${e[1].replace('Early ', 'E ').replace('Late ', 'L ')}</span>`).join('')}</div></div>${gridsIn.map(g => `<div class="ln"><a class="nm" href="#g/${g.id}/${eraOf(mine.find(x => x.grid === g.id).from)}">${esc(g.short)}</a><div class="track">${mine.filter(x => x.grid === g.id).map(x => `<span class="seg ${x.level} ${x.on ? '' : 'off'}" data-act="edit" data-id="${esc(x.id)}" data-e="${eraOf(x.from)}" style="left:${(x.from - Y0) / 40 * 100}%;width:${(x.to - x.from + 1) / 40 * 100}%">${x.cars} · ${yrs(x.from, x.to)}</span>`).join('')}</div></div>`).join('')}</div></div><p class="mu sm">Pink: full season. Gold: works effort. Blue: part season. Grey: one-off. Tap a bar to change it.</p>` : '<p class="mu">Not on any grid yet.</p>';
  const livs = liveries(t), byK = {}; for (const l of livs) (byK[l.k] ||= []).push(l);
  const KN = { 'single-seater': 'GP1', r500: 'R500', lmp900: 'LMP900', lmp1: 'LMP1', gt1: 'GT1', gte: 'GTE', gt3: 'GT3', 'class-1': 'C1', 'stock-car': 'Stock Car', voltx: 'VoltX', rallyx: 'RallyX' };
  const sel = (f, opts, cur) => `<select data-ch="tf" data-t="${esc(id)}" data-f="${f}">${opts.map(([v, n]) => `<option value="${esc(v)}" ${v === (cur ?? '') ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
  const dots = f => `<div class="dots">${[1, 2, 3, 4, 5].map(n => `<button class="${t[f] === n ? 'on' : ''}" data-act="tf" data-t="${esc(id)}" data-f="${f}" data-v="${n}" data-num="1">${n}</button>`).join('')}</div>`;
  const partners = [...recs].filter(([k, r]) => k.startsWith(`pa:${id}:`) && r.v).map(([k, r]) => ({ k, ...r.v }));
  return `<p><a href="#teams">‹ Teams</a></p>
  <div class="head">${logo(t, true)}<div><h1>${esc(nameOf(t))} ${statusChip(t)}</h1><div class="mu">${esc(t.kind || 'Team')}${t.was ? ` · was ${esc(t.was)}` : ''}${t.runBy ? ` · run by <a href="#t/${esc(t.runBy)}">${esc(nameOf(T(t.runBy)))}</a>` : ''}</div>
    ${kids.length ? `<div class="sm">Includes ${kids.map(k => `<a href="#t/${esc(k.id)}">${esc(k.name)}</a>`).join(', ')}</div>` : ''}${runs_.length ? `<div class="sm">Runs ${runs_.map(k => `<a href="#t/${esc(k.id)}">${esc(nameOf(k))}</a>`).join(', ')}</div>` : ''}</div>
    <span class="right row"><button data-act="rename" data-t="${esc(id)}">Rename</button><button data-act="merge" data-t="${esc(id)}">Merge…</button>
    ${st === 'active' ? `<button data-act="tf" data-t="${esc(id)}" data-f="status" data-v="parked">Park</button><button class="danger" data-act="tf" data-t="${esc(id)}" data-f="status" data-v="cut">Cut</button>` : `<button class="pri" data-act="tf" data-t="${esc(id)}" data-f="status" data-v="active">Bring back</button>`}</span></div>
  ${st !== 'active' ? `<p class="warnline">${st === 'cut' ? 'Cut' : 'Parked'}: its places on the grids count as open. Nothing is deleted, "Bring back" restores it.</p>` : ''}
  ${ws.map(w => `<div class="warnline">⚠ ${esc(w.t)}</div>`).join('')}
  ${(t.notes || []).length ? `<h3>What you decided</h3><div class="card sm">${t.notes.map(n => `<div>• ${esc(n)}</div>`).join('')}</div>` : ''}
  ${(t.sponsors || []).length ? `<h3>Sponsors</h3><div class="card sm">${t.sponsors.map(x => `<div><span class="chip ${x.l === 'locked' ? 'on' : ''}">${{ locked: 'Locked', close: 'Close partner', open: 'Level open' }[x.l]}</span> <b>${esc(x.n)}</b> · ${esc(x.t)}</div>`).join('')}<p class="mu" style="margin-top:6px">Three levels: locked (always there, only the price changes), close partner (very likely to sign again, can be lost), ordinary. Add more under Partners below.</p></div>` : ''}
  <h3>Your notes</h3><textarea data-ch="txt" data-k="note:${esc(id)}" placeholder="New notes on this team…">${esc(val('note:' + id) || '')}</textarea>
  <div class="row"><h3 style="flex:1">Where it races, by era</h3><button data-act="addgrid" data-t="${esc(id)}">＋ Add to a grid</button></div>${tl}
  ${mine.length ? `<div class="list" style="margin-top:8px">${mine.map(x => entryItem(x, G(x.grid), eraOf(Math.max(x.from, (runs(G(x.grid), eraOf(x.from)) || [x.from])[0])), true)).join('')}</div>` : ''}
  <h3>Facts</h3><div class="facts card">
    <label>Home region ${sel('home', [['', 'Not set'], ...Object.entries(B.regions)], t.home)}</label>
    <label>Country <input value="${esc(t.country || '')}" data-ch="tf" data-t="${esc(id)}" data-f="country" placeholder="e.g. SWE"></label>
    <label>Main rival ${sel('rival', [['', 'None'], ...others.map(o => [o.id, nameOf(o)])], t.rival)}</label>
    <label>Owner <input value="${esc(t.owner || '')}" data-ch="tf" data-t="${esc(id)}" data-f="owner" placeholder="Who owns it"></label>
    <label>Budget ${sel('budget', [['', 'Not set'], ['small', 'Small'], ['middle', 'Middle'], ['big', 'Big'], ['huge', 'Huge']], t.budget)}</label>
    <label>Run by ${sel('runBy', [['', 'Itself'], ...others.map(o => [o.id, nameOf(o)])], t.runBy)}</label>
    <label>Size ${dots('size')}</label><label>Quality ${dots('quality')}</label>
  </div>
  ${t.char || t.makers || t.also || t.idea ? `<div class="card sm" style="margin-top:8px">${t.idea ? `<p><b>Idea:</b> ${esc(t.idea)}</p>` : ''}${t.char ? `<p>${esc(t.char)}</p>` : ''}${t.makers ? `<p><b>Makers:</b> ${esc(t.makers)}</p>` : ''}${t.also ? `<p><b>Also:</b> ${esc(t.also)}</p>` : ''}${t.custom ? '' : `<p>${tag('me')} <span class="mu">These lines, size and quality are from the notebook.</span></p>`}</div>` : ''}
  ${(t.plans || []).length ? `<h3>Plans and ideas</h3><div class="card">${t.plans.map((p, i) => { const v = val(`plan:${id}:${i}`); return `<div class="plan ${v === 'no' ? 'no' : ''}"><span class="grow">${esc(p.t)} ${tag(p.w)}</span><span class="chips">${[['yes', 'Yes'], ['no', 'No'], ['later', 'Later']].map(([k, n]) => `<button class="chip ${v === k ? 'on' : ''}" data-act="plan" data-k="plan:${esc(id)}:${i}" data-v="${k}">${n}</button>`).join('')}</span></div>`; }).join('')}</div>` : ''}
  <h3>Partners: title sponsors, "run by" deals, maker ties</h3><div class="list">${partners.map(p => `<div class="item" style="cursor:default"><span class="grow"><span class="t">${esc(p.kind)}: ${esc(p.wth)}</span><br><span class="s">${esc(p.when || '')} ${esc(p.note || '')}</span></span><button class="sm" data-act="delrec" data-k="${esc(p.k)}">Remove</button></div>`).join('')}</div>
  <div class="row" style="margin-top:6px"><select id="pk"><option>Locked sponsor</option><option>Close partner sponsor</option><option>Title sponsor</option><option>Runs the cars of</option><option>Run by</option><option>Maker tie</option><option>Engine from</option><option>Other</option></select><input id="pw" placeholder="With whom" style="flex:1;min-width:120px"><input id="pwhen" placeholder="When" style="width:110px"><button data-act="addpartner" data-t="${esc(id)}">Add</button></div>
  <h3>Liveries (${livs.length})</h3>${Object.entries(byK).map(([k, ls]) => `<div class="mu sm" style="margin:8px 0 4px">${KN[k] || k}</div><div class="gallery">${ls.map(l => `<figure><img src="${esc(l.i)}" alt="" loading="lazy"><figcaption>${esc(l.n)}${l.e.length === 1 && ['gt3', 'lmp1', 'gte'].includes(k) ? ' · ' + B.eras[l.e[0]][1] : ''}</figcaption></figure>`).join('')}</div>`).join('') || '<p class="mu">No painted car yet.</p>'}
  <h3>Livery ideas, by era</h3><p class="mu sm">A note and reference pictures for each era. Pictures stay on this device and travel in the full backup file.</p>
  ${B.eras.map((e, i) => { const k = `ln:${id}:${i}`, open = val(k) || [...recs.keys()].some(x => x.startsWith(`pic:${id}:${i}:`) && recs.get(x).v); return `<details class="card" style="margin-bottom:6px" ${open ? 'open' : ''}><summary>${e[1]}${open ? ' ●' : ''}</summary><textarea style="margin-top:8px;min-height:70px" data-ch="txt" data-k="${k}" placeholder="What should its cars look like in the ${e[1].toLowerCase()}?">${esc(val(k) || '')}</textarea><div class="pics" data-pics="${i}"></div><label class="chip" style="margin-top:6px;cursor:pointer">＋ Add pictures<input type="file" accept="image/*" multiple hidden data-ch="pic" data-t="${esc(id)}" data-e="${i}"></label></details>`; }).join('')}`;
}
function loadPics(id) {
  for (const box of document.querySelectorAll('[data-pics]')) {
    const e = box.dataset.pics; box.innerHTML = [...recs].filter(([k, r]) => k.startsWith(`pic:${id}:${e}:`) && r.v).map(([k, r]) => `<div><img src="${r.v.data}" alt="${esc(r.v.name)}"><button data-act="delrec" data-k="${esc(k)}">×</button></div>`).join('');
  }
}
function vBuild() {
  const PR = { high: 0, normal: 1, low: 2, skip: 3 }, items = buildList().sort((a, b) => (PR[a.p || 'normal'] - PR[b.p || 'normal']) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0) || a.e - b.e);
  const row = i => { const t = i.team && T(i.team); return `<div class="item" style="cursor:default">${i.kind === 'liv' ? logo(t) : '<span class="sw" style="background:#2c353e">CAR</span>'}<span class="grow"><span class="t">${i.kind === 'car' ? `Car: ${esc(i.make ? i.make + ', ' : '')}${esc(i.cls)}` : `Livery: ${esc(nameOf(t))} on ${esc(i.make ? i.make + ', ' : '')}${esc(i.cls)}`}</span><br>
    <span class="s">${i.when} · ${i.kind === 'car' ? `Waiting for it: ${[...i.teams].slice(0, 5).map(x => esc(nameOf(T(x)))).join(', ')}${i.teams.size > 5 ? '…' : ''}` : `${esc(i.g.name)} · ${i.cars} car${i.cars > 1 ? 's' : ''} · ${LEVELS[i.level]}`}</span>
    <input class="sm" style="width:100%;margin-top:4px;min-height:30px" placeholder="Note" value="${esc(i.note || '')}" data-ch="bl" data-k="${esc(i.k)}" data-f="note"></span>
    <select data-ch="bl" data-k="${esc(i.k)}" data-f="p">${[['high', 'First'], ['normal', 'Normal'], ['low', 'Later'], ['skip', 'Skip']].map(([k, n]) => `<option value="${k}" ${(i.p || 'normal') === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>`; };
  const cars = items.filter(i => i.kind === 'car'), liv = items.filter(i => i.kind === 'liv');
  return `<h1>What your picks need built</h1><p class="mu">Every place on a grid that has no car model or no painted livery yet. Set what comes first. It all goes into the export.</p>
  <h2>Car models (${cars.length})</h2><div class="list">${cars.map(row).join('') || '<p class="mu">None.</p>'}</div><h2>Liveries (${liv.length})</h2><div class="list">${liv.map(row).join('') || '<p class="mu">None.</p>'}</div>`;
}
function vChecks() {
  const by = new Map();
  for (const x of warnings()) { const era = x.g ? B.eras[x.e][1] : '', k = (x.g?.id || '') + x.t.replace(era, '#'); const o = by.get(k); if (o) { o.last = era; o.t = o.t0.replace(o.first, o.first + ' to ' + era); } else by.set(k, { ...x, t0: x.t, first: era }); }
  const w = [...by.values()], hard = w.filter(x => !x.thin), thin = w.filter(x => x.thin);
  const line = x => `<a class="item" href="${x.team ? '#t/' + x.team : `#g/${x.g.id}/${x.e}`}"><span class="grow ${x.bad ? 'warnline bad' : ''}">${esc(x.t)}</span></a>`;
  return `<h1>Checks</h1><p class="mu">Things that don't add up yet. None of them stops you.</p><h2>To look at (${hard.length})</h2><div class="list">${hard.map(line).join('') || '<p class="mu">Nothing.</p>'}</div><h2>Thin grids (${thin.length})</h2><div class="list">${thin.map(line).join('') || '<p class="mu">None.</p>'}</div>`;
}

// ---------- export, import, merge
const changed = () => [...recs].filter(([k]) => !k.startsWith('pic:')).length;
function markdown() {
  const L = [], e = B.eras, nm = id => nameOf(T(id)) + (T(id)?.custom ? ' (new)' : '');
  const R = p => [...recs].filter(([k]) => k.startsWith(p));
  L.push('# Motorsport World planner: changes', '', `Exported ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC from ${device}. Data file of ${B.built || '?'}.`, '');
  const nt = R('team:').filter(([, r]) => r.v);
  if (nt.length) { L.push('## New teams'); for (const [k, r] of nt) L.push(`- **${r.v.name}** (${k.slice(5)}): home ${region(T(k.slice(5))?.home)}. ${r.v.idea || ''}${r.v.logo ? ' Has a logo (in the full backup).' : ''}`); L.push(''); }
  const tf = R('tf:').filter(([, r]) => r.v !== null && r.v !== undefined), by = {};
  for (const [k, r] of tf) { const [, id, f] = k.split(':'); (by[id] ||= []).push([f, r.v]); }
  const st = Object.entries(by).filter(([, fs]) => fs.some(([f]) => ['status', 'into', 'runBy'].includes(f)));
  if (st.length) { L.push('## Cut, parked, merged, run by'); for (const [id, fs] of st) for (const [f, v] of fs) { if (f === 'status') L.push(`- ${nm(id)}: ${v === 'active' ? 'brought back' : v}`); if (f === 'into') L.push(v ? `- ${T(id)?.name}: merged into ${nm(v)}` : `- ${T(id)?.name}: a team of its own again`); if (f === 'runBy') L.push(v ? `- ${nm(id)}: run by ${nm(v)}` : `- ${nm(id)}: runs itself`); } L.push(''); }
  const facts = Object.entries(by).map(([id, fs]) => [id, fs.filter(([f]) => !['status', 'into', 'runBy'].includes(f))]).filter(([, fs]) => fs.length);
  if (facts.length) { L.push('## Team facts changed'); for (const [id, fs] of facts) L.push(`- ${nm(id)}: ${fs.map(([f, v]) => `${f} = ${f === 'rival' ? nm(v) : f === 'home' ? region(v) : v}`).join('; ')}`); L.push(''); }
  const en = R('entry:');
  if (en.length) { L.push('## Grid places');
    for (const [k, r] of en) { const id = k.slice(6), base = B.entries.find(x => x.id === id);
      if (!r.v) { if (base) L.push(`- REMOVED: ${nm(base.team)} from ${G(base.grid).name}, ${yrs(base.from, base.to)}`); continue; }
      const x = { ...(base || {}), ...r.v }; L.push(`- ${base ? 'CHANGED' : 'ADDED'}: ${nm(x.team)} in ${G(x.grid).name}, ${yrs(x.from, x.to)}: ${x.cars} car${x.cars > 1 ? 's' : ''}, ${LEVELS[x.level].toLowerCase()}${x.make ? ', ' + x.make : ''}${x.note ? ` (${x.note})` : ''}`); }
    L.push(''); }
  const gs = R('gs:').filter(([, r]) => r.v); if (gs.length) { L.push('## Grid sizes'); for (const [k, r] of gs) { const [, g, i] = k.split(':'); L.push(`- ${G(g).name}, ${e[i][1]}: ${r.v} cars`); } L.push(''); }
  const pl = R('plan:').filter(([, r]) => r.v); if (pl.length) { L.push('## Plans and ideas answered'); for (const [k, r] of pl) { const [, id, i] = k.split(':'); L.push(`- ${nm(id)}: ${r.v.toUpperCase()} to "${T(id)?.plans?.[i]?.t}"`); } L.push(''); }
  const pa = R('pa:').filter(([, r]) => r.v); if (pa.length) { L.push('## Partners'); for (const [k, r] of pa) L.push(`- ${nm(k.split(':')[1])}: ${r.v.kind} ${r.v.wth}${r.v.when ? ', ' + r.v.when : ''}`); L.push(''); }
  const no = R('note:').filter(([, r]) => r.v); if (no.length) { L.push('## Notes on teams'); for (const [k, r] of no) L.push(`### ${nm(k.slice(5))}`, r.v, ''); }
  const gn = R('gn:').filter(([, r]) => r.v); if (gn.length) { L.push('## Notes on grids'); for (const [k, r] of gn) { const [, g, i] = k.split(':'); L.push(`### ${G(g).name}, ${e[i][1]}`, r.v, ''); } }
  const ln = R('ln:').filter(([, r]) => r.v), pics = R('pic:').filter(([, r]) => r.v);
  if (ln.length || pics.length) { L.push('## Livery ideas'); const keys = new Set([...ln.map(([k]) => k.slice(3)), ...pics.map(([k]) => k.split(':').slice(1, 3).join(':'))]);
    for (const key of keys) { const [id, i] = key.split(':'), ps = pics.filter(([k]) => k.startsWith(`pic:${key}:`)); L.push(`### ${nm(id)}, ${e[i][1]}`, val('ln:' + key) || '', ps.length ? `Pictures: ${ps.map(([, r]) => r.v.name).join(', ')} (in the full backup file)` : '', ''); } }
  const bl = buildList().filter(i => (i.p || 'normal') !== 'skip'), P = { high: 'FIRST', normal: 'normal', low: 'later' };
  L.push(`## To build (${bl.length})`); for (const i of bl.sort((a, b) => ((a.p || 'n') < (b.p || 'n') ? -1 : 1))) L.push(`- [${P[i.p || 'normal']}] ${i.kind === 'car' ? `Car: ${i.make ? i.make + ', ' : ''}${i.cls}, ${i.when} (for ${[...i.teams].map(nm).join(', ')})` : `Livery: ${nm(i.team)} on ${i.make ? i.make + ', ' : ''}${i.cls}, ${i.when}, ${i.g.name}`}${i.note ? ': ' + i.note : ''}`);
  const w = warnings().filter(x => !x.thin); L.push('', `## Checks still open (${w.length})`); for (const x of w) L.push('- ' + x.t);
  L.push('', '## Data for Claude', 'Every change as a record. The planner can load this file again on another device.', '', '```json planner-records', JSON.stringify(dump(false)), '```', '');
  return L.join('\n');
}
const dump = pics => ({ planner: 1, device, at: Date.now(), data: B.built, recs: Object.fromEntries([...recs].filter(([k]) => pics || !k.startsWith('pic:'))) });
function mergeIn(file) {
  let n = 0, joined = 0; const TEXT = /^(note|ln|gn):/;
  for (const [k, r] of Object.entries(file.recs || {})) {
    const mine = recs.get(k);
    if (mine && JSON.stringify(mine.v) === JSON.stringify(r.v)) continue;
    let take = r;
    if (mine && TEXT.test(k) && mine.v && r.v && mine.d !== r.d) {
      if (String(mine.v).includes(r.v)) continue;
      take = String(r.v).includes(mine.v) ? r : { v: (mine.t <= r.t ? [mine.v, r.v] : [r.v, mine.v]).join('\n\n'), t: Math.max(mine.t, r.t) + 1, d: device }; joined += take !== r;
    } else if (mine && mine.t >= r.t) continue;
    recs.set(k, take); put(k, take); n++;
  }
  build(); render(); return { n, joined };
}
async function readFile(f) {
  const s = await f.text(); let j;
  try { j = f.name.endsWith('.json') || s.trim().startsWith('{') ? JSON.parse(s) : JSON.parse(/```json planner-records\n([\s\S]*?)\n```/.exec(s)[1]); } catch { return toast('That file has no planner data in it.', 5000); }
  if (!j.recs) return toast('That file has no planner data in it.', 5000);
  const r = mergeIn(j); toast(r.n ? `Brought in ${r.n} change${r.n > 1 ? 's' : ''} from ${j.device || 'the other device'}${r.joined ? `, ${r.joined} notes joined` : ''}.` : 'Nothing new in that file: both are the same.', 5000);
}
async function give(name, text, type) {
  const file = new File([text], name, { type });
  if (navigator.canShare?.({ files: [file] }) && /Android|iPad|iPhone|Mobile/i.test(navigator.userAgent)) { try { await navigator.share({ files: [file], title: name }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000);
  toast('Saved to your downloads: ' + name);
}
const stamp = () => new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-');
function vSync() {
  const n = changed(), pics = [...recs].filter(([k, r]) => k.startsWith('pic:') && r.v).length;
  return `<h1>Export and sync</h1>
  <div class="card"><p><b>${n}</b> change${n === 1 ? '' : 's'} and <b>${pics}</b> reference picture${pics === 1 ? '' : 's'} saved on this device (<span class="mu">${esc(device)}</span>). <span id="persist" class="mu"></span></p>
  <p id="off" class="mu sm"></p></div>
  <h2>Send your changes to Claude</h2><p class="mu">A small text file with everything you added, changed and noted. Send it in the project chat.</p>
  <div class="row"><button class="pri" data-act="exp-md">Save or share the changes file</button><button data-act="exp-copy">Copy as text</button><button data-act="exp-show">Show it</button></div><div id="mdbox"></div>
  <h2>Move changes between tablet and computer</h2><p class="mu">No internet needed. Save the full backup here, get the file to the other device (cable, USB stick, AirDrop, Nearby Share, or mail it to yourself later), and load it there. Loading never deletes anything: for each thing the newer change wins, and notes written on both devices are joined.</p>
  <div class="row"><button data-act="exp-full">Save the full backup (with pictures)</button><label class="chip" style="cursor:pointer;min-height:38px;padding:8px 12px">Load a file from the other device<input type="file" accept=".json,.md,.txt,application/json,text/markdown,text/plain" hidden data-ch="import"></label></div>
  <h2>Last changes</h2><div class="list">${hist.slice(-25).reverse().map(h => `<div class="item" style="cursor:default"><span class="grow sm">${esc(h.label)}</span><span class="mu sm nowrap">${new Date(h.t).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span></div>`).join('') || '<p class="mu">Nothing yet.</p>'}</div>
  <h2>Start over</h2><button class="danger" data-act="wipe">Delete every change on this device…</button>`;
}
async function syncInfo() {
  const p = $('#persist'); if (!p) return;
  const ok = navigator.storage?.persisted ? await navigator.storage.persisted() : false;
  p.textContent = ok ? 'The browser keeps them until you delete them.' : 'Tip: add this page to your home screen so the browser never clears them.';
  $('#off').textContent = offline.text;
}

// ---------- actions
const AREA = { gp1: 'GP1', r500: 'R500' };
function act(el, ev) {
  const a = el.dataset.act, d = el.dataset;
  if (a === 'undo') return undo();
  if (a === 'close') return closeModal();
  if (a === 'group') { ui.group = d.v; return render(); }
  if (a === 'mode') { ui.mode = d.v; return render(); }
  if (a === 'tf' && !d.t) { ui.tf = d.v; return render(); }
  if (a === 'pick') return openPicker(d.g, +d.e);
  if (a === 'place') { const g = G(d.g), e = +d.e, r = runs(g, e), t = T(d.t), dd = ge(g, e), l = liveries(t).find(l => l.k === dd.key && l.e.includes(e));
    return entryForm({ id: `${d.t}:${g.id}:${Date.now().toString(36)}`, team: d.t, grid: g.id, from: r[0], to: r[1], cars: g.guest ? 1 : dd.per, level: g.guest ? 'oneoff' : t.kind?.startsWith('Factory') && !NOFACTORY.includes(g.family) ? 'works' : 'full', make: SPEC.includes(g.family) ? '' : (l?.m || '') }, true, e); }
  if (a === 'edit') { const x = M.entries.get(d.id); return x && entryForm({ ...x, team: x.team }, false, +d.e); }
  if (a === 'span') { $('#ef [name=from]').value = d.a; $('#ef [name=to]').value = d.b; return; }
  if (a === 'save') { const f = $('#ef'), v = n => $(`[name=${n}]`, f).value, id = f.dataset.id;
    let from = +v('from'), to = +v('to'); if (to < from) [from, to] = [to, from];
    const x = { team: f.dataset.team, grid: v('grid'), from, to, cars: Math.max(1, +v('cars') || 1), level: v('level'), make: v('make').trim(), note: v('note').trim(), who: 'new' };
    closeModal(); set('entry:' + id, x, `${nameOf(T(x.team))} in ${G(x.grid).name}, ${yrs(from, to)}`); return toast(f.dataset.new ? 'Placed.' : 'Saved.'); }
  if (a === 'del') { const x = M.entries.get(d.id); closeModal(); return set('entry:' + d.id, null, `Removed ${nameOf(T(x.team))} from ${G(x.grid).name}`); }
  if (a === 'tf') { const t = T(d.t), v = d.num ? +d.v : d.v; return set(`tf:${d.t}:${d.f}`, v, `${t.name}: ${d.f} ${v || 'cleared'}`); }
  if (a === 'plan') return set(d.k, val(d.k) === d.v ? null : d.v, 'Answered an idea');
  if (a === 'delrec') return set(d.k, null, 'Removed');
  if (a === 'addpartner') { const w = $('#pw').value.trim(); if (!w) return toast('Say with whom.'); return set(`pa:${d.t}:${Date.now().toString(36)}`, { kind: $('#pk').value, wth: w, when: $('#pwhen').value.trim() }, `${T(d.t).name}: ${$('#pk').value} ${w}`); }
  if (a === 'rename') { const t = T(d.t); return modal(`<header><h2>Rename ${esc(t.name)}</h2><button data-act="close">Close</button></header><div class="body"><input id="rn" value="${esc(t.shown || t.name)}" style="width:100%"></div><footer><button data-act="close">Cancel</button><button class="pri" data-act="rename2" data-t="${esc(d.t)}">Rename</button></footer>`); }
  if (a === 'rename2') { const n = $('#rn').value.trim(); closeModal(); return n && set(`tf:${d.t}:shown`, n, `Renamed ${T(d.t).name} to ${n}`); }
  if (a === 'merge') { const t = T(d.t), others = [...M.teams.values()].filter(x => x.id !== d.t && !x.into).sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
    return modal(`<header><h2>Merge ${esc(nameOf(t))}</h2><button data-act="close">Close</button></header><div class="body"><div class="form"><label class="wide">With which team?<select id="mt">${others.map(o => `<option value="${esc(o.id)}">${esc(nameOf(o))}</option>`).join('')}</select></label>
    <label class="wide">How?<select id="mm"><option value="into">${esc(nameOf(t))} becomes part of that team (its places and liveries move over)</option><option value="runBy">${esc(nameOf(t))} keeps its name, and that team runs it</option></select></label></div><p class="mu sm">Undo, or the team's page, splits them again.</p></div><footer><button data-act="close">Cancel</button><button class="pri" data-act="merge2" data-t="${esc(d.t)}">Merge</button></footer>`); }
  if (a === 'merge2') { const o = $('#mt').value, m = $('#mm').value; closeModal(); set(`tf:${d.t}:${m}`, o, `${T(d.t).name}: ${m === 'into' ? 'merged into' : 'run by'} ${nameOf(T(o))}`); if (m === 'into') location.hash = '#t/' + o; return; }
  if (a === 'addgrid') { return modal(`<header><h2>Add ${esc(nameOf(T(d.t)))} to a grid</h2><button data-act="close">Close</button></header><div class="body"><div class="form"><label class="wide">Grid<select id="ag">${B.grids.filter(g => !g.drivers).map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select></label><label class="wide">Starting in<select id="ae">${B.eras.map((e, i) => `<option value="${i}" ${i === 2 ? 'selected' : ''}>${e[1]}</option>`).join('')}</select></label></div></div><footer><button data-act="close">Cancel</button><button class="pri" data-act="addgrid2" data-t="${esc(d.t)}">Next</button></footer>`); }
  if (a === 'addgrid2') { const g = G($('#ag').value); let e = +$('#ae').value; while (e < 8 && !g.eras[e]) e++; if (e > 7) return toast('That grid doesn\'t run then.'); return act({ dataset: { act: 'place', t: d.t, g: g.id, e } }); }
  if (a === 'newteam') { return modal(`<header><h2>New team</h2><button data-act="close">Close</button></header><div class="body"><div class="form" id="nt" data-g="${d.g || ''}" data-e="${d.e || ''}"><label class="wide">Name<input name="name" autofocus></label>
    <label>Home region<select name="home"><option value="">Not set</option>${Object.entries(B.regions).map(([k, n]) => `<option value="${k}">${n}</option>`).join('')}</select></label><label>Main colour<input name="c1" type="color" value="#ff3d8b"></label><label>Second colour<input name="c2" type="color" value="#101216"></label>
    <label class="wide">The idea<textarea name="idea" style="min-height:70px" placeholder="Who are they, what do they race, what makes them worth a place"></textarea></label><label class="wide">Logo (optional)<input name="logo" type="file" accept="image/*"></label></div></div><footer><button data-act="close">Cancel</button><button class="pri" data-act="newteam2">Add the team</button></footer>`); }
  if (a === 'newteam2') { const f = $('#nt'), v = n => $(`[name=${n}]`, f).value, name = v('name').trim(); if (!name) return toast('It needs a name.');
    const id = 'new-' + slug(name) + '-' + Math.random().toString(36).slice(2, 5), file = $('[name=logo]', f).files[0], g = f.dataset.g, e = f.dataset.e;
    const done = lg => { closeModal(); set('team:' + id, { name, home: v('home'), col: [v('c1'), v('c2')], idea: v('idea').trim(), logo: lg || '', kind: 'New team' }, 'New team: ' + name); if (g) act({ dataset: { act: 'place', t: id, g, e } }); else location.hash = '#t/' + id; };
    return file ? shrink(file, 320, 'image/png').then(done) : done(''); }
  if (a === 'exp-md') return give(`planner-changes-${stamp()}.md`, markdown(), 'text/markdown');
  if (a === 'exp-copy') return navigator.clipboard.writeText(markdown()).then(() => toast('Copied. Paste it into the chat.'), () => toast('Copying is blocked here. Use the file.'));
  if (a === 'exp-show') { $('#mdbox').innerHTML = `<pre class="md">${esc(markdown().replace(/```json planner-records[\s\S]*?```/, '(the data block is left out here)'))}</pre>`; return; }
  if (a === 'exp-full') return give(`planner-backup-${device}-${stamp()}.json`, JSON.stringify(dump(true)), 'application/json');
  if (a === 'wipe') return modal(`<header><h2>Delete every change on this device?</h2></header><div class="body"><p>All placements, notes and pictures made here go. The teams and grids go back to how the planner started. Save a backup first if you are not sure.</p></div><footer><button data-act="close">Keep them</button><button class="danger" data-act="wipe2">Delete everything</button></footer>`);
  if (a === 'wipe2') { closeModal(); recs.clear(); hist = []; return Promise.all([tx('kv', 'readwrite', s => s.clear()), tx('meta', 'readwrite', s => s.delete('hist'))]).then(() => { build(); render(); toast('Back to the start.'); }); }
}
const shrink = (file, max, type = 'image/jpeg') => new Promise(ok => { const img = new Image(); img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(img.src); ok(c.toDataURL(type, 0.8)); }; img.onerror = () => ok(''); img.src = URL.createObjectURL(file); });
document.addEventListener('click', ev => {
  if (ev.target.id === 'modal') return closeModal();
  const el = ev.target.closest('[data-act]'); if (!el) return;
  if (el.tagName !== 'A') ev.preventDefault();
  act(el, ev);
});
document.addEventListener('change', async ev => {
  const el = ev.target, d = el.dataset;
  if (d.ch === 'txt') clearTimeout(el._h);
  if (d.ch === 'txt') return set(d.k, el.value.trim() ? el.value : null, 'Note: ' + (d.k.startsWith('note:') ? T(d.k.slice(5))?.name : d.k.startsWith('ln:') ? T(d.k.split(':')[1])?.name + ', livery idea' : 'grid'), true);
  if (d.ch === 'tf') return set(`tf:${d.t}:${d.f}`, el.value, `${T(d.t).name}: ${d.f} ${el.value || 'cleared'}`);
  if (d.ch === 'gs') return set(`gs:${d.g}:${d.e}`, +el.value || null, `${G(d.g).name}: ${el.value} cars`);
  if (d.ch === 'bl') { const cur = val('bl:' + d.k) || {}; return set('bl:' + d.k, { ...cur, [d.f]: el.value }, 'Build list', d.f === 'note'); }
  if (d.ch === 'import') { if (el.files[0]) await readFile(el.files[0]); el.value = ''; return; }
  if (d.ch === 'pic') { for (const f of el.files) { const data = await shrink(f, 1100); if (data) set(`pic:${d.t}:${d.e}:${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, { name: f.name, data }, `Picture for ${T(d.t).name}`, true); } return loadPics(d.t); }
});
document.addEventListener('input', ev => {
  const el = ev.target, d = el.dataset;
  if (d.in === 'pq') { ui.q = el.value; $('#plist').innerHTML = pickerBody(G(ui.pick.g), ui.pick.e); }
  if (d.in === 'tq') { ui.q = el.value; const q = ui.q.toLowerCase(); for (const c of $('#tgrid').children) c.hidden = !!q && !c.textContent.toLowerCase().includes(q); }
  if (d.ch === 'txt') { clearTimeout(el._h); el._h = setTimeout(() => el.isConnected && set(d.k, el.value.trim() ? el.value : null, 'Note', true), 1500); }
});
addEventListener('hashchange', () => { closeModal(); ui.q = ''; render(); if (location.hash === '#sync') syncInfo(); });
addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) undo(); });

// ---------- offline
const offline = { text: 'Checking the offline copy…' };
async function goOffline() {
  const st = $('#state');
  if (!('serviceWorker' in navigator)) { offline.text = 'This browser can\'t keep the page for use without internet.'; st.textContent = 'online only'; return; }
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !$('#newer')) document.body.insertAdjacentHTML('beforeend', '<button id="newer" class="pri" style="position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:50" onclick="location.reload()">A newer planner is saved. Tap to load it (your changes stay)</button>'); });
  try { (await navigator.serviceWorker.register('sw.js')).update().catch(() => {}); } catch { st.textContent = 'online only'; return; }
  navigator.storage?.persist?.();
  const check = async () => {
    try {
      const want = await (await fetch('files.json')).json(), names = (await caches.keys()).filter(n => n === 'planner-' + want.v);
      const have = names.length ? (await (await caches.open(names[0])).keys()).length : 0;
      const done = have >= want.files.length;
      st.textContent = done ? '✓ works offline' : `saving ${Math.round(100 * have / want.files.length)}%`; st.className = done ? 'ok' : '';
      offline.text = done ? `All ${want.files.length} files of the planner are saved on this device: it opens without internet. Version ${want.v}.` : `Saving the planner for use without internet: ${have} of ${want.files.length} files. Keep this page open.`;
      if ($('#off')) $('#off').textContent = offline.text;
      if (!done) setTimeout(check, 1500);
    } catch { setTimeout(check, 4000); }
  };
  check();
}

(async () => {
  try {
    B = await (await fetch('data.json')).json();
    await loadAll(); build(); render(); if (location.hash === '#sync') syncInfo();
    goOffline();
  } catch (e) { $('#main').innerHTML = `<p class="pad">The planner could not start: ${esc(e.message || e)}</p>`; }
})();
