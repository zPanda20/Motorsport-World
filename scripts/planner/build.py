# Builds the planner's data: public/planner/data.json and its pictures (logos, one small picture of every painted car).
# Needs: livery-garage with `npm run pictures` drawn, RallyX's `scripts/garage.ts /tmp/rx-garage`, and
# `npx tsx scripts/_dump.ts` there (a copy of dump.ts) for /tmp/pb/teams.json. See README.md in this folder.
#   python3 scripts/planner/build.py
import json, os, re, sys, collections
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
MW = os.path.abspath(HERE + '../..') + '/'
R = os.environ.get('REPOS', '/home/user/')
G = R + 'livery-garage/'
OUT = MW + 'public/planner/'
os.makedirs(OUT + 'img/car', exist_ok=True); os.makedirs(OUT + 'img/logo', exist_ok=True)

D = json.load(open('/tmp/pb/teams.json'))
for c in D['classes']:
    for mk in c['makes']:
        if mk['name'].startswith('Viper'): mk['name'] = 'Dodge ' + mk['name']
ERAS = [['early-90s', 'Early 90s', 1990], ['late-90s', 'Late 90s', 1995], ['early-00s', 'Early 2000s', 2000], ['late-00s', 'Late 2000s', 2005],
        ['early-10s', 'Early 2010s', 2010], ['late-10s', 'Late 2010s', 2015], ['early-20s', 'Early 2020s', 2020], ['late-20s', 'Late 2020s', 2025]]
EI = {'early-90s': 0, 'late-90s': 1, 'early-2000s': 2, 'late-2000s': 3, 'early-2010s': 4, 'late-2010s': 5, 'early-2020s': 6, 'late-2020s': 7}
REG = {'europe': 'Europe', 'americas': 'Americas', 'asia-pacific': 'Africa, Asia and Pacific'}
RSHORT = {'europe': 'Europe', 'americas': 'Americas', 'asia-pacific': 'Africa/Asia/Pacific'}

# ---- the garage's ids for teams that the games call something else
src = open('/mnt/project-files/team-notebook/source/build.py').read() if os.path.exists('/mnt/project-files/team-notebook/source/build.py') else ''
m = re.search(r"back=(\{.*?\})", src)
BACK = eval(m.group(1)) if m else {}
BACK.update({'marc-vds-racing-team': 'marc-vds', 'flying-lizard-motorsports': 'flying-lizard'})
FWD = {v: k for k, v in BACK.items()}
FWD.update({'marc-vds': 'marc-vds-racing-team', 'flying-lizard': 'flying-lizard-motorsports', 'mercedes-motorsport': 'mercedes-factory-motorsports'})
gid = lambda i: FWD.get(i, i)

# ---- which era a model belongs to
LMP1_EARLY = {'audi-r18', 'porsche-919', 'toyota-ts030', 'nissan-gt-r-lm', 'peugeot-908', 'cadillac-lmp-12', 'acura-arx-lm', 'lola-b10', 'insurgent-r-one'}
GTE_EARLY = {'ferrari-458', 'corvette-c6r', 'porsche-997', 'ford-gt-early', 'aston-martin-v8', 'bmw-m3'}
GT3_ERA = {**{k: 4 for k in ['porsche-997-gt3', 'ferrari-458-gt3', 'mclaren-12c-gt3', 'lamborghini-gallardo-gt3', 'audi-r8-gt3', 'mercedes-sls', 'bmw-z4', 'jaguar-xkr', 'nissan-gtr-gt3', 'aston-martin-v12-gt3', 'bentley-continental']},
           **{k: 5 for k in ['porsche-991-gt3', 'cadillac-ats-v-gt3', 'nissan-gtr-nismo-gt3', 'mercedes-amg-gt3', 'lamborghini-huracan-gt3', 'audi-r8-2015-gt3', 'emil-frey-jaguar', 'honda-nsx', 'acura-nsx']},
           'aston-martin-vantage': 6}
def eras_of(cls, model):
    if cls in ('single-seater', 'r500'):
        e = EI.get(re.sub(r'-(road|oval|fin)$', '', model)); return [e] if e is not None else []
    if cls in ('lmp900', 'gt1', 'stock-car'): return [2, 3]
    if cls == 'lmp1': return [4] if model in LMP1_EARLY else [5]
    if cls == 'gte': return [4] if model in GTE_EARLY else [5]
    if cls == 'gt3': return [GT3_ERA[model]] if model in GT3_ERA else []
    if cls == 'class-1': return [6, 7]
    if cls in ('voltx', 'rallyx'): return [4, 5, 6, 7]
    return []
MAKE_OF_MODEL = {}
for c in D['classes']:
    for mk in c['makes']: MAKE_OF_MODEL[mk['id']] = mk['name']
RXCAR = {c['id']: c for c in D['rxCars']}
def make_of(cls, model):
    if cls == 'rallyx': return (RXCAR.get(model) or {}).get('make') or ''
    if cls in ('single-seater', 'r500', 'voltx'): return ''
    n = MAKE_OF_MODEL.get(cls + '-' + model, '')
    return n

# ---- pictures
def thumb(path, name, w=300, h=170):
    o = OUT + 'img/car/' + name + '.webp'
    if not os.path.exists(o):
        im = Image.open(path).convert('RGBA'); b = im.getbbox()
        if b: im = im.crop(b)
        im.thumbnail((w, h)); im.save(o, 'WEBP', quality=68, method=6)
    return 'img/car/' + name + '.webp'
FAC = dict(re.findall(r"'([\w-]+)': '([\w-]+)'", open(G + 'src/logos.ts').read()))
missing = []
def logo(i):
    for ext in ('png', 'jpg', 'gif'):
        p = HERE + f'logos/{i}.{ext}'
        if os.path.exists(p):
            o = OUT + f'img/logo/{i}.png'
            if not os.path.exists(o):
                im = Image.open(p).convert('RGBA')
                if i == 'super-aguri': im = im.crop((0, 0, im.width, int(im.height * .84)))   # without the "Formula 1" line (Luke)
                im.thumbnail((240, 150)); im.save(o, optimize=True)
            return f'img/logo/{i}.png'
    for ext, p in (('webp', G + f'assets/logos/{i}-on-dark.webp'), ('webp', G + f'assets/logos/{i}-on-light.webp')):
        if os.path.exists(p):
            o = OUT + f'img/logo/{i}.png'
            if not os.path.exists(o):
                im = Image.open(p).convert('RGBA'); b = im.getbbox(); im = im.crop(b) if b else im; im.thumbnail((240, 150)); im.save(o, optimize=True)
            return f'img/logo/{i}.png'
    if i in FAC:
        p = G + f'assets/class-1/badges/{FAC[i]}.png'
        if os.path.exists(p):
            o = OUT + f'img/logo/{i}.png'
            if not os.path.exists(o):
                im = Image.open(p).convert('RGBA'); im.thumbnail((150, 150)); im.save(o, optimize=True)
            return f'img/logo/{i}.png'
    for g in ('RallyX-manager', 'parc-ferme'):
        for k in (BACK.get(i, i), i):
            for tone in ('on-dark', 'on-light'):
                q = R + f'{g}/liveries/logos/{k}-{tone}.svg'
                if os.path.exists(q):
                    o = OUT + f'img/logo/{i}.svg'
                    if not os.path.exists(o): open(o, 'wb').write(open(q, 'rb').read())
                    return f'img/logo/{i}.svg'
    missing.append('logo ' + i); return ''

# ---- the notebook's words (Claude's suggestions) and Luke's decisions
ID = {}
for l in open(HERE + 'ideas.txt', encoding='utf8'):
    f = l.rstrip('\n').split('|'); ID[f[0]] = f[1:]
PLANS = json.load(open(HERE + 'plans.json', encoding='utf8'))
LUKE = collections.defaultdict(list)
for l in open(HERE + 'luke.txt', encoding='utf8'):
    if l.strip() and not l.startswith('#'):
        f = l.rstrip('\n').split('|'); LUKE[f[0]].append(f[1:])
BYT = collections.defaultdict(list)
for kind, rows in LUKE.items():
    for f in rows: BYT[f[0]].append([kind] + f[1:])
OLD = ('wish', 'note', 'cut', 'runby', 'fold', 'name', 'owner')
RXN = json.load(open('/mnt/project-files/team-notebook/source/rallyx.json'))

# ---- what the alpha knows: homes, colours, the 2000 grid, RallyX regions and budgets, rivals
ALPHA = {}
for mm in re.finditer(r"\['([\w-]+)', '([^']+)', '(\w+)', '(eu|am|ap)', '(\w+)', '(#\w+)', '(#\w+)', (\d+), \[([^\]]*)\](?:, '([\w-]+)')?\]", open(MW + 'src/universe/data/teams.ts', encoding='utf8').read()):
    i, name, short, reg, country, c1, c2, rep, ent, fac = mm.groups()
    ALPHA[gid(i)] = dict(region={'eu': 'europe', 'am': 'americas', 'ap': 'asia-pacific'}[reg], country=country, colours=[c1, c2], entries=re.findall(r"'([^']+)'", ent), factory=fac)
seed = open(MW + 'src/series/rallyx/seed.ts', encoding='utf8').read()
RXHOME = dict(re.findall(r"'([\w-]+)': '([\w-]+)'", re.search(r'const HOME[^{]*\{(.*?)\};', seed, re.S).group(1)))
RICH = re.search(r"const RICH = '([^']+)'", seed).group(1).split(); POOR = re.search(r"const POOR = '([^']+)'", seed).group(1).split()
RIV = collections.defaultdict(list)
for a, b in re.findall(r"\['([\w-]+)', '([\w-]+)'", open(MW + 'src/universe/data/stories.ts', encoding='utf8').read().split('export const familyNames')[0]):
    RIV[gid(a)].append(gid(b)); RIV[gid(b)].append(gid(a))
RXREG = {'Europe': 'europe', 'Americas': 'americas'}

# ---- grids
def era(cls, cap, per, built, key='', who='me', makes=None, frm=None, rule=''):
    return dict(cls=cls, cap=cap, per=per, built=built, key=key, who=who, makes=makes or [], **({'from': frm} if frm else {}), **({'rule': rule} if rule else {}))
mk_cls = lambda cid, pick=lambda m: True: [m['name'] for c in D['classes'] if c['id'] == cid for m in c['makes'] if pick(m['id'][len(cid) + 1:])]
LMP900 = mk_cls('lmp900'); GT1 = mk_cls('gt1'); C1 = mk_cls('class-1'); STOCK = mk_cls('stock-car')
LMP1E = mk_cls('lmp1', lambda m: m in LMP1_EARLY); LMP1L = mk_cls('lmp1', lambda m: m not in LMP1_EARLY)
GTEE = mk_cls('gte', lambda m: m in GTE_EARLY); GTEL = mk_cls('gte', lambda m: m not in GTE_EARLY)
GT3M = [mk_cls('gt3', lambda m, e=e: GT3_ERA.get(m) == e) for e in (4, 5, 6)]
HYP_E = ['Mercedes', 'BMW', 'Porsche', 'Koenigsegg', 'McLaren', 'Jaguar', 'Lamborghini', 'Mazda', 'Aston Martin', 'Peugeot', 'Bugatti', 'Ferrari', 'Audi']
HYP_L = ['Mercedes', 'Koenigsegg', 'Ford', 'Porsche', 'Audi', 'Jaguar', 'Ferrari', 'Toyota', 'BMW', 'Nissan', 'Acura', 'Cadillac', 'BYD']
RXMAKES = sorted({c['make'] for c in D['rxCars'] if c.get('make')})
VXMAKES = ['Renault', 'Audi', 'Jaguar', 'DS', 'Mahindra', 'NIO', 'Venturi', 'BMW', 'Dragon', 'Arclight', 'Lynk & Co', 'BYD', 'Porsche', 'Nissan', 'Mercedes', 'Maserati', 'Lotus']
ENGINES = ['Mercedes', 'Ford', 'Toyota', 'Honda', 'BMW', 'Renault', 'Peugeot', 'Ferrari', 'Audi', 'McLaren']
R5ENG = ['Honda', 'Chevrolet', 'Toyota']
GRIDS = []
def grid(i, name, short, group, family, region, eras, note='', guest=False):
    GRIDS.append(dict(id=i, name=name, short=short, group=group, family=family, region=region, eras=eras, note=note, **({'guest': True} if guest else {})))
N = None
grid('gp1', 'GP1', 'GP1', 'Single seaters', 'gp1', '', [era('GP1', 24, 2, 'yes', 'single-seater', 'you', ENGINES, rule='Never more than 12 teams. Factory teams come and go. Makes listed are engines.') for _ in range(8)],
     'Every team builds its own car on the era\'s shape. 24 cars is your decision.')
grid('r500', 'R500, full season', 'R500', 'Single seaters', 'r500', 'americas',
     [era('R500', 26, 2, 'no' if e < 2 else 'yes', 'r500', 'you', R5ENG, rule='One car for all, with road and oval kits.') for e in range(8)], 'Up to 26 cars for the full season is your decision. No 90s car is built yet.')
grid('indy500', 'Indy 500, extra entries', 'Indy 500', 'Single seaters', 'r500', 'americas',
     [era('R500', 9, 1, 'no' if e < 2 else 'yes', 'r500', 'you', R5ENG, rule='One-off entries on top of the full-season cars: 33 start, at least 35 try to qualify.') for e in range(8)],
     'Places for teams that only come to the Indy 500.', guest=True)
grid('gp2', 'GP2', 'GP2', 'Single seaters', 'gp2', '', [N, N, N] + [era('GP2', 26, 2, 'yes' if e < 5 else 'no', 'gp2', 'game', rule='One chassis for all.') for e in range(3, 8)], 'Starts in the late 2000s.')
grid('gp3', 'GP3', 'GP3', 'Single seaters', 'gp3', '', [N] * 5 + [era('GP3', 24, 2, 'no', 'gp3', 'me', rule='One chassis for all.') for _ in range(3)], 'Starts in the late 2010s. 24 cars is my suggestion.')
PRO = lambda world: [era('Group C / GTP', 20 if world else 6, 1, 'no'), era('LM GT1', 20 if world else 6, 1, 'no', makes=['Porsche', 'Mercedes', 'McLaren']),
    era('LMP900', 20 if world else 6, 1, 'yes', 'lmp900', 'game', LMP900), era('LMP900', 20 if world else 6, 1, 'yes', 'lmp900', 'game', LMP900),
    era('LMP1', 20 if world else 4, 1, 'yes', 'lmp1', 'you' if world else 'me', LMP1E, rule='World: 7 makes with 2 cars and 6 independents with 1. Factories are locked in.' if world else 'About 4 independent LMP1s in each region.'),
    era('LMP1', 20 if world else 4, 1, 'yes', 'lmp1', 'you' if world else 'me', LMP1L, rule='World: 7 makes with 2 cars and 6 independents with 1. Factories are locked in.' if world else 'About 4 independent LMP1s in each region.'),
    era('Hypercar (early)', 20 if world else 4, 1, 'no', 'hypercar', 'me', HYP_E, rule='After Sean Bull\'s concepts: the tall fin cars.'),
    era('Hypercar (late)', 20 if world else 4, 1, 'no', 'hypercar', 'me', HYP_L, rule='The low road car shapes.')]
GTC = lambda world: [era('GTS / GT2', 20 if world else 18, 1 if world else 2, 'no'), era('GTS / GT2', 20 if world else 18, 1 if world else 2, 'no'),
    era('GT1', 20 if world else 18, 1 if world else 2, 'yes', 'gt1', 'game', GT1), era('GT1', 20 if world else 18, 1 if world else 2, 'yes', 'gt1', 'game', GT1),
    era('GTE', 20, 1 if world else 2, 'yes', 'gte', 'you' if world else 'me', GTEE, rule='World: 6 makes with 2 cars and 8 independents with 1.' if world else ''),
    era('GTE', 20, 1 if world else 2, 'yes', 'gte', 'you' if world else 'me', GTEL, rule='World: 6 makes with 2 cars and 8 independents with 1.' if world else ''),
    era('GT3 (in endurance)', 20, 1 if world else 2, 'some', 'gt3', 'me', GT3M[2]), era('GT3 (in endurance)', 20, 1 if world else 2, 'no', 'gt3', 'me', [])]
grid('end-world-proto', 'World Endurance, prototypes', 'WEC proto', 'Endurance', 'proto', '', PRO(True), 'Factories bring a third car to Le Mans: 53 cars there.')
grid('end-world-gt', 'World Endurance, GT class', 'WEC GT', 'Endurance', 'gtcls', '', GTC(True))
for r in REG:
    grid(f'end-{r}-proto', f'{RSHORT[r]} Endurance, prototypes', f'{RSHORT[r][:3]} proto', 'Endurance', 'proto', r, PRO(False))
    grid(f'end-{r}-gt', f'{RSHORT[r]} Endurance, GT class', f'{RSHORT[r][:3]} GT', 'Endurance', 'gtcls', r, GTC(False))
G3 = lambda cap: [N] * 4 + [era('GT3', cap, 2, 'yes', 'gt3', 'you', GT3M[0], rule='No factory teams. Two cars per team.'), era('GT3', cap, 2, 'yes', 'gt3', 'you', GT3M[1], rule='No factory teams. Two cars per team.'),
    era('GT3', cap, 2, 'some', 'gt3', 'you', GT3M[2], rule='No factory teams. Two cars per team.'), era('GT3', cap, 2, 'no', 'gt3', 'you', [], rule='No factory teams. Two cars per team.')]
grid('gt3-world', 'GT3 World Championship', 'GT3 World', 'GT3', 'gt3', '', G3(36))
for r in REG: grid(f'gt3-{r}', f'GT3 {RSHORT[r]}', f'GT3 {RSHORT[r][:3]}', 'GT3', 'gt3', r, G3(30))
C1L = [era('C1', 24, 2, 'yes', 'class-1', 'me', C1, rule='C1 starts around 2018 to 2022: the exact year is open. 2020 here.'), era('C1', 24, 2, 'yes', 'class-1', 'me', C1)]
C1NOTE = 'Sizes are my suggestion: 12 teams of two in the world, 12 in each region. Region champions go up, the bottom three go down. Every team with painted C1 cars starts in its home region: move the ones you want in the World Championship up.'
grid('c1-world', 'C1 World Championship', 'C1 World', 'Touring cars', 'c1', '', [N] * 6 + C1L, C1NOTE + ' Starts with C1.')
DTM = lambda c: era(c, 24, 2, 'no', rule='DTM does not end: it becomes the European region of C1.')
grid('c1-europe', 'DTM, then C1 Europe', 'DTM / C1 Eur', 'Touring cars', 'c1', 'europe', [DTM('DTM: Group A / Class 1'), DTM('DTM: Class 1'), DTM('DTM: early silhouette'), DTM('DTM: early silhouette'), DTM('DTM'), DTM('DTM')] + C1L,
    'You decided: DTM grows into the European region of C1. Teams, history and champions carry on. 24 cars before C1 is my suggestion.')
grid('c1-americas', 'C1 Americas', 'C1 Ame', 'Touring cars', 'c1', 'americas', [N] * 6 + C1L, 'What this region grows out of is open. My suggestion: a new series that starts with C1.')
G500 = lambda c, makes: era(c, 15, 1, 'no', '', 'you', makes, rule='One GT500 car per team, two drivers share it. Nissan, Toyota and Honda each back 4 to 6 rival teams. One more Nissan place is open, where Xanavi was.')
grid('c1-asia-pacific', 'Super GT GT500, then C1 Africa/Asia/Pacific', 'GT500 / C1 Afr', 'Touring cars', 'c1', 'asia-pacific',
    [dict(G500('Super GT GT500', ['Nissan Skyline GT-R', 'Honda NSX', 'Toyota Supra']), **{'from': 1993}), G500('Super GT GT500', ['Nissan Skyline GT-R', 'Honda NSX', 'Toyota Supra']),
     G500('Super GT GT500', ['Nissan Skyline GT-R', 'Nissan 350Z', 'Honda NSX', 'Toyota Supra']), G500('Super GT GT500', ['Nissan 350Z', 'Nissan GT-R', 'Honda NSX', 'Toyota']),
     G500('Super GT GT500', ['Nissan GT-R', 'Honda HSV-010', 'Honda NSX', 'Toyota']), G500('Super GT GT500', ['Nissan GT-R', 'Honda NSX', 'Toyota'])] + C1L,
    'You decided: Super GT grows into the Africa, Asia and Pacific region of C1. About 15 GT500 cars, one per team. GT300 is its second class, a grid of its own here. The start in 1993 is my choice.')
G300 = lambda makes, rule='': era('Super GT GT300', 20, 1, 'no', '', 'me', makes, rule='The second class of Super GT. One car per team; a GT500 team may add one GT300 car. 20 cars is my suggestion.' + rule)
grid('sgt-gt300', 'Super GT, GT300 class', 'GT300', 'Touring cars', 'gt300', 'asia-pacific',
    [dict(G300(['Toyota Celica', 'Mazda RX-7', 'Nissan Silvia']), **{'from': 1993}), G300(['Toyota Celica', 'Mazda RX-7', 'Nissan Silvia']), G300(['Nissan 350Z', 'Mazda RX-7', 'Nissan Silvia']), G300(['Nissan 350Z', 'Mazda RX-7']),
     G300(GT3M[0], ' GT3 cars race here from the 2010s.'), G300(GT3M[1], ' GT3 cars race here.'), G300(GT3M[2], ' GT3 cars race here.'), G300([], ' GT3 cars race here.')],
    'Whether GT300 stays beside C1 in the 2020s is open: it does here.')
GEN = ['Gen 3', 'Gen 3', 'Gen 4', 'Gen 4', 'Gen 5 (Car of Tomorrow)', 'Gen 6', 'Gen 6', 'Gen 7']
grid('stock', 'Stock Car Cup', 'Stock Cup', 'Stock cars', 'stock', 'americas', [era(GEN[e], 40, 2, 'yes' if e in (2, 3) else 'no', 'stock-car' if e in (2, 3) else '', 'you', STOCK if e in (2, 3) else [], rule='No factory teams. Two cars per team.') for e in range(8)])
grid('stock2', 'Stock Car second tier', 'Stock 2', 'Stock cars', 'stock2', 'americas', [era('Second tier', 34, 2, 'no', '', 'game') for _ in range(8)])
grid('trucks', 'Truck Series', 'Trucks', 'Stock cars', 'trucks', 'americas', [N] + [era('Trucks', 30, 2, 'no', '', 'game') for _ in range(7)], 'Starts in the late 90s.')
grid('gt4', 'GT4', 'GT4', 'GT3', 'gt4', '', [N] * 3 + [era('GT4', 24, 2, 'no', '', 'game', rule='One model per make, no evos.') for _ in range(5)], 'Starts in the late 2000s.')
for r in REG:
    grid(f'rallyx-{r}', f'RallyX {RSHORT[r]}', f'RX {RSHORT[r][:3]}', 'RallyX', 'rallyx', r, [N] * 4 + [era('RallyX', 96, 4, 'yes', 'rallyx', 'you', RXMAKES, frm=2012 if e == 4 else None, rule='24 teams of four cars. The World Championship is for the best 24 drivers of each region.') for e in range(4, 8)], 'Starts in 2012.')
grid('voltx', 'VoltX', 'VoltX', 'VoltX', 'voltx', '', [N] * 4 + [era('VoltX', 24, 2, 'yes', 'voltx', 'you', VXMAKES, frm=2012 if e == 4 else None, rule='12 teams of two. One team for each make.') for e in range(4, 8)], 'Starts in 2012.')
GID = {g['id']: g for g in GRIDS}

grid('rz', 'Rising Zero (RZ)', 'RZ', 'Single seaters', 'rz', 'asia-pacific', [era('Rising Zero', 20, 2, 'no', '', 'me', rule='Asia\'s top single seater series, beside GP1 and R500. One car for all: low, fat, short, with a partly exposed engine. From the early 90s and 20 cars are my suggestions.') for _ in range(8)],
    'You named it Rising Zero, RZ for short. Mugen, Impul and Super Aguri are the teams talked about so far.')
CUP = lambda c, frm=None: era(c, 26, 1, 'no', '', 'you', rule='Single make, below GT4. No teams: the series picks 26 young drivers of 15 to 17 and runs identical cars, one livery in 26 colour schemes. The champion gets a GT4 seat.', frm=frm)
grid('junior-cup', 'Junior cup, single make', 'Junior cup', 'GT3', 'cup', '', [N] * 3 + [CUP('VW Polo Cup'), CUP('VW Scirocco R-Cup'), CUP('Audi TT Cup'), CUP('Audi TT Cup, then Porsche Mission R'), CUP('Porsche Mission R')],
    'Polo, Scirocco, Audi TT, then the Porsche Mission R from about 2022. Nothing to fill here: it has no team entries.')
GRIDS[-1]['drivers'] = True
# ---- teams
teams = {}
KEYMAP = {'single-seater': 'single-seater', 'r500': 'r500'}
def home_of(t):
    i = t['id']; a = ALPHA.get(i); rx = BACK.get(i, i)
    if a: return a['region'], 'game'
    if rx in RXHOME: return RXHOME[rx], 'game'
    n = RXN.get(rx)
    if n and any(s['id'] == 'rallyx' for s in t['series']): return RXREG.get(n['region'], 'asia-pacific'), 'game'
    k = ID.get(i)
    if k and k[1] != '-':
        h = k[1]; return ('europe' if h.startswith('Europe') else 'americas' if h.startswith('Americas') else 'asia-pacific'), 'me'
    return '', ''
for t in D['teams']:
    i = t['id']; k = ID.get(i); liv = []; seen = set()
    for s in t['series']:
        for c in s['cars']:
            cls = s['id']; model = c['model']
            if cls == 'single-seater' and model.endswith('-fin'): continue
            if cls == 'r500' and model.endswith('-oval') and 'indy' not in c.get('key', ''): continue
            p = c.get('picture') or (G + 'assets/pictures/' + c['key'] + '-front.webp')
            if not os.path.exists(p): missing.append(p); continue
            name = re.sub(r'\W+', '_', (cls + '_' + (c.get('key') or os.path.basename(p)).split('/')[-1]).replace('.webp', ''))
            liv.append(dict(k=cls, e=eras_of(cls, model), m=make_of(cls, model), n=c['name'], i=thumb(p, name), no=c['number'].get('value', '')))
    home, hw = home_of(t); rx = BACK.get(i, i); inrx = any(s['id'] == 'rallyx' for s in t['series'])
    money = ('rich' if rx in RICH else 'poor' if rx in POOR else 'middle') if inrx else ''
    a = ALPHA.get(i, {})
    cols = a.get('colours') or next(([c['paint'], c['paint2']] for s in t['series'] for c in s['cars']), ['#888888', '#222222'])
    plans = [dict(w=w, f=f.split(','), t=x) for kind, *rest in BYT[i] if kind == 'wish' for f, w, x in [rest]]
    if not any(b[0] in OLD for b in BYT[i]):
        plans += [dict(w='you' if s == 'A' else 'open', f=[], t=x) for s, x in PLANS.get(i, [])]
        if k: plans += [dict(w='me', f=[], t=x.strip()) for x in k[6].split(';;') if x.strip()]
    else:
        have = ' '.join(p['t'] for p in plans).lower()
        plans += [dict(w='open', f=[], t=x) for s, x in PLANS.get(i, []) if s == 'O']
    plans += [dict(w=w, f=f.split(','), t=x) for kind, *rest in BYT[i] if kind == 'wish+' for f, w, x in [rest]]
    teams[i] = dict(id=i, name=t['name'].split(' / ')[0], logo=logo(i), col=cols, home=home, homeWho=hw, country=a.get('country', ''),
        kind=k[0] if k else '', size=int(k[2]) if k else 3, quality=int(k[3]) if k else 3, char=k[4] if k else '', makers=k[5] if k else '', also=k[7] if k else '',
        budget={'rich': 'big', 'poor': 'small', 'middle': 'middle'}.get(money, ''), rival=(RIV.get(i) or [''])[0], owner='', liv=liv, plans=plans,
        notes=[x[0] for kind, *x in BYT[i] if kind in ('note', 'note+')], factory=a.get('factory') or (FAC.get(i, '') if (k and k[0].startswith('Factory')) else ''))
# new teams with a logo and no car yet, and the notebook's teams without a livery
for n in D['newTeams']:
    if n['id'] not in teams:
        teams[n['id']] = dict(id=n['id'], name=n['name'], logo=logo(n['id']), col=['#888888', '#222222'], home='', homeWho='', country='', kind='New team, no car yet', size=3, quality=3, char='', makers='', also='',
            budget='', rival='', owner='', liv=[], plans=[dict(w=w, f=f.split(','), t=x) for kind, *rest in BYT[n['id']] if kind == 'wish' for f, w, x in [rest]], notes=[], factory='')
for f in LUKE.get('team', []):
    i, name, home, country, c1, c2, kind = f
    teams[i] = dict(id=i, name=name, logo=logo(i), col=[c1, c2], home=home, homeWho='me', country=country, kind=kind, size=2, quality=3, char='', makers='', also='',
        budget='', rival='', owner='', liv=[], plans=[dict(w=w, f=ff.split(','), t=x) for kind2, *rest in BYT[i] if kind2 == 'wish+' for ff, w, x in [rest]], notes=[x[0] for kind2, *x in BYT[i] if kind2 == 'note+'], factory='')
for l in open(HERE + 'extra.txt', encoding='utf8'):
    f = l.rstrip('\n').split('|')
    if len(f) < 10: continue
    i = re.sub(r'\W+', '-', f[0].lower()).strip('-'); i = {'ds': 'ds-voltx', 'mahindra': 'mahindra-voltx', 'venturi': 'venturi-voltx', 'arclight': 'arclight-voltx', 'norrsken': 'lynk-co-voltx', 'cobre': 'cobre-voltx'}.get(i, i)
    if i == 'cobre-voltx': continue
    name = {'lynk-co-voltx': 'Lynk & Co (VoltX)', 'ds-voltx': 'DS (VoltX)', 'mahindra-voltx': 'Mahindra (VoltX)', 'venturi-voltx': 'Venturi (VoltX)', 'arclight-voltx': 'Arclight (VoltX)'}.get(i, f[0])
    teams[i] = dict(id=i, name=name, logo='', col=[f[3], f[4]], home='', homeWho='', country='', kind=f[5] + (', in the old C1 season, no livery' if 'Class 1' in f[1] else ', no livery yet'), size=int(f[6]), quality=int(f[7]), char=f[1], makers=f[8], also=f[9],
        budget='', rival='', owner='', liv=[], plans=[], notes=['You replaced the invented make Norrsken with Lynk & Co'] if i == 'lynk-co-voltx' else [], factory='')
# Trident takes over the painted GT3 Vantages as Aston Martin's lead customer (Luke).
teams['trident-racing']['liv'] += [l for l in teams['aston-martin-amr']['liv'] if l['k'] == 'gt3']
for kind, rows in [(k, v) for k, v in list(LUKE.items()) if k in ('cut', 'runby', 'fold', 'name', 'owner')]:
    for f in rows:
        t = teams[f[0]]
        if kind == 'cut': t['status'] = 'cut'; t['notes'].insert(0, f[1])
        if kind == 'runby': t['runBy'] = f[1]; t['shown'] = f[2]; t['notes'].insert(0, 'You decided: ' + f[2])
        if kind == 'fold': t['into'] = f[1]
        if kind == 'name': t['was'] = t['name']; t['name'] = f[1]
        if kind == 'owner': t['owner'] = f[1]

for f in LUKE.get('sponsor', []):
    teams[f[0]].setdefault('sponsors', []).append(dict(n=f[1], l=f[2], t=f[3]))
# ---- seats the planner starts with
entries = []; eid = set()
def seat(team, g, frm, to, cars, level, make, who):
    if team not in teams or teams[team].get('status') == 'cut': return
    k = f'{team}:{g}:{frm}'
    if k in eid: return
    eid.add(k); entries.append(dict(id=k, team=team, grid=g, **{'from': frm}, to=to, cars=cars, level=level, make=make, who=who))
MK = lambda s: {'bmw': 'BMW', 'nio': 'NIO', 'mg': 'MG', 'byd': 'BYD', 'ds': 'DS'}.get(s, s.replace('-', ' ').title())
has = lambda t, k: any(l['k'] == k for l in teams[t]['liv'])
for i, a in ALPHA.items():
    for line in a['entries']:
        s, cls, make, cars, *f = line.split()
        lvl = 'works' if f else 'full'
        if s.startswith('endurance-'):
            r = s[10:]; g = ('end-world-' if r == 'world' else f'end-{r}-') + ('proto' if cls == 'lmp900' else 'gt')
            seat(i, g, 2000, 2009, int(cars), lvl, MK(make), 'game')
        elif s == 'stock': seat(i, 'stock', 2000, 2009, int(cars), lvl, MK(make), 'game')
        elif s == 'gp1' and has(i, 'single-seater'): seat(i, 'gp1', 1990, 2029, 2, lvl, '', 'paint')
        elif s == 'r500' and has(i, 'r500'): seat(i, 'r500', 2000, 2029, 2, lvl, '', 'paint')
for i, t in teams.items():
    fac = t['kind'].startswith('Factory') or bool(ALPHA.get(i, {}).get('factory'))
    home = t['home'] or 'europe'
    by = collections.defaultdict(list)
    for l in t['liv']: by[l['k']].append(l)
    if 'single-seater' in by: seat(i, 'gp1', 1990, 2029, 2, 'full', '', 'paint')
    if 'r500' in by: seat(i, 'r500', 2000, 2029, 2, 'full', '', 'paint')
    for k, g in (('lmp900', 'proto'), ('gt1', 'gt')):
        if k in by and not any(e['team'] == i and e['grid'].endswith(g) and e['from'] == 2000 for e in entries):
            seat(i, 'end-world-' + g, 2000, 2009, 2 if fac else 1, 'works' if fac else 'full', by[k][0]['m'], 'paint')
    for k, g in (('lmp1', 'end-world-proto'), ('gte', 'end-world-gt')):
        for e in (4, 5):
            ls = [l for l in by.get(k, []) if e in l['e']]
            if ls: seat(i, g, 2010 if e == 4 else 2015, 2014 if e == 4 else 2019, 2, 'works', ls[0]['m'], 'paint')
    for e in (4, 5, 6):
        ls = [l for l in by.get('gt3', []) if e in l['e']]
        if ls:
            who = 'trident-racing' if i == 'aston-martin-amr' else i
            seat(who, 'gt3-' + (teams[who]['home'] or 'europe'), 1990 + 5 * e, 1994 + 5 * e, 2, 'full', ls[0]['m'], 'paint')
    if 'class-1' in by: seat(i, 'c1-' + home, 2020, 2029, 2, 'works' if fac else 'full', by['class-1'][0]['m'], 'paint')
    if 'stock-car' in by: seat(i, 'stock', 2000, 2009, 2, 'full', by['stock-car'][0]['m'], 'paint')
    if 'voltx' in by: seat(i, 'voltx', 2012, 2029, 2, 'works', {'jaguar-racing': 'Jaguar', 'nio-racing': 'NIO', 'renault-racing': 'Renault', 'audi-sport': 'Audi', 'bmw-works-racing': 'BMW'}.get(i, 'Dragon'), 'paint')
    if 'rallyx' in by: seat(i, 'rallyx-' + (RXHOME.get(BACK.get(i, i)) or RXREG.get((RXN.get(BACK.get(i, i)) or {}).get('region'), 'asia-pacific')), 2012, 2029, 4, 'full', by['rallyx'][0]['m'], 'game')
for i, mk in (('ds-voltx', 'DS'), ('mahindra-voltx', 'Mahindra'), ('venturi-voltx', 'Venturi'), ('arclight-voltx', 'Arclight'), ('lynk-co-voltx', 'Lynk & Co')): seat(i, 'voltx', 2012, 2029, 2, 'works', mk, 'game')
seat('copperline-racing', 'voltx', 2012, 2029, 2, 'full', '', 'you')

for f in LUKE.get('seat', []):
    seat(f[0], f[1], int(f[2]), int(f[3]), int(f[4]), f[5], f[6], f[7])
import datetime
data = dict(v=2, built=os.environ.get('BUILT') or datetime.date.today().isoformat(), eras=ERAS, regions=REG, grids=GRIDS, teams=sorted(teams.values(), key=lambda t: t['name'].lower()), entries=entries)
json.dump(data, open(OUT + 'data.json', 'w'), ensure_ascii=False, separators=(',', ':'))
size = lambda d: sum(os.path.getsize(os.path.join(p, f)) for p, _, fs in os.walk(d) for f in fs)
print(len(teams), 'teams,', len(entries), 'seats,', sum(len(t['liv']) for t in teams.values()), 'pictures,', round(size(OUT + 'img') / 1e6, 1), 'MB of pictures,', round(os.path.getsize(OUT + 'data.json') / 1e3), 'kB of data')
print(len(missing), 'missing:', missing[:12])
c = collections.Counter()
for e in entries: c[e['grid']] += e['cars']
print(dict(c))

# ---- the list of files for the offline copy, and the service worker that keeps it
import hashlib
files = sorted(os.path.relpath(os.path.join(p, f), OUT).replace('\\', '/') for p, _, fs in os.walk(OUT) for f in fs if f not in ('files.json', 'sw.js'))
hsh = hashlib.sha256()
for f in files: hsh.update(f.encode()); hsh.update(open(OUT + f, 'rb').read())
ver = hsh.hexdigest()[:10]
json.dump(dict(v=ver, files=files), open(OUT + 'files.json', 'w'), separators=(',', ':'))
open(OUT + 'sw.js', 'w').write(open(HERE + 'sw.template.js').read().replace('__VERSION__', ver))
print('offline copy', ver, len(files), 'files')
