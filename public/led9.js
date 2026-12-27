// 9호선 대합실 전광판. 위에는 이번 열차와 다음 열차, 아래에는 두 역 앞부터 이 역까지 열차가 움직이는 모습
import { plot } from './led.js';
export const W = 230, H = 104;
const G = '#a4e02c', O = '#ff8a3c', R = '#ff3040', TW = 30;
// 이 방향의 모든 역 순서
const order = (tt, w) => tt.t.filter(p => String(p.w) === String(w) && p.k !== '급행').reduce((a, p) => p.s.length > a.length ? p.s : a, []);
export const stops3 = (tt, w, station) => { const s = order(tt, w), i = s.indexOf(tt.n.indexOf(station)); return [2, 1, 0].map(d => i - d < 0 ? '' : tt.n[s[i - d]]); };
// 이 역까지 남은 거리(역 수, 소수). 급행과 일반은 저마다의 시각표로 남은 시간을 거리로 바꾸므로 추월하면 순서가 바뀐다
export function distance(tt, w, station, t, now) {
  const s = order(tt, w), me = tt.n.indexOf(station), i0 = s.indexOf(me), gone = t.at ? i0 - s.indexOf(tt.n.indexOf(t.at)) : null, known = gone !== null && s.includes(tt.n.indexOf(t.at)) && gone >= 0;
  if (t.stops === 0 && t.state) return t.state === '진입' ? .12 : 0;
  if (t.plan && !t.stops) return null; // 아직 떠나지 않은 열차
  let d = null;
  const p = tt.t.filter(p => String(p.w) === String(w) && (p.k === '급행') === (t.kind === '급행') && p.s.includes(me)).reduce((a, p) => !a || p.wk.length > a.wk.length ? p : a, null);
  if (p && t.eta !== null) {
    const j = p.s.indexOf(me), f = p.wk[Math.floor(p.wk.length / 2)]?.[1] ?? 0, left = Math.max(0, (t.eta - now) / 1e3), at = [];
    for (let i = j; i >= 0; i--) at.push([p.p[f][j] - p.p[f][i], i0 - s.indexOf(p.s[i])]);
    const k = at.findIndex(a => a[0] >= left); d = k < 0 ? 99 : k === 0 ? 0 : at[k - 1][1] + (at[k][1] - at[k - 1][1]) * (left - at[k - 1][0]) / (at[k][0] - at[k - 1][0]);
  }
  // 서울시가 알려 준 역에서 크게 벗어나지 않게 한다
  if (known) d = d === null ? gone : Math.min(gone, Math.max(d, gone - .9, 0));
  return d;
}
const EXP = ['111110100010111100', '100000010100100010', '111100001000111100', '100000010100100000', '111110100010100000'];
function train(put, x, y, fast) {
  for (let r = 0; r < 10; r++) for (let c = 0; c < TW - Math.max(0, 8 - r); c++) {
    const hole = fast && r >= 2 && r <= 6 && c >= 2 && EXP[r - 2][c - 2] === '1'; put(x + c, y + r, hole ? null : fast ? R : G);
  }
  for (const c of [5, 6, 7, 20, 21, 22]) for (const r of [10, 11]) put(x + c, y + r, fast ? R : G);
}
// 켜진 점: '가로,세로' -> 색
export function dots9(font, big, tt, w, station, list, now) {
  const map = new Map(), put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; if (c) map.set(`${x},${y}`, c); else map.delete(`${x},${y}`); };
  const text = (s, x, y, f, h, c) => { for (const ch of s) { const hex = f[ch]; if (!hex) continue; const n = hex.length / h, cw = n * 4; for (let r = 0; r < h; r++) { const v = parseInt(hex.slice(r * n, r * n + n), 16); for (let b = 0; b < cw; b++) if (v >> (cw - 1 - b) & 1) put(x + b, y + r, c); } x += cw; } };
  list.slice(0, 2).forEach((t, i) => {
    const y = i * 46, fast = t.kind === '급행', c = fast ? R : O;
    text(i ? '다음열차' : '이번열차', 0, y, font, 16, c); text('6량', 148, y, font, 16, c); text(t.dest, 0, y + 17, big.L, 24, G); text(fast ? '급행열차' : '일반열차', 148, y + 17, big.M, 24, c);
  });
  // 겹치면 급행이 위에 보인다
  const run = list.map(t => ({ t, d: distance(tt, w, station, t, now) })).filter(a => a.d !== null && a.d <= 2.1).sort((a, b) => (a.t.kind === '급행') - (b.t.kind === '급행') || b.d - a.d);
  for (const { t, d } of run) train(put, Math.round((W - TW) * (1 - d / 2)), 92, t.kind === '급행');
  return map;
}
export const say9 = list => list.slice(0, 2).map((t, i) => `${i ? '다음' : '이번'}열차 ${t.dest} ${t.kind === '급행' ? '급행' : '일반'}`).join(', ');
export function paint9(cv, font, big, tt, w, station, list, now) {
  const out = new Map(); for (const [k, c] of dots9(font, big, tt, w, station, list, now)) { if (!out.has(c)) out.set(c, []); out.get(c).push(k.split(',').map(Number)); }
  plot(cv, W, H, out);
}
