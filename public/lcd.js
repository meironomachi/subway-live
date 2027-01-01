// 서울교통공사 승강장 화면. 1~4호선은 방향마다 한 장, 5~8호선은 두 방향을 한 장에 담는다
import { LOOP, bound, clock, dayType, midnight, sign } from './tt.js';
import { glide, id } from './glide.js';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), name = k => sign(k, on); let on = 0; // on: 지금 그리는 노선
// 긴 역명은 뜻이 끊기는 곳에서 줄을 바꾼다
const CUT = /^(동대문역사|디지털|구로|가산|부천|성신여대|정부과천|월드컵|어린이|신대방|총신대입구|장자호수|암사역사|남한산성)(문화공원|미디어시티|디지털단지|종합운동장|입구|청사|경기장|대공원|삼거리|공원|\(이수\))$/;
export const fold = (k, from = 6) => { const n = name(k), m = n.length >= from && n.match(CUT); return m ? `${esc(m[1])}<br>${esc(m[2])}` : esc(n); };
// 이 역으로 오는 길. path[0]이 이 역, path[1]이 바로 앞 역. next는 다음 역
export function road(tt, line, station, dir, t, far = 3) {
  const me = tt.n.indexOf(station), at = tt.n.indexOf(t?.at), dest = tt.n.indexOf(t?.dest); let best = null;
  for (const p of tt.t) {
    if (p.k) continue;
    const ring = line === 1 && p.s.length > 9 && p.s[0] === p.s.at(-1), s = ring ? p.s.slice(0, -1) : p.s, n = s.length;
    s.forEach((x, i) => {
      if (x !== me || !ring && i === n - 1) return;
      const next = tt.n[s[(i + 1) % n]]; if ((line === 5 && station === LOOP[5] ? next : String(p.w)) !== dir) return;
      const path = Array.from({ length: far + 1 }, (_, d) => ring ? tt.n[s[(i - d + n) % n]] : i - d < 0 ? '' : tt.n[s[i - d]]);
      const score = (at >= 0 && path.includes(t.at) ? 1e4 : 0) + (dest >= 0 && s.indexOf(dest, i + 1) > 0 ? 1e3 : 0) + (ring ? 500 : 0) + path.filter(Boolean).length * 10 + p.wk.length / 100;
      if (!best || score > best.score) best = { score, path, next };
    });
  }
  return best ?? { path: [station, ...Array(far).fill('')], next: '' };
}
const mins = (t, now) => Math.max(1, Math.round((t.eta - now) / 60e3));
const wait = (t, now) => t.eta === null ? `${t.stops}역 전` : mins(t, now) < 60 ? `${mins(t, now)}분 후` : `${Math.floor(mins(t, now) / 60)}시간 ${mins(t, now) % 60}분 후`;
// 길 위의 자리(역 수). 막 떠난 열차는 조금 앞으로 옮긴다. 길 밖이면 null
export function spot(path, t) {
  if (t.plan && !t.stops) return null;
  const d = t.stops === 0 ? 0 : path.indexOf(t.at); return d < 0 ? null : t.state === '전전역 출발' ? 1.7 : d > 0 && /출발$/.test(t.state) ? d - .3 : d;
}
// 열차 그림. 가로 자리는 b + m × 남은 역 수(%)
export const slot = (key, t, d, b, m, html) => `<div class="car" data-k="${esc(`${key}|${id(t)}`)}" data-d="${d}" data-b="${b}" data-m="${m}" style="left:${b + m * d}%">${html}</div>`;
const car = (key, t, d, b, m) => slot(key, t, d, b, m, tag(t));
// 그림을 제자리로 천천히 옮긴다. 아직 움직이는 것이 있으면 true
export function drive(root, now) { let run = false; for (const c of root.querySelectorAll('.car')) { const to = +c.dataset.d, d = glide(c.dataset.k, to, now, to === 0 ? .12 : .06); c.style.left = `${+c.dataset.b + c.dataset.m * d}%`; if (Math.abs(d - to) > .001) run = true; } return run; }
const tag = t => `<b>${esc(bound(t.dest))}</b><i>${esc(t.no || (t.kind || '일반'))}</i>`;
// 1~4호선. EN은 역 이름 -> 로마자
export function wide(tt, line, station, list, now, color, EN) {
  on = line;
  const [a, b] = list, { path, next } = road(tt, line, station, list.dir, a), kind = t => line === 0 || line === 3 ? `<em${t.kind ? ' class="x"' : ''}>${esc(t.kind || '일반')}</em>` : '', to = t => `<b>${esc(bound(t.dest))}</b>`;
  // 문구는 '○○행 열차 / 전역 출발'과 '당역 도착' 둘. 들어오는 중이면 아직 '전역 출발'이다(코레일 전광판과 같다)
  const here = a.stops === 0 && !a.plan && !a.parked, first = here && a.state !== '진입' ? [' 열차', '당역 도착'] : here || a.stops === 1 && a.state === '전역 출발' ? [' 열차', '전역 출발'] : ['', `${wait(a, now)} 도착 예정`];
  const x = d => 91 - d * 27.3, run = list.map(t => ({ t, d: spot(path, t) })).filter(r => r.d !== null).reverse();
  return `<div class="lcd w" style="--l:${color}"><div class="hd"><span>서울교통공사<small>Seoul Metro</small></span><strong${name(station).length > 6 ? ' class="long"' : ''}>${fold(station, 7)}<small>${esc(EN[name(station)] ?? '')}</small></strong><span${name(next).length > 5 ? ' class="long"' : ''}>${next ? `${fold(next, 7)}역 방면<small>to ${esc(EN[name(next)] ?? '')}</small>` : ''}</span></div>
<p class="a">${kind(a)}${to(a)}${first[0]}<br>${first[1]}</p><p class="b">${b ? `${kind(b)}${to(b)} ${wait(b, now)} 도착 예정` : ''}</p>
<div class="rail${path.some(n => name(n).length > 6) ? ' two' : ''}">${path.map((n, d) => n ? `<span class="${d ? '' : 'me'}" style="left:${x(d)}%">${fold(n, 7)}</span>` : '').join('')}${[2.5, 1.5, .5].map(d => `<u style="left:${x(d)}%">»»</u>`).join('')}${run.map(r => car(`${line}|${station}|${list.dir}`, r.t, r.d, 91, -27.3)).join('')}</div></div>`;
}
// 1~4호선 대합실 화면. 구로디지털단지역(2호선) 현장 사진을 보고 새로 그렸다(사진은 쓰지 않음)
// 글자는 누르지 않고 자간을 그대로 둔다. 자리가 모자라면 크기만 줄인다. 너비는 서울남산체의 실제 글자 너비(em)로 센다
const em = s => [...s].reduce((a, c) => a + (c > '\u2000' ? .9 : c === ' ' ? .33 : c === ':' ? .41 : /[()]/.test(c) ? .384 : .552), 0), fit = (s, size, max) => Math.min(size, max / em(s));
// y 는 글자 가운데의 높이다. 크기가 달라도, 화면이 바뀌어도 줄의 높이가 같다
const press = (s, x, y, size, max, cls, anchor = 'middle') => base(s, x, +(y + fit(s, size, max) * .36).toFixed(1), size, max, cls, anchor);
const base = (s, x, y, size, max, cls, anchor) => `<text class="${cls}" x="${x}" y="${y}" font-size="${+fit(s, size, max).toFixed(1)}" text-anchor="${anchor}">${esc(s)}</text>`;
// 긴 역명은 두 줄로 나눈다
const split = s => { const m = s.match(/^(.+?)(역 방향|역|행)$/), [a, b] = fold(m ? m[1] : s, 6).split('<br>'); return b ? [a, b + (m ? m[2] : '')] : [s]; };
const two = (l, x, y, size, max, cls) => l.length > 1 ? press(l[0], x, y - size * .44, size * .8, max, cls) + press(l[1], x, y + size * .44, size * .8, max, cls) : press(l[0], x, y, size, max, cls);
const top = now => { const k = new Date(now + 9 * 3600e3); return `${press('서울교통공사', 40, 57, 32, 230, 'g', 'start')}${press(clock(now), 500, 58, 62, 200, 'g')}${press(`${k.getUTCFullYear()}년 ${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일(${'일월화수목금토'[k.getUTCDay()]}요일)`, 965, 58, 28, 340, 'g', 'end')}`; };
// 열차가 있는 역과 '도착'·'출발'. 들어오는 중이면 아직 앞 역을 떠난 것으로 적는다
export function place(path, station, t) {
  if (t.plan && !t.at) return [clock(t.eta), '도착 예정'];
  const at = t.stops === 0 ? station : t.at === station ? path[1] : t.at, i = path.indexOf(at), before = path[i + 1];
  if (t.state === '전전역 출발' && path[2]) return [`${name(path[2])}역`, '출발'];
  if (/진입$/.test(t.state) && i >= 0 && before) return [`${name(before)}역`, '출발'];
  return at ? [`${name(at)}역`, /출발$/.test(t.state) && t.stops ? '출발' : '도착'] : ['', ''];
}
// 2호선만 '○○역 방향'이고, 다른 노선은 행선지를 그대로 적는다. 들어오는 중이면 '열차 접근 중', 닿으면 '당 역 도 착'을 가운데에 크게 띄운다
export const heading = (line, next, t) => line === 1 ? `${name(next)}역 방향` : bound(t.dest);
// 첫차·막차 화면. 이 방향 모든 행선지의 첫차는 이른 것부터, 막차는 늦은 것부터 적는다. 낮에만 있는 행선지는 뺀다. 새벽 4시까지는 전날로 본다
const ends = (tt, station, dir, day) => {
  const me = tt.n.indexOf(station), at = new Map();
  for (const p of tt.t) { const i = p.s.lastIndexOf(me); if (String(p.w) !== String(dir) || i < 0 || i === p.s.length - 1) continue; const to = p.d ?? tt.n[p.s.at(-1)]; for (const [t0, f] of p[day]) { const t = t0 + p.p[f][i], a = at.get(to) ?? [t, t]; at.set(to, [Math.min(a[0], t), Math.max(a[1], t)]); } }
  return [...at];
};
const card = (what, day, rows) => ({ what, day: day === 'wk' ? '평일' : '주말', rows: rows.sort((a, b) => a[1] - b[1]).map(([to, s]) => [to, clock(s * 1e3 - 9 * 3600e3)]) });
export function lasts(tt, station, dir, now) { const day = dayType(midnight(now - 4 * 3600e3)), c = card('막차', day, ends(tt, station, dir, day).map(([to, a]) => [to, a[1]]).filter(r => r[1] >= 20 * 3600)); return { ...c, rows: c.rows.reverse() }; }
// 낮 12시가 지나면 다음 날 첫차를 알린다. 출근 시간에 중간에서 끊는 열차(8시 뒤)는 첫차로 보지 않는다
export function firsts(tt, station, dir, now) { const day = dayType(midnight(now + 12 * 3600e3)); return card('첫차', day, ends(tt, station, dir, day).map(([to, a]) => [to, a[0]]).filter(r => r[1] < 8 * 3600)); }
// 열차 안내 15초 뒤에 첫차나 막차를 5초씩 끼운다. 한 번에 행선지 둘씩, 다음 차례에는 다음 둘
const INFO = 15e3, LAST = 5e3;
export function turn(cards, now) {
  if (now % (INFO + LAST) < INFO) return null;
  const pages = cards.flatMap(c => Array.from({ length: Math.ceil(c.rows.length / 2) }, (_, i) => ({ ...c, rows: c.rows.slice(i * 2, i * 2 + 2) })));
  return pages.length ? pages[Math.floor(now / (INFO + LAST)) % pages.length] : null;
}
const ROW = [192, 322]; // 두 줄의 높이
const final = ({ what, day, rows }) => {
  const names = rows.map(([to]) => /순환$/.test(to) ? [to, ''] : [to, '행']), z = Math.min(...names.map(([a]) => fit(a, 76, 300))), small = z * .62;
  return press(what, 170, 225, 96, 260, '') + press(`(${day})`, 170, 300, 42, 200, 'n') + rows.map(([, at], i) => {
    const y = rows.length > 1 ? ROW[i] : (ROW[0] + ROW[1]) / 2, [a, b] = names[i], w = em(a) * z, x = 540 - (w + (b ? 14 + em(b) * small : 0)) / 2;
    return press(a, x, y, z, 400, 'y', 'start') + (b ? base(b, x + w + 14, +(y + z * .36).toFixed(1), small, 99, 'y', 'start') : '') + press(at, 965, y, 70, 230, 'n', 'end');
  }).join('');
};
export function hall(tt, line, station, list, now, color, last = turn([lasts(tt, station, list.dir, now), firsts(tt, station, list.dir, now)], now)) {
  on = line;
  const { path, next } = road(tt, line, station, list.dir, list[0], 5), near = path.slice(0, 4), x = d => 91 - d * 27.3, run = list.map(t => ({ t, d: spot(near, t) })).filter(r => r.d !== null).map(r => ({ ...r, d: r.t.stops === 0 && r.t.state === '진입' ? .3 : r.d % 1 ? Math.ceil(r.d) - .45 : r.d })).reverse(); // 떠난 열차는 역과 역 가운데쯤에 둔다
  const a = list[0], here = a.stops !== 0 || a.plan || a.parked ? '' : a.state === '진입' ? '열차 접근 중' : '당 역 도 착';
  if (here || !a.plan && !a.parked && a.stops === 1 && a.state === '전역 출발') last = null; // 전역을 떠난 때부터는 막차를 띄우지 않고 열차만 알린다
  // 한 줄 안에서는 글자 크기를 같게 한다
  const row = (t, y) => { if (!t) return ''; const [p, s] = place(path, station, t), c = [[split(heading(line, next, t)), 212, 385, 'y'], [split(p), 610, 350, ''], [[s], 893, 180, '']], z = Math.min(...c.map(([l, , max]) => l.length > 1 ? Math.min(...l.map(v => fit(v, 53, max))) / .8 : fit(l[0], 66, max))); return c.map(([l, x, max, k]) => two(l, x, y, z, max, k)).join(''); };
  const say = last ? `${last.what}(${last.day}) ${last.rows.map(([to, at]) => `${bound(to)} ${at}`).join(', ')}` : here ? `${heading(line, next, a)} ${here === '당 역 도 착' ? '당역 도착' : here}` : list.slice(0, 2).map(t => [heading(line, next, t), ...place(path, station, t)].join(' ')).join(', ');
  return `<div class="lcd w hl" style="--l:${color}"><svg viewBox="0 0 1000 395" role="img" aria-label="${esc(say)}">${top(now)}${last ? final(last) : here ? press(heading(line, next, a), 500, ROW[0], 96, 900, 'y') + press(here, 500, ROW[1], 96, 900, '') : row(a, ROW[0]) + row(list[1], ROW[1])}</svg>
<div class="rail${near.some(n => name(n).length > 6) ? ' two' : ''}"><u>${[-1, 0, 1, 2, 3].map(d => `<s style="left:${9.1 + d * 27.3}%"><svg viewBox="0 0 150 34"><path d="M4 7l11 10-11 10M41 7l11 10-11 10M78 7l11 10-11 10M115 7l11 10-11 10"/></svg></s>`).join('')}</u>${near.map((n, d) => n ? `<span class="${d ? '' : 'me'}" style="left:${x(d)}%">${fold(n, 7)}</span>` : '').join('')}${run.map(r => car(`${line}|${station}|${list.dir}|h`, r.t, r.d, 91, -27.3)).join('')}</div></div>`;
}
// 5~8호선의 도착 표시. '전역 출발' 다음은 '당역 도착'이다. 자료는 30초마다 오므로, 도착 예정 시각이 되면 다음 자료를 기다리지 않고 도착으로 바꾼다
const STAY = 45e3; // 도착 표시를 두는 시간. 지나면 다음 열차로 넘어간다
export function arrive(t, prev, now) {
  if (t.plan || t.parked || t.eta === null) return t.stops === 0 && t.state === '진입' && prev ? { ...t, stops: 1, at: prev, state: '전역 출발' } : t;
  const left = t.eta - now, coming = t.stops === 1 && t.state === '전역 출발', entering = t.stops === 0 && t.state === '진입'; // 들어오기 시작한 열차는 예정보다 조금 먼저 닿는다
  if (coming && left <= 0 || entering && left <= 12e3) return left < -STAY ? null : { ...t, stops: 0, state: '도착' };
  return entering && prev ? { ...t, stops: 1, at: prev, state: '전역 출발' } : t;
}
// 5~8호선. 왼쪽 칸은 왼쪽에서 오는 열차, 오른쪽 칸은 오른쪽에서 오는 열차
export function pair(tt, line, station, lists, now, color) {
  on = line;
  lists = lists.map(l => { const prev = road(tt, line, station, l.dir, l[0], 1).path[1], r = l.map(t => prev && t.stops === 1 && t.at === station ? { ...t, at: prev } : t), a = r.map(t => arrive(t, prev, now)).filter(Boolean); return Object.assign(a.length ? a : r, { dir: l.dir, down: l.down }); });
  const down = lists.find(l => l.down) ?? null, up = lists.find(l => l !== down) ?? null, R = l => l ? road(tt, line, station, l.dir, l[0], 1) : null, rd = R(down), ru = R(up);
  const k = new Date(now + 9 * 3600e3), date = `${k.getUTCMonth() + 1}.${k.getUTCDate()}.(${'일월화수목금토'[k.getUTCDay()]})`;
  const half = l => {
    if (!l) return '<div class="h"></div>'; const t = l[0], here = t.stops === 0 && !t.plan && !t.parked, two = t.state === '전전역 출발' ? road(tt, line, station, l.dir, t, 2).path[2] : '', place = here ? station : two || t.at;
    const state = here ? (t.state === '진입' ? '진입' : '도착') : t.plan && !t.stops ? '' : /(출발|진입)$/.test(t.state) ? t.state.slice(-2) : '도착', m = t.eta === null ? null : mins(t, now);
    return `<div class="h"><h3>${esc(t.dest.replace(/^(.)(.)$/, '$1 $2'))}<small>${bound(t.dest) === t.dest ? '' : '행'}</small></h3><p class="p${here ? ' here' : ''}${place && name(place).length > 4 ? ' long' : ''}">${place && state ? `<b>${fold(place)}</b> <i>${state}</i>` : ''}</p>${here || m === null ? '' : `<p class="m"><b>${m < 60 ? m : Math.floor(m / 60)}</b><span>${m < 60 ? '' : `시간 ${m % 60}`}분후<br>도착예정</span></p>`}</div>`;
  };
  const gap = name(station).length > 4 ? 16 : 12; // 이름이 길면 가운데 역 표시가 넓어진다
  const cars = [[down, rd, -1], [up, ru, 1]].flatMap(([l, r, side]) => l ? l.map(t => [t, spot(r.path, t)]).filter(a => a[1] !== null && a[1] <= 1).slice(0, 1).map(([t, d]) => car(`${line}|${station}|${l.dir}`, t, d, 50 + side * gap, side * (39 - gap))) : []).join('');
  const left = rd?.path[1] || ru?.next || '', right = ru?.path[1] || rd?.next || '';
  return `<div class="lcd p2" style="--l:${color}">${half(down)}<div class="mid"><span>서울교통공사<small>Seoul Metro</small></span><time>${k.toISOString().slice(11, 16)}<small>${date}</small></time></div>${half(up)}<div class="rail"><span style="left:3%">${esc(name(left))}</span><span class="r" style="right:3%">${esc(name(right))}</span><strong>${fold(station)}</strong>${cars}</div></div>`;
}
