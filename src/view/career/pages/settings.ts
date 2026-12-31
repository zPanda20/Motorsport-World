// What stops a skip, which series to follow, and the way back to the saves.
import type { StopKind } from '../../../universe/types.ts';
import { link } from '../format.ts';
import { html, none } from '../html.ts';
import { offline, version } from './offline.ts';
import type { Page, PageView } from '../page.ts';
import { followDecision, stopDecision } from '../owner.ts';

export const stopNames: Record<StopKind, string> = {
  'my-race': 'One of my teams races', 'crown-jewel': 'A crown jewel race, such as Le Mans or the Daytona 500', 'contract-expiring': 'A contract of mine is about to end',
  offer: 'Someone makes me an offer', injury: 'One of my drivers is injured', 'rule-change': 'A series announces or changes its rules',
  'season-end': 'The season ends', 'money-low': 'One of my teams is running out of money', promotion: 'One of my teams can go up',
};
export function settings(page: Page): PageView {
  const { world, data } = page;
  const toggle = (on: boolean, decision: Parameters<Page['decide']>[1]) => page.decide(on ? 'On' : 'Off', decision, { quiet: true });
  return {
    title: 'Settings',
    body: html`<section><h2>Stop a skip when</h2><table class="settings"><tbody>${Object.entries(stopNames).map(([kind, name]) => { const on = world.player.stops[kind as StopKind]; return html`<tr class="${on ? 'on' : ''}"><td>${name}</td><td class="end">${toggle(on, stopDecision(kind as StopKind, !on))}</td></tr>`; })}</tbody></table>
        <p class="quiet">Your staff handle everything else while time passes.</p></section>
      <section><h2>Follow a series</h2><table class="settings"><tbody>${data.series.filter(s => s.kind !== 'junior').map(s => { const on = world.player.follows.includes(s.id); return html`<tr class="${on ? 'on' : ''}"><td>${s.name}${world.series[s.id]?.cycleId ? none : html` <span class="quiet">Not open yet</span>`}</td><td class="end">${toggle(on, followDecision(s.id, !on))}</td></tr>`; })}</tbody></table></section>
      ${offline}${version}
      <section><h2>Career</h2><p>Your career is saved after every step. ${link('saves', 'All careers, export and import')}</p></section>`,
  };
}
