import { readFileSync, writeFileSync } from 'node:fs';
import { pictured } from '../src/pictures';
import { teamsFrom } from '../src/teams';
import { NEW_TEAMS } from '../src/newTeams';
import { R500_TEAMS } from '../src/r500Teams';
import { SINGLE_TEAMS } from '../src/singleSeaterTeams';
const lib = JSON.parse(readFileSync(new URL('../liveries/liveries.json', import.meta.url), 'utf8'));
const rx = JSON.parse(readFileSync('/tmp/rx-garage/garage.json', 'utf8'));
for (const l of rx.liveries) l.picture = '/tmp/rx-garage/' + l.picture;
const classes = pictured(Array.isArray(lib) ? lib : lib.liveries);
const teams = teamsFrom(classes, [rx]);
writeFileSync('/tmp/pb/teams.json', JSON.stringify({ teams, newTeams: NEW_TEAMS, r500: R500_TEAMS, single: SINGLE_TEAMS, rxTeams: rx.teams, rxCars: rx.cars.map((c: any) => ({ id: c.id, make: c.make, name: c.name })),
  classes: classes.map(c => ({ id: c.id, name: c.name, makes: c.makes.map(m => ({ id: m.id, name: m.name, badge: m.badge, teams: m.teams.map(t => t.name) })) })) }));
console.log(teams.length, 'teams');
