import type { Role } from './career.ts';

export type Finance = 'easy' | 'medium' | 'hard';
export const presets: Record<Finance, { funds: number; sponsor: number }> = {
  easy: { funds: 400, sponsor: 100 },
  medium: { funds: 320, sponsor: 80 },
  hard: { funds: 240, sponsor: 60 },
};

// One design slot per winter. Manufacturing takes one or two rounds.
export const projects = {
  pace: { cost: 40, round: 2, pace: 1.002, wear: 1 },
  durability: { cost: 25, round: 1, pace: 1, wear: 0.95 },
};
export type WinterPlan = { job?: Role; project?: keyof typeof projects | 'none' };
const jobs: Role[] = ['factory', 'independent', 'manufacturer'];
const titles = ['Race engineer', 'Lead engineer', 'Technical director'];
const names = { 'bmw-works-racing': 'BMW Works', gipfel: 'Gipfel' };
type Team = keyof typeof names;
type Engineer = {
  id: string; name: string; team: Team;
  history: { year: number; title: string; skill: number }[];
};
export type Staff = {
  role: Role;
  employment: { year: number; role: Role }[];
  engineers: Engineer[];
  project: { team: Team; kind: keyof typeof projects } | null;
};

export function initialStaff(role: Role): Staff {
  if (role !== 'spectator' && !jobs.includes(role)) throw Error('Unknown job');
  const engineer = (id: string, name: string, team: Team): Engineer =>
    ({ id, name, team, history: [{ year: 1, title: titles[0], skill: 78 }] });
  return {
    role, employment: [{ year: 1, role }], project: null,
    engineers: [engineer('eng-weiss', 'Liv Weiss', 'bmw-works-racing'), engineer('eng-park', 'Min Park', 'gipfel')],
  };
}

export function appointments(staff: Staff): Role[] {
  return staff.role === 'spectator' ? ['spectator'] : [staff.role, ...jobs.filter(r => r !== staff.role)];
}

export function progressStaff(staff: Staff, year: number, plan: WinterPlan): Staff {
  if (year !== staff.employment.at(-1)!.year + 1) throw Error('Unexpected appointment year');
  if (!plan || Object.getPrototypeOf(plan) !== Object.prototype ||
      Object.keys(plan).some(key => key !== 'job' && key !== 'project')) throw Error('Invalid winter plan');
  if (staff.role === 'spectator' && Object.keys(plan).length) throw Error('Spectators delegate all decisions');
  const role = plan.job === undefined ? staff.role : plan.job;
  if (!appointments(staff).includes(role)) throw Error('No such job offer');
  const team = role === 'independent' ? 'gipfel' : 'bmw-works-racing';
  const kind = plan.project === undefined ? (year % 2 ? 'pace' : 'durability') : plan.project;
  if (kind !== 'pace' && kind !== 'durability' && kind !== 'none') throw Error('Invalid project');
  const engineers = staff.engineers.map(e => {
    const last = e.history.at(-1)!;
    const skill = Math.min(100, last.skill + (kind !== 'none' && e.team === team ? 2 : 1));
    const title = titles[skill >= 85 ? 2 : skill >= 79 ? 1 : 0];
    return { ...e, history: [...e.history, { year, title, skill }] };
  });
  return {
    role, employment: [...staff.employment, { year, role }], engineers,
    project: kind === 'none' ? null : { team, kind },
  };
}

export function projectFor(staff: Staff) {
  const p = staff.project;
  return p && { ...p, ...projects[p.kind] };
}

export function staffSummary(staff: Staff): string[] {
  const history = staff.employment.filter((e, i, all) => e.role !== all[i - 1]?.role);
  const lines = ['Appointments · ' + history.map(e => 'Y' + e.year + ' ' + e.role).join(' → ')];
  for (const e of staff.engineers) {
    const promotions = e.history.filter((h, i, all) => h.title !== all[i - 1]?.title);
    lines.push(e.name + ' · ' + names[e.team] + ' · ' +
      promotions.map(h => 'Y' + h.year + ' ' + h.title).join(' → ') + ' · Skill ' + e.history.at(-1)!.skill);
  }
  const p = projectFor(staff);
  if (p) lines.push(names[p.team] + ' · ' + p.cost + ' units · ' +
    (p.kind === 'pace' ? '+0.2% pace from Spa' : '5% less tyre wear from Fuji'));
  return lines;
}
