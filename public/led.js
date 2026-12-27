// 코레일 승강장 전광판. 글자마다 16x16 점을 찍어 그린다
import { nextTrains } from './tt.js';
export const W = 208, H = 54; // 가로 13자, 세로 3줄(줄마다 18점)
const O = '#ff9c2e', G = '#23e25b', R = '#ff2f3f', width = s => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2000 ? 16 : 8), 0);
const cell = (s, x, w, c, spread = 0) => ({ s, x, w, c, spread });
const ahead = n => ['당역', '전역', '전전역'][n] ?? `${n}전역`; // 몇 역 앞인지
// 실물에는 '당역 진입'이 없다. 역에 들어오는 중이면 아직 '전역 출발'이고, 서면 '당역 도착'이다
const real = t => t.stops === 0 && t.state === '진입' ? { ...t, stops: 1, at: '전역', state: '전역 출발' } : t;
// 열차 하나 -> 몇 역 앞인지(초록), 그 역에서의 상태(빨강). 실물 '9전역 도착'처럼 멀리 있는 열차는 마지막으로 알려진 역에 도착한 것으로 적는다
export function status(t) {
  t = real(t); const act = t.state.replace(/^전역 /, '').replace('진입', '접근') || '도착';
  if (t.plan) return [new Date(t.eta + 9 * 3600e3).toISOString().slice(11, 16), '예정'];
  return t.stops === null || t.stops === undefined ? ['', '운행'] : [ahead(t.stops), t.stops <= 1 ? act : '도착'];
}
// 판 위의 방면 이름
export const toward = list => [...new Set(list.map(t => t.next ?? (t.way ?? '').replace(/방면$/, '')).filter(Boolean))].join('·');
// 전광판 한 장(같은 방향 열차 셋까지)의 글자 배치. 열차가 바로 앞 역까지 오면 안내 글과 번갈아 보인다
export function sheet(list, now, notice = Math.floor(now / 4e3) % 2 === 1) {
  list = list.map(real);
  const t = list[0], word = t && !t.plan && !t.parked && (t.stops === 0 || t.stops === 1) ? (t.stops === 0 ? t.state || '도착' : /^전역 /.test(t.state) ? t.state.slice(3) : '') : '';
  if (notice && word) {
    const kind = t.kind || '행', at = t.stops ? '전역' : '당역', line = (y, parts) => { let x = Math.max(0, Math.floor((W - parts.reduce((a, [s]) => a + width(s), 0)) / 2)); return { y, cells: parts.map(([s, c]) => { const r = cell(s, x, width(s), c); x += r.w; return r; }) }; };
    return [line(0, [['이번열차 : ', G], [t.dest + ' ', O], [kind, t.kind ? R : O]]), line(18, [[t.dest + ' ', O], [kind + ' ', t.kind ? R : O], ['열차가', R]]),
      line(36, word === '출발' ? [[at + '을 ', R], ['출발하였습니다', G]] : word === '진입' ? [[at + '에 ', R], ['접근하고있습니다', G]] : [[at + '에 ', R], ['도착하였습니다', G]])];
  }
  return list.slice(0, 3).map((t, i) => {
    const [place, state] = status(t), k = t.kind || '행', kw = width(k);
    return { y: i * 18, cells: [cell(t.dest, 0, 88 - kw, O, 48), cell(k, 96 - kw, kw, t.kind ? R : O), cell(place, Math.max(100, 164 - width(place)), Math.min(64, width(place)), G), cell(state, 176, 32, R)] };
  });
}
// 켜진 점의 자리. 칸보다 긴 글은 왼쪽으로 흐른다
export function dots(font, rows, now) {
  const out = new Map(); let runs = false;
  for (const { y, cells } of rows) for (const { s, x, w, c, spread } of cells) {
    const g = [...s], full = width(s), over = full > w, loop = full + 32, off = over ? Math.floor(now / 70) % loop : 0; runs ||= over;
    const gap = !over && spread > full && g.length > 1 ? (spread - full) / (g.length - 1) : 0;
    if (!out.has(c)) out.set(c, []); const put = out.get(c);
    let p = 0;
    for (const ch of g) {
      const hex = font[ch] ?? font[' '], n = hex.length / 16, cw = n * 4;
      for (let r = 0; r < 16; r++) { const v = parseInt(hex.slice(r * n, r * n + n), 16); if (v) for (let b = 0; b < cw; b++) if (v >> (cw - 1 - b) & 1) for (const d of over ? [0, loop] : [0]) { const px = Math.round(p) + b - off + d; if (px >= 0 && px < w) put.push([x + px, y + 1 + r]); } }
      p += cw + gap;
    }
  }
  return { out, runs };
}
export const say = list => list.map(t => `${t.dest}${t.kind ? ' ' + t.kind : '행'} ${status(t).join(' ')}`).join(', ');
const M = 5; // 테두리 여백(점)
export function paint(cv, font, list, now) {
  const k = cv.clientWidth * Math.min(devicePixelRatio || 1, 3) / (W + 2 * M), cw = Math.round((W + 2 * M) * k), ch = Math.round((H + 2 * M) * k), g = cv.getContext('2d');
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, cw, ch);
  const { out, runs } = dots(font, sheet(list, now), now), r = k * .46, fill = (c, ps) => { g.fillStyle = c; g.beginPath(); for (const [x, y] of ps) { const X = (x + M + .5) * k, Y = (y + M + .5) * k; g.moveTo(X + r, Y); g.arc(X, Y, r, 0, 7); } g.fill(); };
  if (k >= 3) { const off = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) off.push([x, y]); fill('#17191b', off); } // 꺼진 점
  for (const [c, ps] of out) fill(c, ps);
  return runs;
}
// 시각표만 있는 때에는 그 뒤 열차도 채운다
export function fillPlan(tt, line, station, list, now) {
  while (list.length && list.length < 3 && list.every(t => t.plan)) { const last = list.at(-1), n = nextTrains(tt, line, station, last.eta + 1e3, now).find(p => p.dir === last.dir); if (!n) break; list = [...list, n]; }
  return list;
}
