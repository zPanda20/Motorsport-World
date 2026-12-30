import type { Render } from '../page.ts';
import { home } from './home.ts';
import { calendar } from './calendar.ts';
import { race, result } from './race.ts';
import { standings } from './standings.ts';
import { team } from './team.ts';
import { person, people } from './people.ts';
import { news } from './news.ts';
import { season } from './season.ts';
import { budget, buy, cars, contracts, market, mine, sponsors } from './owner.ts';
import { crown } from './crown.ts';
import { settings } from './settings.ts';
import { orgOf } from '../owner.ts';
import { seatOf } from '../stage.ts';

/** The pages of one's own team wear that team's colours. */
const owned = (render: Render): Render => page => {
  const view = render(page), org = orgOf(page);
  return org ? { stage: { colours: org.colours, car: seatOf(page.world, org.id), logo: org.id, kicker: org.name }, ...view } : view;
};
/** Every page by the first part of its address. */
export const pages: Record<string, Render> = {
  home, calendar, race, result, standings, team: page => team(page), person, people, news, season, crown, settings,
  mine: owned(mine), contracts: owned(contracts), market: owned(market), sponsors: owned(sponsors), money: owned(budget), cars: owned(cars), buy: owned(buy),
};
/** The pages in the bar at the top. `also` are pages that belong under one of them. */
export const tabs: { id: string; name: string; also?: string[]; owner?: boolean }[] = [
  { id: 'home', name: 'Dashboard' },
  { id: 'calendar', name: 'Calendar', also: ['race', 'result'] },
  { id: 'standings', name: 'Standings', also: ['season'] },
  { id: 'mine', name: 'My team', owner: true, also: ['contracts', 'market', 'sponsors', 'money', 'cars', 'buy'] },
  { id: 'team', name: 'Teams' },
  { id: 'people', name: 'People', also: ['person'] },
  { id: 'news', name: 'News' },
  { id: 'crown', name: 'Triple Crown' },
  { id: 'settings', name: 'Settings' },
];
