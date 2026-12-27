"""공개 시각표를 public/tt/<노선 순번>.json 으로 바꾼다.
사용: python3 -I tools/build_tt.py <원본 폴더>
원본 폴더: kric.xlsx  전체_도시철도운행정보 (data.kric.go.kr/rips/M_01_01/detail.do?id=900)
          inc03~10.csv 인천교통공사 1·2호선 열차운행시각표 (data.go.kr 15051203~15051210)
          station_nodes.csv, station_edges.csv  환승 시간, 용인선 역간 추정 시간 (github.com/minseok852/subway-etl)
결과: {n:[역], t:[{s:[역 순번], k:급행 등, w:방향, e:추정이면 1, p:[[첫 역부터의 초]], wk:[[출발 초, p 순번]], hol:[..]}]}"""
import csv, html, json, re, sys, zipfile
from collections import Counter, defaultdict, deque
from pathlib import Path
SRC = Path(sys.argv[1]); PUB = Path(__file__).resolve().parents[1] / 'public'
D = json.loads((PUB / 'stations.json').read_text()); LN = {l[0]: i for i, l in enumerate(D['lines'])}
ON = defaultdict(dict)  # 노선 -> 표시 이름 -> 역 키
for k, v in D['stations'].items():
    for a in v: ON[a[0]][k.split('|')[0]] = k

def sheet(path):
    z = zipfile.ZipFile(path); s = z.read('xl/sharedStrings.xml').decode()
    S = [html.unescape(''.join(re.findall(r'<t[^>]*>([^<]*)</t>', re.sub(r'(?s)<rPh.*?</rPh>', '', x)))) for x in re.findall(r'(?s)<si>(.*?)</si>', s)]
    c = re.compile(r'<c r="([A-Z]+)\d+"([^>]*?)(?:/>|>(?:<f.*?</f>)?(?:<v>([^<]*)</v>)?.*?</c>)')
    for r in z.read('xl/worksheets/sheet1.xml').decode().split('<row ')[2:]:
        o = [''] * 13
        for col, a, v in c.findall(r):
            i = ord(col) - 65
            if len(col) == 1 and i < 13: o[i] = S[int(v)] if 't="s"' in a else v
        if o[2]: yield o

# 코레일 자료의 세 글자 약칭
AB = {'능길': '신길온천', '1동대': '동대문', '1종로': '종로3가', '1지청': '청량리', '지하서': '서울', '동두중': '동두천중앙', '종로5': '종로5가', '가산디': '가산디지털단지', '시흥연': '시흥연', '평지제': '평택지제',
  '쌍용나': '쌍용', '온양온': '온양온천', '성균관': '성균관대', '금천구': '금천구청', '4동대': '동대문', '4동운': '동대문역사문화공원', '당고개': '불암산', '별가람': '별내별가람', '총신대': '이수', '서울역': '서울', '총신대입구': '이수',
  '미아4': '미아사거리', '숙대입': '숙대입구', '3을지': '을지로3가', '3종로': '종로3가', '동대입': '동대입구', '금호3': '금호', '디엠시': '디지털미디어시티', '항공대': '한국항공대', '구룡역': '구룡',
  '로데오': '압구정로데오', '시흥청': '시흥시청', '시흥대': '시흥대야', '시흥능': '시흥능곡', '경광주': '경기광주', '도예촌': '신둔도예촌', '세종릉': '세종대왕릉', '인천논': '인천논현', '매탄권': '매탄권선', '평촌동': '평촌', '과천청': '정부과천청사', '성신여': '성신여대입구', '강남구': '강남구청'}
miss = Counter()
def key(line, raw):
    n = re.sub(r'\(.*?\)', '', raw).strip(); m = ON[line]
    for c in (n, re.sub(r'역$', '', n), AB.get(n), re.sub(r'^[1-9신]', '', n)):
        if c in m: return m[c]
    for c in (n, re.sub(r'^[1-9신]', '', n)):
        h = [k for k in m if len(c) > 1 and k.startswith(c)]
        if len(h) == 1: return m[h[0]]
    miss[(D['lines'][line][0], raw)] += 1

def sec(t):
    t = t.strip()
    if re.fullmatch(r'0?\.\d+|\d(\.\d+)?(E-\d+)?', t): return round(float(t) * 86400 / 5) * 5
    m = re.fullmatch(r'(\d+):(\d\d)(?::(\d\d))?', t)
    return int(m[1]) * 3600 + int(m[2]) * 60 + int(m[3] or 0) if m else None
trips = defaultdict(list)  # 노선 -> [(요일, 종류, [(역, 초)])]
def add(line, day, kind, st, end=''):
    if st[-1][0]: end = ''  # 종착역이 노선도의 이 노선에 없을 때만 이름을 따로 둔다
    st = [s for s in st if s[0]]
    if st and st[-1][1] is None: noend.append((len(trips[line]), line, st[-1][0]))
    out = []; base = 0
    for k, t in st:
        if t is None: continue
        t += base
        if not out and t < 3 * 3600: t += 86400; base += 86400
        if out and base == 0 and t < 14400 and out[-1][1] > 72000: t += 86400; base += 86400
        if out and t < out[-1][1]: broken.append((line, day, kind, st, end)); return
        out.append((k, t))
    if len(out) > 1: trips[line].append((day, kind, out, end))
    else: bad[D['lines'][line][0] + ' 짧음'] += 1
bad = Counter(); broken = []; noend = []
KO = {'경인선': '1호선', '경부선': '1호선', '일산선': '3호선', '안산과천선': '4호선', '경의중앙선': '경의·중앙선', '경춘선': '경춘선', '수인분당선': '수인분당선', '서해선': '서해선', '경강선': '경강선'}
ONE = {**{f'서울 도시철도 {n}호선': f'{n}호선' for n in (2, 5, 6, 7, 8, 9)}, '신분당선': '신분당선', '인천국제공항선': '공항철도', '의정부': '의정부경전철', '수도권 경량도시철도 우이신설선': '우이신설선', '수도권 경량도시철도 신림선': '신림선', '김포골드라인': '김포골드라인'}
day = lambda s: 'wk' if s == '평일' else 'hol'
KIND = {'일반': '', '급행': '급행', '직통': '직통'}
ko = defaultdict(list)
for r in sheet(SRC / 'kric.xlsx'):
    if r[2] in KO: ko[(r[2], r[0], r[6])].append(r)
    elif r[2] in ONE:
        if r[6] == '공휴일': continue  # 신분당선: 토요일과 같은 시각표가 한 번 더 있다
        l = LN[ONE[r[2]]]; name = [p.split('-', 1) for p in r[7].strip('+').split('+')]
        def times(s):
            return {a: sec(b) for a, b in re.findall(r'(\w+?)[-+](\d+:\d\d(?::\d\d)?|\s*:\s*)(?=[+/]|\s*$)', s)}
        ar, dp = times(r[8]), times(r[9]); first, end = name[0][0], name[-1][0]
        if first in ar and r[8]: ar[first] = None
        if end in dp and ar: dp[end] = None
        add(l, day(r[6]), KIND[r[5]], [(key(l, n), ar.get(c) if ar.get(c) is not None else dp.get(c)) for c, n in name], name[-1][1])
for (n, _, d), rs in ko.items():
    if {'동대구', '대구', '경산'} & {r[7] for r in rs}: continue  # 대경선
    rs = [r for i, r in enumerate(rs) if i in (0, len(rs) - 1) or r[8] != r[9]]  # 도착과 출발 시각이 같으면 서지 않고 지나가는 역이다(급행)
    l = LN[KO[n]]; add(l, day(d), KIND[rs[0][5]], [(key(l, r[7]), sec(r[8]) if r[8] else sec(r[9])) for r in rs], rs[-1][7])
for p in range(3, 11):
    l = LN['인천 1호선' if p < 7 else '인천 2호선']; raw = (SRC / f'inc{p:02}.csv').read_bytes()
    try: raw = raw.decode('utf-8-sig')
    except UnicodeDecodeError: raw = raw.decode('cp949')
    rows = list(csv.reader(raw.splitlines()))
    for r in rows[1:]: add(l, 'hol' if p in (5, 6, 7, 9) else 'wk', '', [(key(l, h), sec(t)) for h, t in zip(rows[0][3:], r[3:]) if t.strip()])

# 원본에서 한 역의 시각만 잘못 적힌 열차는 같은 구간을 달리는 다른 열차의 역간 시간으로 바로잡는다
gap = defaultdict(Counter)
for l, ts in trips.items():
    for _, k, s, _ in ts:
        for a, b in zip(s, s[1:]): gap[(l, k, a[0], b[0])][b[1] - a[1]] += 1
# 종착역 도착 시각이 빈 열차(의정부경전철)는 반대 방향 열차의 첫 구간 시간으로 채운다
for i, l, k in noend:
    s = trips[l][i][2]; s.append((k, s[-1][1] + gap[(l, trips[l][i][1], k, s[-1][0])].most_common(1)[0][0]))
print('종착 시각 채움', Counter(D['lines'][l][0] for _, l, _ in noend))
for l, d, k, st, z in broken:
    t = [x[1] for x in st]; fix = 0
    if t[0] > t[1] and all(a <= b for a, b in zip(t[1:], t[2:])): t[0] = t[1] - gap[(l, k, st[0][0], st[1][0])].most_common(1)[0][0]; fix = 1
    for i in range(1, len(t)):
        off = lambda a, b: (b < a and not (b < 14400 and a > 72000)) or b - a > 3600
        if off(t[i - 1], t[i]): t[i] = (t[i - 1] + gap[(l, k, st[i - 1][0], st[i][0])].most_common(1)[0][0]) % 86400; fix += 1
    if fix == 1: add(l, d, k, [(a[0], x) for a, x in zip(st, t)], z); bad[D['lines'][l][0] + ' 바로잡음'] += 1
    else: bad[D['lines'][l][0]] += 1; print('못 고침', D['lines'][l][0], d, st[:3], st[-3:])

# 용인선은 시각이 공개되지 않아 역간 추정 시간과 가장 긴 배차 간격(10분)으로 어림한다
nd = {r['id']: r for r in csv.DictReader(open(SRC / 'station_nodes.csv', encoding='utf-8-sig'))}
ed = list(csv.DictReader(open(SRC / 'station_edges.csv', encoding='utf-8-sig')))
Y = LN['용인에버라인']; seq = [k for k, v in sorted(((k, a[2]) for k, v in D['stations'].items() for a in v if a[0] == Y), key=lambda x: x[1])]
w = {}
for e in ed:
    a, b = nd[e['from_node_id']], nd[e['to_node_id']]
    if e['edge_type'] == 'RIDE' and '에버라인' in a['line_key']: w[(key(Y, a['station_name']), key(Y, b['station_name']))] = int(e['seconds'])
for s in (seq, seq[::-1]):
    p = [0]
    for a, b in zip(s, s[1:]): p.append(p[-1] + w[(a, b)])
    for t in range(19800, 84600, 600):
        for d in ('wk', 'hol'): trips[Y].append((d, '', [(k, t + x) for k, x in zip(s, p)], ''))

# 2호선: 성수에 닿은 열차는 대부분 번호만 바꿔 계속 돈다. 닿은 뒤 6분 안에 같은 방향으로 떠나는 열차와
# 하나씩 짝지어, 짝이 있으면 순환, 없으면 정말 성수에서 끝나는 열차로 본다(원본에는 모두 성수행)
two = trips[1]
def turn(s):  # 역 번호가 커지는 쪽(시청-을지로입구-성수)이 시계 방향, 곧 내선
    R = [next(a[2] for a in D['stations'][k] if a[0] == 1) for k, _ in s[:2]]
    if not all(x.isdigit() for x in R): return None  # 지선
    R = [int(x) for x in R]
    return '내선' if R[1] - R[0] in (1, -42) else '외선'
for d in ('wk', 'hol'):
    for w in ('내선', '외선'):
        go = sorted(s[0][1] for q, _, s, _ in two if q == d and s[0][0] == '성수' and s[1][0] != '용답' and turn(s) == w)
        come = sorted((i for i, (q, _, s, _) in enumerate(two) if q == d and s[-1][0] == '성수' and s[-2][0] != '용답' and turn(s) == w), key=lambda i: two[i][2][-1][1])
        on = set()
        for t in go:
            i = next((i for i in reversed(come) if i not in on and 0 <= t - two[i][2][-1][1] <= 360), None)
            if i is not None: on.add(i); two[i] = (*two[i][:3], w + '순환')
        end = [two[i][2][-1][1] for i in come if i not in on]
        print('2호선', d, w, '성수 도착', len(come), '순환', len(on), '성수에서 끝', len(end), [f'{t // 3600}:{t // 60 % 60:02}' for t in end])

ROOT = ['연천', '까치산', '대화', '진접', '방화', '신내', '장암', '별내', '개화', '문산', '춘천', '왕십리', '신사', '서울', '일산', '판교', None, '검단호수공원', '검단오류', '발곡', '기흥', '북한산우이', '샛강', '양촌']
(PUB / 'tt').mkdir(exist_ok=True); total = 0
for l, ts in sorted(trips.items()):
    adj = defaultdict(set)
    for _, k, s, _ in ts:
        if not k:
            for a, b in zip(s, s[1:]): adj[a[0]].add(b[0]); adj[b[0]].add(a[0])
    pos = {ROOT[l]: 0}; Q = deque(pos)
    while Q:
        a = Q.popleft()
        for b in adj[a]:
            if b not in pos: pos[b] = pos[a] + 1; Q.append(b)
    names = sorted({k for _, _, s, _ in ts for k, _ in s}); ix = {k: i for i, k in enumerate(names)}
    lost = sorted(set(ON[l].values()) - set(names))
    P = defaultdict(lambda: {'prof': {}, 'wk': [], 'hol': []})
    for d, k, s, z in ts:
        q = P[(tuple(x[0] for x in s), k, z)]; f = tuple(t - s[0][1] for _, t in s)
        q[d].append([s[0][1], q['prof'].setdefault(f, len(q['prof']))])
    out = []
    for (s, k, z), q in P.items():
        if l == 1 and len(s) > 6 or l == 1 and {'시청', '강남', '잠실', '홍대입구'} & set(s): # 2호선 본선은 도는 방향으로 가른다
            R = [int(next(a[2] for a in D['stations'][x] if a[0] == 1)) for x in s]
            wd = 0 if sum(1 if b - a in (1, -42) else -1 for a, b in zip(R, R[1:])) > 0 else 1
        elif l == 1: wd = 2 if pos[s[-1]] > pos[s[0]] else 3
        else: wd = int(pos[s[-1]] > pos[s[0]])
        o = {'s': [ix[x] for x in s], 'k': k, 'w': wd, 'p': [list(p) for p in q['prof']], 'wk': sorted(q['wk']), 'hol': sorted(q['hol'])}
        if z: o['d'] = z
        if l == Y: o['e'] = 1
        out.append(o)
    b = json.dumps({'n': names, 't': out}, ensure_ascii=False, separators=(',', ':')); (PUB / 'tt' / f'{l}.json').write_text(b); total += len(b)
    c = Counter(d for d, *_ in ts); print(l, D['lines'][l][0], '열차', dict(c), '유형', len(out), '시각표에 없는 역', lost, f'{len(b) // 1024}KB')
print('이름 못 찾음', dict(miss)); print('버린 열차', dict(bad)); print('노선도 밖 종착', {(D['lines'][l][0], z) for l, ts in trips.items() for *_, z in ts if z}); print('합계', total // 1024, 'KB')

# 환승 시간(초). "역": {"노선a-노선b": 초}
LK = {**{str(i): i - 1 for i in range(1, 10)}, '경의·중앙선': 9, '경춘선': 10, '수인분당선': 11, '신분당선': 12, '인천국제공항선': 13, '서해선': 14, '경강선': 15, 'GTX-A': 16, '인천지하철 1호선': 17, '인천지하철 2호선': 18, '의정부': 19, '수도권 경량도시철도 에버라인': 20, '수도권 경량도시철도 우이신설선': 21, '수도권 경량도시철도 신림선': 22, '김포도시철도': 23}
miss.clear(); X = defaultdict(dict)
for e in ed:
    a, b = nd[e['from_node_id']], nd[e['to_node_id']]
    if e['edge_type'] != 'TRANSFER' or a['line_key'] not in LK or b['line_key'] not in LK: continue
    i, j = LK[a['line_key']], LK[b['line_key']]; p, q = key(i, a['station_name']), key(j, b['station_name'])
    if p and p == q and i != j: X[p][f'{i}-{j}'] = int(e['seconds'])
X['신촌'].update({'1-9': 600, '9-1': 600})  # 서로 떨어져 있어 밖으로 걸어야 한다
for k, v in D['stations'].items():
    for a in v:
        for b in v:
            if a[0] != b[0] and f'{a[0]}-{b[0]}' not in X[k]: miss[(k, a[0], b[0])] += 1
print('환승 시간 없음', list(miss)); print('환승 범위', min(min(v.values()) for v in X.values() if v), max(max(v.values()) for v in X.values() if v))
(PUB / 'tt' / 'xfer.json').write_text(json.dumps({k: v for k, v in X.items() if v}, ensure_ascii=False, separators=(',', ':')))
