// Opens the career's pages one after the other, following their links, and reports what is wrong on them.
import { check } from '../src/universe/api.ts';
import type { World, WorldData } from '../src/universe/types.ts';
import { html, none } from '../src/view/career/html.ts';
import type { Page } from '../src/view/career/page.ts';
import { drawStage } from '../src/view/career/stage.ts';
import { pages } from '../src/view/career/pages/index.ts';

export function tour(world: World, data: WorldData, perKind = 12): { page: string; problem: string }[] {
  const out: { page: string; problem: string }[] = [], seen = new Set<string>(), count = new Map<string, number>();
  const queue = [...Object.keys(pages), ...world.player.orgIds.flatMap(o => ['mine', 'contracts', 'market', 'sponsors', 'money', 'cars', 'buy'].map(p => p + '/' + o))];
  while (queue.length) {
    const address = queue.shift()!;
    if (seen.has(address)) continue;
    seen.add(address);
    const [name, ...args] = address.split('/').map(decodeURIComponent);
    if (name === 'saves' || name === 'single') continue;   // outside a career
    if (!Object.hasOwn(pages, name)) { out.push({ page: address, problem: 'leads nowhere' }); continue; }
    const n = (count.get(name) ?? 0) + 1;
    if (n > perKind) continue;
    count.set(name, n);
    const page: Page = {
      world, data, args, ui: {}, check: d => check(world, d),
      decide: (label, d) => { const v = d.type.startsWith('player/') ? { ok: true as const } : check(world, d); return html`<button>${label}</button><small>${v.ok ? v.note ?? '' : v.reason}</small>`; },
      toggle: label => html`<button>${label}</button>`,
      advance: label => html`<button>${label}</button>`, race: label => html`<button>${label}</button>`,
      select: (_n, options) => html`${options.length ? options.map(o => html`<option>${o[1]}</option>`) : none}`,
    };
    try {
      const t = performance.now();
      const view = pages[name](page);
      const text = String(drawStage(world, view.title, view.stage)) + String(view.body);
      const took = performance.now() - t;
      const bad = text.match(/.{0,60}(undefined|\[object|NaN|Infinity|>null<).{0,40}/s);
      if (!view.title || bad) out.push({ page: address, problem: bad ? 'shows ' + bad[0].replace(/\s+/g, ' ') : 'has no title' });
      if (took > 1500) out.push({ page: address, problem: 'takes ' + Math.round(took) + ' ms' });
      if (text.length > 6e6) out.push({ page: address, problem: 'is ' + (text.length / 1e6).toFixed(1) + ' MB' });
      for (const [, to] of text.matchAll(/href="#([^"]+)"/g)) queue.push(to);
    } catch (e) { out.push({ page: address, problem: 'fails: ' + (e as Error).stack?.split('\n').slice(0, 3).join(' ') }); }
  }
  return out;
}
