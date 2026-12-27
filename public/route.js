// 시각표로 길찾기(RAPTOR). 한 번 더 갈아탈 때마다 닿는 역의 가장 이른 도착 시각을 넓혀 간다
import { midnight, dayType, LOOP } from './tt.js';
const ROUNDS = 7, SAME = 60; // 같은 노선 안에서 갈아타는 시간(초)
const cache = new Map();
function network(tts, day) { // tts: 노선 순번 -> 시각표
  if (cache.get(tts)?.[day]) return cache.get(tts)[day];
  const id = new Map(), nodes = [], at = new Map();
  const node = (l, k) => { const n = `${l}/${k}`; if (!id.has(n)) { id.set(n, nodes.length); nodes.push({ l, k }); at.set(k, [...at.get(k) ?? [], nodes.length - 1]); } return id.get(n); };
  const pats = [], through = [];
  tts.forEach((tt, l) => tt.t.forEach(p => {
    if (!p[day].length || p.k === '직통') return; // 직통열차는 표가 따로다
    const q = { l, w: p.w, k: p.k, est: !!p.e, dest: p.d ?? tt.n[p.s.at(-1)], s: p.s.map(i => node(l, tt.n[i])), trips: p[day].map(([t, f]) => ({ t, p: p.p[f] })) };
    q.s.forEach((n, i) => (through[n] ??= []).push([q, i])); pats.push(q);
  }));
  const net = { nodes, at, pats, through }; cache.set(tts, { ...cache.get(tts), [day]: net }); return net;
}
const when = (tr, i) => tr.t + tr.p[i];
function search(net, xfer, from, to, start) {
  const { nodes, at, through } = net, goal = new Set(at.get(to)), found = [];
  const best = new Float64Array(nodes.length).fill(Infinity); let bestGoal = Infinity;
  let ready = new Map(at.get(from).map(n => [n, { t: start, from: null }]));
  for (let r = 0; r < ROUNDS && ready.size; r++) {
    const queue = new Map(), arr = new Map();
    for (const n of ready.keys()) for (const [q, i] of through[n] ?? []) if (!(queue.get(q) <= i)) queue.set(q, i);
    for (const [q, i0] of queue) {
      let tr = null, on = 0, src = null;
      for (let i = i0; i < q.s.length; i++) {
        const n = q.s[i];
        if (tr) { const t = when(tr, i); if (t < best[n] && t < bestGoal) { best[n] = t; arr.set(n, { t, q, tr, on, off: i, src }); if (goal.has(n)) bestGoal = t; } }
        const g = ready.get(n); if (!g || i === q.s.length - 1) continue;
        let c = null; for (const x of q.trips) if (when(x, i) >= g.t && (!c || when(x, i) < when(c, i))) c = x;
        if (c && (!tr || when(c, i) < when(tr, i))) { tr = c; on = i; src = g; }
      }
    }
    const end = [...goal].map(n => arr.get(n)).filter(Boolean).sort((a, b) => a.t - b.t)[0];
    if (end) found.push(end);
    ready = new Map();
    for (const [n, a] of arr) {
      const { l, k } = nodes[n]; if (k === to) continue;
      for (const m of at.get(k)) {
        const walk = m === n ? (LOOP[l] === k ? 0 : SAME) : xfer[k]?.[`${l}-${nodes[m].l}`] ?? 300, t = a.t + walk;
        if (!(ready.get(m)?.t <= t)) ready.set(m, { t, walk, from: a });
      }
    }
  }
  return found;
}
function plan(net, end, mid) {
  const legs = []; for (let a = end; a; a = a.src?.from) legs.unshift({ q: a.q, tr: a.tr, on: a.on, off: a.off, walk: a.src?.walk ?? 0 });
  // 갈아탈 역에서 오래 기다리지 않게, 앞 열차를 늦출 수 있으면 늦춘다
  for (let i = legs.length - 2; i >= 0; i--) {
    const a = legs[i], b = legs[i + 1], by = when(b.tr, b.on) - b.walk;
    for (const x of a.q.trips) if (when(x, a.off) <= by && when(x, a.on) > when(a.tr, a.on)) a.tr = x;
  }
  const out = [];
  for (const { q, tr, on, off, walk } of legs) {
    const stops = q.s.slice(on, off + 1).map(n => net.nodes[n].k), last = out.at(-1);
    const leg = { line: q.l, w: q.w, kind: q.k, est: q.est, dest: q.dest, stops, dep: mid + when(tr, on) * 1e3, arr: mid + when(tr, off) * 1e3, walk };
    if (last && last.line === leg.line && last.w === leg.w && LOOP[q.l] === stops[0]) { last.stops.push(...stops.slice(1)); last.arr = leg.arr; last.dest = leg.dest; } else out.push(leg);
  }
  return { legs: out, dep: out[0].dep, arr: out.at(-1).arr, xfers: out.length - 1, hops: out.reduce((a, l) => a + l.stops.length - 1, 0) };
}
// 가장 빠른 길과, 그와 다르면 환승이 가장 적은 길
export function findRoutes(tts, xfer, from, to, now) {
  for (let mid = midnight(now - 3 * 3600e3), i = 0; i < 2; mid += 86400e3, i++) {
    const net = network(tts, dayType(mid)); if (!net.at.has(from) || !net.at.has(to)) return [];
    const all = search(net, xfer, from, to, Math.max((now - mid) / 1e3, 0)).map(e => plan(net, e, mid));
    if (!all.length) continue;
    const few = [...all].sort((a, b) => a.xfers - b.xfers || a.arr - b.arr)[0];
    const fast = [...all].sort((a, b) => a.arr + a.xfers * 120e3 - b.arr - b.xfers * 120e3)[0]; // 환승 한 번은 2분 값으로 친다
    return few.xfers === fast.xfers ? [fast] : [fast, few];
  }
  return [];
}
