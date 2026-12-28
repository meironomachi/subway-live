// 9호선 대합실 전광판. 위에는 이번 열차와 다음 열차, 아래에는 두 역 앞부터 이 역까지 열차가 움직이는 모습
import { plot } from './led.js';
import { glide, id, leaving } from './glide.js';
export const W = 230, H = 104;
const G = '#a4e02c', O = '#ff8a3c', R = '#ff3040', TW = 30;
// 이 방향의 모든 역 순서
const order = (tt, w) => tt.t.filter(p => String(p.w) === String(w) && p.k !== '급행').reduce((a, p) => p.s.length > a.length ? p.s : a, []);
export const stops3 = (tt, w, station) => { const s = order(tt, w), i = s.indexOf(tt.n.indexOf(station)); return [2, 1, 0].map(d => i - d < 0 ? '' : tt.n[s[i - d]]); };
// 이 역을 지나는(급행이면 서지 않아도 된다) 가장 흔한 운행
function pattern(tt, w, fast, me, i0) {
  const s = order(tt, w), over = p => { const x = p.s.map(q => s.indexOf(q)); return x[0] < i0 && x.at(-1) > i0; };
  return tt.t.filter(p => String(p.w) === String(w) && (p.k === '급행') === fast && (p.s.includes(me) || fast && over(p))).reduce((a, p) => !a || p.wk.length > a.wk.length ? p : a, null);
}
// 그 운행의 [역 순서, 걸리는 초]. 서지 않고 지나는 역 i0은 앞뒤 역 사이를 고르게 나눠 넣는다
function times(p, s, i0) {
  const f = p.wk[Math.floor(p.wk.length / 2)]?.[1] ?? 0, run = p.s.map((q, i) => [s.indexOf(q), p.p[f][i]]), k = run.findIndex(a => a[0] >= i0);
  if (run[k][0] !== i0) { const [a, b] = [run[k - 1], run[k]]; run.splice(k, 0, [i0, a[1] + (b[1] - a[1]) * (i0 - a[0]) / (b[0] - a[0])]); }
  return run;
}
// 급행이 서지 않는 역이면 양옆의 급행역. 서울시는 이런 역에 급행을 알려 주지 않아 급행역의 자료를 빌린다
export function sides(tt, station) {
  const s = order(tt, 1), me = tt.n.indexOf(station), i0 = s.indexOf(me), p = pattern(tt, 1, true, me, i0); if (!p || p.s.includes(me)) return [];
  const x = p.s.map(q => s.indexOf(q)), k = x.findIndex(q => q > i0); return [x[k - 1], x[k]].map(i => tt.n[s[i]]);
}
// 급행역 side에 올 열차(usable을 거친 것) 가운데 이 역을 지나갈 급행. dir은 '0' 개화 쪽, '1' 중앙보훈병원 쪽
export function passing(tt, station, side, trains, now) {
  return trains.flatMap(t => {
    if (t.kind !== '급행' || t.eta === null) return [];
    const w = t.w, s = order(tt, w), at = n => s.indexOf(tt.n.indexOf(n)), i0 = at(station), a = at(t.at), p = pattern(tt, w, true, tt.n.indexOf(station), i0);
    if (!p || a < 0 || a > i0 || at(t.dest) <= i0) return [];
    const run = times(p, s, i0), sec = i => run.find(r => r[0] === i)?.[1], eta = t.eta + (sec(i0) - sec(at(side))) * 1e3; if (!Number.isFinite(eta) || a === i0 && eta < now - 20e3) return [];
    return [{ ...t, eta: Math.max(eta, now + (i0 - a) * 30e3), stops: i0 - a, state: a === i0 ? '도착' : '', pass: true }];
  });
}
// 이 역까지 남은 거리(역 수, 소수). 급행과 일반은 저마다의 시각표로 남은 시간을 거리로 바꾸므로 추월하면 순서가 바뀐다
export function distance(tt, w, station, t, now) {
  const s = order(tt, w), me = tt.n.indexOf(station), i0 = s.indexOf(me), gone = t.at ? i0 - s.indexOf(tt.n.indexOf(t.at)) : null, known = gone !== null && s.includes(tt.n.indexOf(t.at)) && gone >= 0;
  if (t.stops === 0 && t.state) return t.state === '진입' ? .12 : 0;
  if (t.plan && !t.stops) return null; // 아직 떠나지 않은 열차
  let d = null;
  const p = pattern(tt, w, t.kind === '급행', me, i0);
  if (p && t.eta !== null) {
    const run = times(p, s, i0), left = Math.max(0, (t.eta - now) / 1e3), at = run.filter(a => a[0] <= i0).reverse().map(a => [run.find(b => b[0] === i0)[1] - a[1], i0 - a[0]]);
    const k = at.findIndex(a => a[0] >= left); d = k < 0 ? 99 : k === 0 ? 0 : at[k - 1][1] + (at[k][1] - at[k - 1][1]) * (left - at[k - 1][0]) / (at[k][0] - at[k - 1][0]);
  }
  // 서울시가 알려 준 역에서 크게 벗어나지 않게 한다
  if (known) d = d === null ? gone : Math.min(gone, Math.max(d, gone - .9, 0));
  return d;
}
const EXP = ['111110100010111100', '100000010100100010', '111100001000111100', '100000010100100000', '111110100010100000'];
function train(put, x, y, fast, over, now) {
  if (over) for (let r = -1; r < 12; r++) for (let c = -1; c < TW + 1 - Math.max(0, 8 - r); c++) put(x + c, y + r, null); // 앞지르는 동안 급행 둘레를 비워 두 그림이 구분되게
  for (let r = 0; r < 10; r++) for (let c = 0; c < TW - Math.max(0, 8 - r); c++) {
    const hole = fast && r >= 2 && r <= 6 && c >= 2 && EXP[r - 2][c - 2] === '1'; put(x + c, y + r, hole ? null : fast ? R : G);
  }
  for (const c of [5, 6, 7, 20, 21, 22]) for (const r of [10, 11]) put(x + c, y + r, fast ? R : G);
  if (over) for (const [r, n] of [[2, 7], [5, 11], [8, 7]]) for (let c = 0; c < n; c++) if ((c + Math.floor(now / 90)) % 4 < 2) put(x - 3 - c, y + r, R); // 앞지르는 동안 뒤로 흐르는 꼬리
}
// 이 방향의 열차 그림: 자리 d, 급행인지, 앞지르는 중인지. slow면 천천히 움직인다
export function icons(tt, w, station, list, now, slow = false) {
  const pre = `9|${station}|${w}|`, seen = new Set(), run = list.flatMap(t => { const to = distance(tt, w, station, t, now); if (to === null) return []; const fast = t.kind === '급행', k = pre + id(t); seen.add(k); return [{ to, d: slow ? glide(k, to, now, fast ? .12 : .08, { fast }) : to, fast }]; });
  if (slow) run.push(...leaving(pre, seen, now, .12, -.7).map(a => ({ ...a, to: -1 })));
  const near = run.filter(a => a.d <= 2.4); for (const a of near) a.over = a.fast && near.some(b => !b.fast && Math.abs(a.d - b.d) < .3);
  return near.sort((a, b) => a.fast - b.fast || b.d - a.d); // 겹치면 급행이 위에 보인다
}
// 켜진 점: '가로,세로' -> 색
export function dots9(font, big, tt, w, station, list, now, run = icons(tt, w, station, list, now)) {
  const map = new Map(), put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; if (c) map.set(`${x},${y}`, c); else map.delete(`${x},${y}`); };
  const text = (s, x, y, f, h, c) => { for (const ch of s) { const hex = f[ch]; if (!hex) continue; const n = hex.length / h, cw = n * 4; for (let r = 0; r < h; r++) { const v = parseInt(hex.slice(r * n, r * n + n), 16); for (let b = 0; b < cw; b++) if (v >> (cw - 1 - b) & 1) put(x + b, y + r, c); } x += cw; } };
  list.slice(0, 2).forEach((t, i) => {
    const y = i * 46, fast = t.kind === '급행', c = fast ? R : O;
    text(i ? '다음열차' : '이번열차', 0, y, font, 16, c); text('6량', 148, y, font, 16, c); text(t.dest, 0, y + 17, big.L, 24, G); text(fast ? '급행열차' : '일반열차', 148, y + 17, big.M, 24, c);
  });
  for (const a of run) train(put, Math.round((W - TW) * (1 - a.d / 2)), 92, a.fast, a.over, now);
  return map;
}
export const say9 = list => list.slice(0, 2).map((t, i) => `${i ? '다음' : '이번'}열차 ${t.dest} ${t.kind === '급행' ? '급행' : '일반'}`).join(', ');
// 움직이는 그림이 있으면 true
export function paint9(cv, font, big, tt, w, station, list, now) {
  const run = icons(tt, w, station, list, now, true), out = new Map(); for (const [k, c] of dots9(font, big, tt, w, station, list, now, run)) { if (!out.has(c)) out.set(c, []); out.get(c).push(k.split(',').map(Number)); }
  plot(cv, W, H, out); return run.some(a => a.over || Math.abs(a.d - a.to) > .01);
}
