// 코레일 승강장 전광판. 글자마다 16x16 점을 찍어 그린다
import { nextTrains } from './tt.js';
export const W = 240, H = 54; // 가로 15자, 세로 3줄(줄마다 18점)
const O = '#ff9c2e', G = '#23e25b', R = '#ff2f3f', width = s => [...s].reduce((a, c) => a + (c.charCodeAt(0) > 0x2000 ? 16 : 8), 0);
const cell = (s, x, w, c, spread = 0) => ({ s, x, w, c, spread });
const ahead = n => n === 1 ? '전 역' : n === 2 ? '전전 역' : `${n}전 역`; // 몇 역 앞인지. 오른쪽에 맞추면 '전'과 '역'이 줄마다 위아래로 맞는다
const NAME = { 서울: '서울역', 가산디지털단지: '가산Digi', 디지털미디어시티: 'D.M.C.' }; // 전광판에서 쓰는 역 이름
// 상태는 실물처럼 '당역 도착'과 '전역 출발' 둘만 쓴다. 역에 들어오는 중이면 아직 '전역 출발'이다
const act = t => t.plan || t.parked && t.stops !== 0 ? '' : t.stops === 0 ? (t.state === '진입' ? '출발' : '도착') : t.stops === 1 && t.state === '전역 출발' ? '출발' : '';
// 열차 하나 -> 지금 있는 역(초록), 상태나 몇 역 앞인지(빨강)
export function status(t) {
  if (act(t)) return act(t) === '도착' ? ['당역', '도착'] : ['전역', '출발'];
  return [NAME[t.at] ?? (t.at ?? '').slice(0, 5), // 긴 이름은 다섯 글자에서 자른다
    t.stops === null || t.stops === undefined ? '운행' : ahead(t.stops)];
}
const right = s => { const w = Math.max(40, width(s)); return cell(s, W - w, w, R, w); }; // '도착'·'출발'도 '전 역'과 줄을 맞춘다
// 행선지 뒤에 붙는 말. 1호선에서 영등포가 종점인 것은 광명에서 오는 네 칸짜리 셔틀뿐이고, 실물도 '영등포 4량'으로 적는다. ITX는 '춘천 8량'이다
const itx = t => /^ITX/.test(t.kind), tail = t => itx(t) ? '8량' : t.end ? '' : t.kind || (t.line === 0 && t.dest === '영등포' ? '4량' : '행');
// 전광판 한 장(같은 방향 열차 셋까지)의 글자 배치. 열차가 바로 앞 역까지 오면 안내 글과 번갈아 보인다
// 급행이면 다음에 서는 역도 알린다
export function sheet(list, now, page = Math.floor(now / 4e3)) {
  const t = list[0], pages = [null], line = (y, parts) => {
    let x = Math.max(0, Math.floor((W - parts.reduce((a, [s, , w]) => a + (w ?? width(s)), 0)) / 2));
    return { y, cells: parts.map(([s, c, w = width(s)]) => { const r = cell(s, x, w, c, w); x += w; return r; }) };
  };
  // 안내 문구는 실물을 따른다: 전역 출발 -> 들어오고 있습니다 -> 도착하고 있습니다, 승차 안내, 막차 안내
  if (t && act(t)) {
    const k = tail(t), c = t.kind && !itx(t) ? R : O, dest = [t.dest + ' ', O], top = line(0, [['이번열차 : ', G], dest, [k, c]]), comes = t.stops === 0;
    pages.push(comes ? [top, line(27, [['열차가 ', G], [t.state === '진입' ? '들어오고 ' : '도착하고 ', R], ['있습니다', G]])]
      : [top, line(18, [dest, [k + ' ', c], ['열차가', R]]), line(36, [['전역을 ', R], ['출발하였습니다', G]])]);
    if (comes && !t.end) pages.push([top, line(18, [['질서있게 ', O], ['승차하여', R]]), line(36, [['주시기 바랍니다', G]])]);
    if (t.last) pages.push([top, line(18, [['이번열차는 오늘의', G]]), line(36, [['마지막 ', O], ['열차입니다', R]])]);
  }
  if (t?.kind && !itx(t) && t.halt) pages.push([line(0, [['이번열차 : ', G], [t.dest + ' ', O], [t.kind, G]]), line(18, [['다음에 ', O], ['정차하는 ', R], ['역은', G]]), line(36, [[t.halt, O, Math.max(48, width(t.halt))], [' 역입니다', G]])]);
  const show = pages[page % pages.length]; if (show) return show;
  return list.slice(0, 3).map((t, i) => {
    const [place, state] = status(t), k = tail(t), kw = width(k);
    return { y: i * 18, cells: [cell(NAME[t.dest] ?? t.dest, 0, 84 - kw, O, 48), cell(k, 88 - kw, kw, t.kind && !itx(t) ? R : O), cell(place, 96, 80, G, 80), right(state)] };
  });
}
// 켜진 점의 자리. 칸보다 긴 글은 왼쪽으로 흐른다
export function dots(font, rows, now) {
  const out = new Map(); let runs = false;
  for (const { y, cells } of rows) for (const { s, x, w, c, spread } of cells) {
    const g = s.match(/[A-Z]\.|./gu) ?? [], full = width(s), over = full > w, loop = full + 32, off = over ? Math.floor(now / 70) % loop : 0; runs ||= over;
    const gap = !over && spread > full && g.length > 1 ? (spread - full) / (g.length - 1) : 0;
    if (!out.has(c)) out.set(c, []); const put = out.get(c);
    let p = 0;
    for (const part of g) { for (const ch of part) {
      const hex = font[ch] ?? font[' '], n = hex.length / 16, cw = n * 4;
      for (let r = 0; r < 16; r++) { const v = parseInt(hex.slice(r * n, r * n + n), 16); if (v) for (let b = 0; b < cw; b++) if (v >> (cw - 1 - b) & 1) for (const d of over ? [0, loop] : [0]) { const px = Math.round(p) + b - off + d; if (px >= 0 && px < w) put.push([x + px, y + 1 + r]); } }
      p += cw;
    } p += gap; }
  }
  return { out, runs };
}
export const say = list => list.map(t => `${t.dest}${tail(t) === '행' ? '행' : (' ' + tail(t)).trimEnd()} ${status(t).join(' ').replace('전 역', '전역')}`).join(', ');
const M = 5; // 테두리 여백(점)
const OFF = new Map();
export function plot(cv, W, H, out) {
  const k = cv.clientWidth * Math.min(devicePixelRatio || 1, 3) / (W + 2 * M), cw = Math.round((W + 2 * M) * k), ch = Math.round((H + 2 * M) * k), g = cv.getContext('2d');
  if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
  const r = k * .46, paintOn = g => { g.fillStyle = '#0b0c0d'; g.fillRect(0, 0, cw, ch); }, fill = (c, ps, q = g) => { q.fillStyle = c; q.beginPath(); for (const [x, y] of ps) { const X = (x + M + .5) * k, Y = (y + M + .5) * k; q.moveTo(X + r, Y); q.arc(X, Y, r, 0, 7); } q.fill(); };
  // 꺼진 점은 늘 같으므로 한 번만 그려 두고 쓴다
  const id = `${cw}x${ch}x${W}`; let bg = OFF.get(id);
  if (!bg) { bg = document.createElement('canvas'); bg.width = cw; bg.height = ch; const b = bg.getContext('2d'); paintOn(b); if (k >= 3) { const off = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) off.push([x, y]); fill('#17191b', off, b); } if (OFF.size > 5) OFF.clear(); OFF.set(id, bg); }
  g.drawImage(bg, 0, 0);
  for (const [c, ps] of out) fill(c, ps);
}
export function paint(cv, font, list, now) { const { out, runs } = dots(font, sheet(list, now), now); plot(cv, W, H, out); return runs; }
// 시각표만 있는 때에는 그 뒤 열차도 채운다
export function fillPlan(tt, line, station, list, now) {
  while (list.length && list.length < 3 && list.every(t => t.plan)) { const last = list.at(-1), n = nextTrains(tt, line, station, last.eta + 1e3, now).find(p => p.dir === last.dir); if (!n) break; list = [...list, n]; }
  return list;
}
