// 공개 시각표(public/tt)를 읽는다. 하루는 새벽 3시에 바뀌고, 자정을 넘긴 시각은 24시 이후로 적혀 있다
// 공휴일. 해마다 더 적어 주어야 한다(없는 해는 토·일요일만 휴일로 본다). 출처: @hyunbinseo/holidays-kr
const HOL = new Set('2026-01-01 2026-02-16 2026-02-17 2026-02-18 2026-03-01 2026-03-02 2026-05-01 2026-05-05 2026-05-24 2026-05-25 2026-06-03 2026-06-06 2026-07-17 2026-08-15 2026-08-17 2026-09-24 2026-09-25 2026-09-26 2026-10-03 2026-10-05 2026-10-09 2026-12-25 2027-01-01 2027-02-06 2027-02-07 2027-02-08 2027-02-09 2027-03-01 2027-05-01 2027-05-03 2027-05-05 2027-05-13 2027-06-06 2027-07-17 2027-07-19 2027-08-15 2027-08-16 2027-09-14 2027-09-15 2027-09-16 2027-10-03 2027-10-04 2027-10-09 2027-10-11 2027-12-25 2027-12-27'.split(' '));
const DAY = 86400e3, KST = 9 * 3600e3;
// 노선에 따라 달리 적는 역명. 7호선 이수역은 4호선에서 총신대입구(이수)다. 자료 안에서는 '이수' 하나로 다룬다
export const ISU = '총신대입구(이수)', sign = (k, line) => { const n = k.split('|')[0]; return n === '이수' && line === 3 ? ISU : n; };
export const midnight = ms => Math.floor((ms + KST) / DAY) * DAY - KST;
export const dayType = mid => { const d = new Date(mid + KST); return d.getUTCDay() % 6 === 0 || HOL.has(d.toISOString().slice(0, 10)) ? 'hol' : 'wk'; };
export const clock = ms => new Date(ms + KST).toISOString().slice(11, 16);
export const LOOP = { 1: '성수', 5: '응암' }; // 한 바퀴 돌아온 열차가 그대로 이어 달리는 역
// 특별 연장 운행일. 그날(새벽 4시까지)만 tt/night.json 의 열차를 더하고 뺀다(tools/night.py). 새 날짜가 생기면 여기와 파일을 함께 바꾼다
export const NIGHT = '2026-12-31';
export const special = now => new Date(now - 4 * 3600e3 + KST).toISOString().slice(0, 10) === NIGHT;
export function extend(tt, l, night) {
  const cut = new Set((night.cut[l] ?? []).map(String));
  return { ...tt, t: [...tt.t.map((p, i) => ({ ...p, wk: p.wk.filter(([t0]) => !cut.has(`${i},${t0}`)) })), ...(night.add[l] ?? []).map(p => ({ k: '', ...p }))] };
}
const files = new Map(); let night = null;
const extra = () => night ??= fetch('tt/night.json').then(r => r.ok ? r.json() : null).catch(() => (night = null));
export function timetable(l) {
  if (!files.has(l)) files.set(l, fetch(`tt/${l}.json`).then(r => { if (!r.ok) throw new Error(l); return r.json(); }).then(async tt => { const n = l < 8 && special(Date.now()) ? await extra() : null; return n ? extend(tt, l, n) : tt; }).catch(e => { files.delete(l); throw e; }));
  return files.get(l);
}
// 이 역에 다음으로 오는 열차를 방향마다 하나씩. 여기서 끝나는 열차와 표가 따로인 직통열차는 뺀다
export function nextTrains(tt, line, station, now, at0 = now, end = null) { // at0: 열차 위치를 셀 시각. end: 거꾸로 여기서 끝나는 열차를 찾을 때, 넣을 운행을 고르는 함수
  const at = tt.n.indexOf(station), best = new Map();
  tt.t.forEach(p => {
    if (p.e || p.k === '직통') return;
    p.s.forEach((s, i) => {
      if (s !== at || (i === p.s.length - 1) !== !!end || end && !end(p, i)) return;
      const next = tt.n[p.s[i + 1]], dir = LOOP[line] === station && line === 5 ? next : String(p.w);
      for (const off of [-1, 0, 1]) {
        const mid = midnight(now) + off * DAY;
        for (const [t0, f] of p[dayType(mid)]) {
          const prof = p.p[f], eta = mid + (t0 + prof[i]) * 1e3;
          if (eta < now || eta >= (best.get(dir)?.eta ?? Infinity)) continue;
          const gone = prof.findLastIndex(x => mid + (t0 + x) * 1e3 <= at0);
          best.set(dir, { line, dir, dest: p.d ?? tt.n[p.s.at(-1)], next, kind: p.k, eta, stops: gone < 0 ? null : i - gone, at: gone < 0 ? '' : tt.n[p.s[gone]], state: '', msg: '', last: false, plan: true });
        }
      }
    });
  });
  return [...best.keys()].sort().map(d => best.get(d));
}
// 실시간 열차가 시각표의 어느 방향에 드는지. 알 수 없으면 null. 역 목록에 없는 행선지는 운행에 적힌 행선지 p.d 로 찾는다
export function directionOf(tt, line, station, t) {
  const at = tt.n.indexOf(station), dest = tt.n.indexOf(t.dest), way = (t.way ?? '').replace(/방면$/, '');
  for (const p of tt.t) for (let i = 0; i < p.s.length - 1; i++) {
    if (p.s[i] !== at) continue;
    const next = tt.n[p.s[i + 1]];
    if (line === 1 || line === 5 && LOOP[5] === station ? next === way : dest < 0 ? p.d === t.dest : p.s.indexOf(dest, i + 1) > 0) return line === 5 && LOOP[5] === station ? next : String(p.w);
  }
  return null;
}
// 행선지를 모르는 열차에 시각표에서 찾은 행선지를 붙인다. 같은 쪽으로 가는 열차 가운데, 지금 있는 역을 지금과 가장 가까운 때에 지나는 것을 고른다
export function named(tt, station, t, now) {
  if (t.dest && !/^-?\d+$/.test(t.dest)) return t;
  const me = tt.n.indexOf(station), at = tt.n.indexOf(t.at), way = tt.n.indexOf(t.way.replace(/방면$/, '')); if (me < 0 || way < 0) return t;
  const w = tt.t.find(p => p.s.some((x, i) => x === me && p.s[i + 1] === way))?.w; if (w === undefined) return t;
  // 서울시가 이름을 주지 않는 것은 드문 행선지뿐이므로, 흔한 행선지는 4분 더 먼 것으로 친다. 조금 늦게 달려도 뒤따르는 보통 열차로 잘못 보지 않는다
  const day = dayType(midnight(now)), end = p => p.d ?? tt.n[p.s.at(-1)], runs = {}; let all = 0, best = null;
  for (const p of tt.t) if (p.w === w) { runs[end(p)] = (runs[end(p)] ?? 0) + p[day].length; all += p[day].length; }
  // 이 역에 닿기 전에 끝나는 열차도 섞여 온다. 그런 열차로 밝혀지면 null(오지 않는 열차)
  const mid0 = new Set(); if (at >= 0) for (const p of tt.t) { const i = p.s.indexOf(at), j = p.s.indexOf(me); if (p.w === w && i >= 0 && j > i) for (const x of p.s.slice(i + 1, j)) mid0.add(x); }
  for (const p of tt.t) {
    if (p.w !== w) continue; const far = runs[end(p)] > all * .1 ? 240e3 : 0;
    const j = p.s.indexOf(me), i = at < 0 ? -1 : p.s.indexOf(at), short = i >= 0 && i < p.s.length - 1 && j < 0 && mid0.has(p.s.at(-1)); if (!short && (j < 0 || i > j)) continue; // 이 역에서 끝나는 열차도 넣는다
    const [k, when] = i >= 0 ? [i, now] : [j, t.eta ?? now + (t.stops ?? 0) * 120e3];
    for (const mid of [midnight(now) - DAY, midnight(now)]) for (const [t0, f] of p[dayType(mid)]) { const gap = Math.abs(mid + (t0 + p.p[f][k]) * 1e3 - when) + far; if (!best || gap < best.gap) best = { gap, dest: end(p), short }; }
  }
  return best ? best.short ? null : { ...t, dest: best.dest } : t;
}
// 이 역에 오기 전에 끝나는 열차인지. 서울시 자료에는 종점을 지난 역에도 '곧 온다'고 적혀 있다(신설동에 동묘앞행)
export function stopsShort(tt, line, station, t) {
  if (LOOP[line]) return false; const from = tt.n.indexOf(t.at), me = tt.n.indexOf(station), goal = tt.n.indexOf(t.dest); if (from < 0 || me < 0 || goal < 0 || from === me || goal === me || from === goal) return false;
  const runs = (...v) => tt.t.some(p => { let i = -1; return v.every(x => (i = p.s.indexOf(x, i + 1)) >= 0); });
  return !runs(from, me, goal) && runs(from, goal, me);
}
// 남은 시간이 오지 않는 열차(코레일 노선)의 도착 시각을 지금 있는 역과 시각표로 셈한다.
// 같은 행선지의 열차 가운데 그 역을 지금과 가장 가까운 때에 지나는 것을 고른다. 아직 떠날 때가 아니면 서 있는 열차이므로 시각표대로 둔다
export function estimate(tt, station, t, now) {
  if (t.eta !== null || !t.at) return t;
  const from = tt.n.indexOf(t.at), to = tt.n.indexOf(station), pick = strict => {
    let best = null;
    for (const p of tt.t) {
      if (strict && ((p.d ?? tt.n[p.s.at(-1)]) !== t.dest || (p.k === '급행') !== (t.kind === '급행'))) continue;
      const i = p.s.indexOf(from), j = p.s.indexOf(to, Math.max(i, 0)); if (i < 0 || j < 0 || !strict && p.d !== t.dest && p.s.indexOf(tt.n.indexOf(t.dest), j) < 0) continue;
      for (const mid of [midnight(now) - DAY, midnight(now)]) for (const [t0, f] of p[dayType(mid)]) {
        const a = mid + (t0 + p.p[f][i]) * 1e3, gap = a - now; if (gap < -40 * 60e3 || gap > 120 * 60e3 || best && Math.abs(gap) >= Math.abs(best.gap)) continue;
        best = { gap, first: i === 0, run: (p.p[f][j] - p.p[f][i]) * 1e3 };
      }
    }
    return best;
  }, b = pick(true) ?? pick(false);
  // 지금 있는 역에서 이 역을 거쳐 가는 열차가 시각표에 아예 없으면 이 역에 서지 않는 열차다(용문발 문산행이 서울역에, 동인천행이 인천역에 섞여 온다)
  const goal = tt.n.indexOf(t.dest), runs = (...v) => tt.t.some(p => { let i = -1; return v.every(x => (i = p.s.indexOf(x, i + 1)) >= 0); });
  if (!b && from >= 0 && goal >= 0 && from !== to && runs(from, goal) && !runs(from, to, goal)) return null;
  if (!b && from >= 0 && from !== to && !tt.t.some(p => { const i = p.s.indexOf(from); return i >= 0 && p.s.indexOf(to, i) > 0; })) return null;
  if (!b) return t;
  const parked = b.first && b.gap > 3 * 60e3; // 첫 역에서 떠날 시각을 기다리는 열차. 가운데 역에 있으면 달리는 중이다
  return { ...t, eta: now + (parked ? b.gap : 0) + b.run, est: true, parked };
}
// 2호선은 도는 열차도 실시간 정보에 성수행으로 온다. 시각표에서 가장 가까운 열차가 성수에서 끝날 때만 성수행으로 둔다
export function loopName(tt, station, t, now) {
  const at = tt.n.indexOf(station), dir = directionOf(tt, 1, station, t); let best = { d: Infinity };
  if (t.eta !== null) for (const p of tt.t) {
    if (String(p.w) !== dir) continue;
    const i = p.s.indexOf(at); if (i < 0 || i === p.s.length - 1) continue;
    for (const mid of [midnight(now) - DAY, midnight(now)]) for (const [t0, f] of p[dayType(mid)]) { const d = Math.abs(mid + (t0 + p.p[f][i]) * 1e3 - t.eta); if (d < best.d) best = { d, end: !p.d && tt.n[p.s.at(-1)] === '성수' }; }
  }
  return best.end && best.d < 180e3 ? '성수' : /^[내외]선/.test(t.dir) ? t.dir.slice(0, 2) + '순환' : '순환';
}
export const bound = dest => /순환$|^당역종착$/.test(dest) ? dest : dest + '행';
// 급행이 이 역 다음에 서는 역. 행선지가 같은 급행 가운데 지금과 가장 가까운 열차에서 찾는다
export function nextHalt(tt, station, t, now) {
  const at = tt.n.indexOf(station); let best = null;
  for (const p of tt.t) {
    const i = p.s.indexOf(at); if (p.k !== t.kind || i < 0 || i === p.s.length - 1 || (p.d ?? tt.n[p.s.at(-1)]) !== t.dest) continue;
    for (const mid of [midnight(now) - DAY, midnight(now)]) for (const [t0, f] of p[dayType(mid)]) { const gap = Math.abs(mid + (t0 + p.p[f][i]) * 1e3 - (t.eta ?? now)); if (!best || gap < best.gap) best = { gap, name: tt.n[p.s[i + 1]] }; }
  }
  return best && best.gap < 90 * 60e3 ? best.name : ''; // 같은 시간대에 그런 급행이 없으면 넘겨짚지 않는다
}
// 2호선 순환 열차가 몇 역 앞에 있는지. 서울시 자료는 성수를 넘으면 41처럼 거꾸로 센 수가 온다
export function loopStops(tt, station, t) {
  const ring = tt.t.filter(p => p.w === 0).reduce((a, p) => p.s.length > a.length ? p.s : a, []).slice(0, -1), a = ring.indexOf(tt.n.indexOf(t.at)), b = ring.indexOf(tt.n.indexOf(station));
  if (a < 0 || b < 0 || !t.at || t.stops === null || t.stops <= 1 || !/^[내외]선$/.test(t.dir)) return t;
  const n = ring.length; return { ...t, stops: ((t.dir === '내선' ? b - a : a - b) + n) % n || t.stops };
}
