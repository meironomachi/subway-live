// 역 하나, 노선 하나에 보여 줄 열차를 고른다. 실시간 열차를 먼저 쓰고, 실시간 열차가 없는 방향은 시각표로 채운다
import { fillPlan } from './led.js';
import { rows } from './format.js';
import { LOOP, named, stopsShort, nextTrains, directionOf, estimate, loopName, loopStops, nextHalt } from './tt.js';
const MIN = 60e3;
function usable(tt, line, station, trains, asked) {
  // 응암은 한 바퀴 도는 시작이자 끝이라 방향이 실시간 자료와 다르다. 상행은 역촌으로 돌고, 하행은 돌고 나와 새절로 간다
  if (line === 5 && station === LOOP[5]) trains = trains.map(t => ({ ...t, way: t.dir === '상행' ? '역촌방면' : '새절방면', dest: t.dest === '응암' ? '응암순환' : t.dest }));
  if (line === 1) trains = trains.map(t => t.line === 1 ? loopStops(tt, station, t) : t);
  const name = station.split('|')[0], plans = new Map();
  // 시각표에 앞뒤로 열차가 전혀 없는 때에 잡히는 것은 손님을 태우지 않는 열차로 보고 뺀다(첫차 전의 회송 등)
  const service = t => {
    const dir = directionOf(tt, line, station, t); if (dir === null || t.eta === null) return true;
    const from = t.eta - 60 * MIN; if (!plans.has(from)) plans.set(from, nextTrains(tt, line, station, from));
    return plans.get(from).some(p => p.dir === dir && p.eta <= t.eta + 30 * MIN);
  };
  return trains.filter(t => t.line === line && (t.dest !== name && t.at !== t.dest || LOOP[line] === name)) // 이 역에서 끝나는 열차는 뺀다. 종점에 이미 닿은 열차도 뺀다. 이어 도는 2·6호선은 그대로
    .map(t => estimate(tt, station, t, asked)).filter(t => t && service(t));
}
function pick(tt, line, station, pool, now) {
  const live = rows(pool, line, now)
    .map(t => line === 1 && t.dest === '성수' ? { ...t, dest: loopName(tt, station, t, now) } : t);
  const have = live.map(t => directionOf(tt, line, station, t)); if (have.includes(null)) return live; // 방향을 모르는 열차가 있으면 시각표를 섞지 않는다
  const plan = nextTrains(tt, line, station, now);
  // 서 있거나 아직 먼 열차보다 시각표의 다른 열차가 먼저 오면 그것을 보인다
  const first = live.map((t, i) => { const p = plan.find(p => p.dir === have[i]); return p && (t.parked || t.eta - now > 30 * MIN) && p.eta < t.eta - 3 * MIN ? p : t; });
  return [...first, ...plan.filter(p => !have.includes(p.dir))];
}
const same = (t, a) => t === a || t.eta === a.eta && t.at === a.at && t.dir === a.dir && t.stops === a.stops && t.kind === a.kind; // 2호선은 행선지를 바꾼 사본이 온다
const known = (tt, line, station, trains, asked) => trains.filter(t => t.line === line).map(t => named(tt, station, t, asked)).filter(t => t && !stopsShort(tt, line, station, t));
export const board = (tt, line, station, trains, now, asked = now) => pick(tt, line, station, usable(tt, line, station, known(tt, line, station, trains, asked), asked), now);
// 이 역에서 끝나는 열차. 전광판에는 '당역종착'으로 띄운다. 이 역을 지나 d 쪽으로 가는 열차와 같은 길로 오는 것만 넣는다(지선 승강장은 따로다)
const END = '당역종착';
const joins = (tt, d, me, at) => tt.t.some(p => { const i = p.s.lastIndexOf(me); return String(p.w) === String(d) && i > 0 && i < p.s.length - 1 && p.s.slice(0, i).includes(at); });
const goes = (tt, d, me, way) => { const n = tt.n.indexOf(String(way ?? '').replace(/방면$/, '')); return n >= 0 && tt.t.some(p => String(p.w) === String(d) && p.s.some((x, i) => x === me && p.s[i + 1] === n)); };
function ending(tt, line, station, trains, list, d, now, asked) {
  const me = tt.n.indexOf(station), name = station.split('|')[0]; if (LOOP[line] === name || d === null) return [];
  // 실제 열차가 잡히면 그것을 쓰고, 없을 때만 시각표로 채운다
  const live = trains.filter(t => t.line === line && t.dest === name && t.state !== '출발').map(t => estimate(tt, station, t, asked))
    .filter(t => t && (t.eta === null || now - t.eta < MIN) && (t.at && t.at !== name && t.at !== station ? joins(tt, d, me, tt.n.indexOf(t.at)) : t.stops === 0 && (list.some(x => !x.plan && x.dir === t.dir) || goes(tt, d, me, t.way))))
    .map(t => ({ ...t, dest: END, end: true }));
  if (live.length || !list.every(t => t.plan)) return live;
  const out = [], until = list.at(-1).eta, ok = (p, i) => String(p.w) === String(d) && (!p.d || p.d === name) && joins(tt, d, me, p.s[i - 1]);
  for (let from = now; out.length < 3;) { const t = nextTrains(tt, line, station, from, now, ok)[0]; if (!t || t.eta > until) break; out.push({ ...t, dest: END, end: true }); from = t.eta + 1e3; }
  return out;
}
// 방향마다 가장 먼저 오는 열차부터 셋까지(전광판). 목록의 d는 시각표의 방향
export function boards(tt, line, station, trains, now, asked = now, waiting = false) { // waiting: 아직 떠나지 않은 열차도 넣는다
  trains = known(tt, line, station, trains, asked);
  const pool = usable(tt, line, station, trains, asked), dir = t => directionOf(tt, line, station, t), rank = t => t.eta ?? now + (t.stops ?? 99) * 2 * MIN;
  // 전광판에는 시각을 적지 않으므로, 시각표로 채운 열차는 이미 떠나 어느 역에 있는지 셀 수 있는 것만 띄운다
  return pick(tt, line, station, pool, now).map(a => {
    const d = a.plan ? a.dir : dir(a), next = d === null ? [] : pool.filter(t => !same(t, a) && t.state !== '출발' && rank(t) >= rank(a) && dir(t) === d).sort((x, y) => rank(x) - rank(y));
    const first = a.kind ? { ...a, halt: a.next ?? nextHalt(tt, station, a, now) } : a;
    const list = fillPlan(tt, line, station, [first, ...next].slice(0, 3), now), end = ending(tt, line, station, trains, list, d, now, asked);
    return Object.assign([...list, ...end].sort((x, y) => rank(x) - rank(y)).slice(0, 3).filter(t => waiting || !t.plan || t.stops), { d });
  }).filter(s => s.length);
}
