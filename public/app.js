import { patch } from './patch.js';
import { berth, settle as arrived } from './berth.js';
import { close, NOAPI, when, where, rows, length } from './format.js';
import { timetable, clock, bound, LOOP, directionOf, loopName, sign, ISU } from './tt.js';
import { board, boards } from './board.js';
import { paint, say } from './led.js';
import { hall, drive, wide, pair } from './lcd.js';
import { LRT, lrt, gtx } from './lrt.js';
import { trainLink } from './train.js';
import { paint9, passing, say9, sides, stops3 } from './led9.js';
import { findRoutes } from './route.js';
const $ = id => document.getElementById(id), stage = $('stage'), info = $('info');
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
window.started = true; try { sessionStorage.removeItem('retry'); } catch {} // index.html 의 다시 불러오기를 끈다
const DEMO = new URLSearchParams(location.search).has('demo'), EVERY = 30e3, FAST = 10e3, IDLE = 5 * 60e3;
const label = k => k.split('|')[0], full = k => label(k) + '역';
const seen = new Map(); // 역에 닿은 열차(berth.js). raw 는 받은 그대로, trains 는 그 열차를 붙들어 둔 것
let touched = Date.now(); // 하루 조회 한도를 아끼려고, 5분 동안 만지지 않으면 실시간 조회를 쉰다
for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => { touched = Date.now(); }, { passive: true, capture: true });
let svg, vb, all, DATA, pts = [], cur = null, trains = null, raw = null, note = '', skew = 0, asked = 0, seq = 0;

// ---- 지도 ----
// 움직이는 동안에는 화면보다 크게 그려 둔 그림을 옮기기만 하고(글자 수백 개를 매번 다시 그리면 끊긴다), 멈추면 한 번 또렷하게 다시 그린다
const PAD = innerWidth < 760 ? .5 : .25; let drawn = null, frame = 0, rest = 0, flight = 0;
function commit() { drawn = { ...vb }; svg.setAttribute('viewBox', `${vb.x - PAD * vb.w} ${vb.y - PAD * vb.h} ${vb.w * (1 + 2 * PAD)} ${vb.h * (1 + 2 * PAD)}`); svg.style.transform = ''; }
function show() {
  frame = 0; const o = drawn, k = o && o.w / vb.w, in1 = (a, b, o1, o2) => a >= o1 - PAD * o2 && a + b <= o1 + o2 * (1 + PAD);
  if (!o || k > 4 || Math.abs(o.h / o.w - vb.h / vb.w) > 1e-4 || !in1(vb.x, vb.w, o.x, o.w) || !in1(vb.y, vb.h, o.y, o.h)) { commit(); return; }
  const z = stage.clientWidth / vb.w; svg.style.transform = `translate(${PAD * stage.clientWidth + (o.x - PAD * o.w - vb.x) * z}px,${PAD * stage.clientHeight + (o.y - PAD * o.h - vb.y) * z}px) scale(${k})`;
}
const settle = () => { clearTimeout(rest); rest = setTimeout(() => { if (ptr.size || flight) settle(); else if (svg.style.transform) commit(); }, 220); };
const draw = () => { frame ||= requestAnimationFrame(show); settle(); };
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const land = () => { cancelAnimationFrame(flight); flight = 0; };
// 그 자리로 부드럽게 옮긴다. 아주 멀면 바로 간다
function fly(x, y, w) {
  land(); const a = { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2, w: vb.w }, t0 = performance.now(); if (calm.matches || !drawn || Math.hypot(x - a.x, y - a.y) > vb.w * 1.5) { look(x, y, w); return; }
  const step = t => { const p = Math.min(1, Math.max(0, (t - t0) / 260)), q = 1 - (1 - p) ** 3; look(a.x + (x - a.x) * q, a.y + (y - a.y) * q, a.w + (w - a.w) * q); flight = p < 1 ? requestAnimationFrame(step) : 0; };
  flight = requestAnimationFrame(step);
}
function clamp() { vb.x = Math.min(Math.max(vb.x, all[0] - vb.w / 2), all[0] + all[2] - vb.w / 2); vb.y = Math.min(Math.max(vb.y, all[1] - vb.h / 2), all[1] + all[3] - vb.h / 2); }
function look(x, y, w) { const h = w * stage.clientHeight / stage.clientWidth; vb = { x: x - w / 2, y: y - h / 2, w, h }; clamp(); draw(); }
function zoom(f, px, py) {
  const most = Math.max(all[2], all[3] * stage.clientWidth / stage.clientHeight), w = Math.min(Math.max(vb.w * f, 160), most), k = w / vb.w;
  vb.x += vb.w * (1 - k) * px / stage.clientWidth; vb.y += vb.h * (1 - k) * py / stage.clientHeight; vb.w = w; vb.h *= k; clamp(); draw();
}
const ptr = new Map(); let moved = 0, pinch = null;
stage.addEventListener('pointerdown', e => { land(); if (!ptr.size) moved = 0; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); pinch = null; stage.setPointerCapture(e.pointerId); $('q').blur(); });
stage.addEventListener('pointermove', e => {
  const p = ptr.get(e.pointerId); if (!p || !svg) return;
  const s = vb.w / stage.clientWidth, dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.hypot(dx, dy);
  if (ptr.size === 1) { if (moved > 6) { vb.x -= dx * s; vb.y -= dy * s; clamp(); draw(); } return; }
  moved = 99; const [a, b] = [...ptr.values()], n = { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  if (pinch && n.d) { zoom(pinch.d / n.d, n.x, n.y); const z = vb.w / stage.clientWidth; vb.x -= (n.x - pinch.x) * z; vb.y -= (n.y - pinch.y) * z; clamp(); draw(); }
  pinch = n;
});
stage.addEventListener('pointerup', e => {
  if (ptr.delete(e.pointerId) && moved <= 6 && svg) { // 손가락에서 가장 가까운 역
    const s = vb.w / stage.clientWidth, x = vb.x + e.clientX * s, y = vb.y + e.clientY * s;
    const n = pts.reduce((a, p) => { const d = Math.hypot(p.x - x, p.y - y); return d < a.d ? { d, p } : a; }, { d: Math.max(24 * s, 7) }).p;
    if (n) open(n.k);
  }
  pinch = null;
});
stage.addEventListener('pointercancel', e => { ptr.delete(e.pointerId); pinch = null; });
stage.addEventListener('wheel', e => { e.preventDefault(); land(); if (svg) zoom(Math.exp(e.deltaY * .0015), e.clientX, e.clientY); }, { passive: false });
addEventListener('resize', () => svg && look(vb.x + vb.w / 2, vb.y + vb.h / 2, vb.w));

// ---- 도착 정보 ----
const ERR = { nokey: '서버에 서울시 인증키가 아직 등록되지 않았습니다.', quota: '오늘 쓸 수 있는 실시간 조회를 모두 썼습니다.', upstream: '서울시 서버가 응답하지 않습니다.' };
// 동그라미 안에 들어가는 노선 이름. 네 글자부터 두 줄로 나눈다
const SHORT = { 9: ['경의', '중앙'], 10: ['경춘'], 11: ['수인', '분당'], 12: ['신분당'], 13: ['공항', '철도'], 14: ['서해'], 15: ['경강'], 16: ['GTX', 'A'], 17: ['인천1'], 18: ['인천2'], 19: ['의정부', '경전철'], 20: ['용인', '경전철'], 21: ['우이', '신설'], 22: ['신림'], 23: ['김포', '골드'] };
const ink = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)); return r * .299 + g * .587 + b * .114 > 165 ? '#17191c' : '#fff'; };
const badge = l => `<span class="o${l < 9 ? ' n' : (SHORT[l].some(x => x.length > 2) ? ' s' : '')}" style="--c:${DATA.lines[l][1]};--t:${ink(DATA.lines[l][1])}">${l < 9 ? l + 1 : SHORT[l].join('<br>')}</span>`;
let line = 0; const TT = new Map();
const need = l => { if (l === 16 || TT.has(l)) return; TT.set(l, null); timetable(l).then(t => { TT.set(l, t); render(); }).catch(() => { TT.delete(l); }); };
// 실시간 열차를 먼저 쓰고, 실시간 정보가 없는 방향은 시각표로 채운다
function shownTrains(l, now) {
  const tt = TT.get(l); if (DEMO || !tt) return trains ? rows(trains, l, now) : [];
  if (!trains && !note && !NOAPI.includes(l)) return [];
  return board(tt, l, cur, trains ?? [], now, asked + skew);
}
// 전광판. 넓은 화면에서는 오른쪽에 이 역의 모든 노선을, 좁은 화면에서는 전광판 단추를 켰을 때 도착 목록 대신 고른 노선만 띄운다
const boardsBox = $('boards'), WIDE = matchMedia('(min-width:1000px)'), blocks = new Map(); let led = localStorage.getItem('led') === '1', font = null, ledTimer = 0, shownHead = '', shownMain = '', opened = 0, pending = false;
const dock = () => (WIDE.matches ? document.body : info).append(boardsBox); dock(); WIDE.onchange = () => { dock(); if (cur) render(); };
const getFont = () => { if (font === null) { font = 0; Promise.all(['led.json', 'led9.json', 'en.json'].map(u => fetch(u).then(r => { if (!r.ok) throw 0; return r.json(); }))).then(f => { font = f; render(); }).catch(() => { font = null; }); } return font; };
let inside = false; try { inside = localStorage.getItem('hall') === '1'; } catch {} // 1~4호선: 승강장 화면 대신 대합실 화면
boardsBox.onclick = e => { const b = e.target.closest('.sw button'); if (!b) return; inside = b.dataset.h === '1'; try { localStorage.setItem('hall', inside ? '1' : '0'); } catch {} render(); };
$('rows').onclick = e => { if (!e.target.closest('.ledb')) return; led = !led; try { localStorage.setItem('led', led ? '1' : '0'); } catch {} render(); };
function light() {
  clearTimeout(ledTimer); if (boardsBox.hidden) return; if (ptr.size && moved > 6) { ledTimer = setTimeout(light, 120); return; } let runs = false; const n = Date.now() + skew;
  for (const b of blocks.values()) for (const [i, cv] of [...b.el.querySelectorAll('canvas.led')].entries()) { const s = b.sheets[i]; if (s) runs = (s.w === undefined ? paint(cv, font[0], s, n) : paint9(cv, font[0], font[1], TT.get(8), s.w, b.k, s, n)) || runs; }
  runs = drive(boardsBox, Date.now()) || runs; if (runs && !document.hidden) ledTimer = setTimeout(light, 70);
}
const isMetro = (l, op) => op === 'sm' && l < 8, hasBoard = ([l, op]) => op === 'kr' || l === 8 || isMetro(l, op) || LRT.includes(l);
// 노선 하나의 전광판. 보일 열차가 없으면 null
function oneBoard([l, op], now) {
  const tt = TT.get(l), metro = isMetro(l, op), tram = LRT.includes(l); if (l === 16 ? !trains : !tt || !shownTrains(l, now).length) return null;
  let sheets = l === 16 ? gtx(cur, trains) : boards(tt, l, cur, trains ?? [], now, asked + skew, l === 8 || metro || tram);
  if (tram && l !== 16) for (const s of sheets) s.dir = s.d ?? directionOf(tt, l, cur, s[0]) ?? '0';
  if (l === 8) {
    for (const s of sheets) s.w = s.d ?? directionOf(tt, 8, cur, s[0]) ?? '1';
    sheets = sheets.map(s => { const more = express(now).filter(t => t.w === String(s.w)); return more.length ? Object.assign([...s, ...more].sort((a, b) => (a.eta ?? now) - (b.eta ?? now)).slice(0, 4), { w: s.w }) : s; });
  }
  if (metro) for (const s of sheets) { s.dir = s.d ?? directionOf(tt, l, cur, s[0]) ?? ''; s.down = s.some(t => t.dir === '하행') || s[0].plan && !sheets.some(x => x.some(t => t.dir === '하행')) && s === sheets.at(-1); if (l === 1) s.forEach((t, i) => { if (t.dest === '성수' && !t.plan) s[i] = { ...t, dest: loopName(tt, cur, t, now) }; }); }
  if (!sheets.length) return null; const color = DATA.lines[l][1];
  const html = tram ? lrt(l, tt, cur, sheets, now) : metro ? l < 4 ? `<div class="sw"><button data-h="0" aria-pressed="${!inside}">승강장</button><button data-h="1" aria-pressed="${inside}">대합실</button></div>${sheets.map(s => inside ? hall(tt, l, cur, s, now, color) : wide(tt, l, cur, s, now, color, font[2])).join('')}` : pair(tt, l, cur, sheets, now, color)
    : l === 8 ? sheets.map(s => `<div class="led9"><canvas class="led" role="img" aria-label="${esc(say9(s))}"></canvas><p>${stops3(tt, s.w, cur).map(n => `<span>${esc(label(n))}</span>`).join('')}</p></div>`).join('') : sheets.map(s => `<canvas class="led" role="img" aria-label="${esc(say(s))}"></canvas>`).join('');
  return { sheets, html };
}
function renderBoards(now, l) {
  const ls = DATA.stations[cur], mine = DEMO || !WIDE.matches && !led ? [] : ls.filter(a => hasBoard(a) && (WIDE.matches || a[0] === l)).sort((a, b) => (b[0] === l) - (a[0] === l)); // 고른 노선을 맨 위에
  const f = mine.length ? getFont() : 1; pending = Date.now() - opened < 4e3 && mine.some(([k]) => !f || !NOAPI.includes(k) && !trains && !note || k !== 16 && !TT.get(k));
  boardsBox.classList.toggle('old', pending); if (pending) return; // 새 역의 자료를 받는 동안은 앞 역의 전광판을 흐리게 남겨 둔다
  const got = f ? mine.filter(([k]) => NOAPI.includes(k) || trains || note).map(a => [a, oneBoard(a, now)]).filter(a => a[1]) : [];
  for (const [k, b] of blocks) if (!got.some(([a]) => a[0] === k)) { b.el.remove(); blocks.delete(k); }
  got.forEach(([[k, op], { sheets, html }], i) => {
    let b = blocks.get(k); if (!b) { b = { el: document.createElement('div'), html: '' }; blocks.set(k, b); }
    b.sheets = sheets; b.k = cur; b.el.className = `l ${op}`; b.el.style.setProperty('--c', DATA.lines[k][1]);
    const all = `${WIDE.matches && ls.length > 1 ? `<h3><i></i>${esc(DATA.lines[k][0])}</h3>` : ''}${html}`; if (b.html !== all) { b.html = all; patch(b.el, all); }
    if (boardsBox.children[i] !== b.el) boardsBox.insertBefore(b.el, boardsBox.children[i] ?? null);
  });
  boardsBox.hidden = !got.length; info.classList.toggle('lit', !!got.length && !WIDE.matches); if (got.length) light();
}
function render() {
  if (!cur) return; if (raw) trains = berth(seen, raw, Date.now() + skew); const now = Date.now() + skew, ls = DATA.stations[cur], [l, op] = ls.find(a => a[0] === line) ?? ls[0], live = !NOAPI.includes(l);
  const tabs = ls.length < 2 ? '' : ls.map(([k]) => `<button data-l="${k}" aria-pressed="${k === l}" aria-label="${esc(DATA.lines[k][0])}">${badge(k)}</button>`).join('');
  if ($('tabs').dataset.v !== cur) { $('tabs').dataset.v = cur; $('tabs').innerHTML = tabs; }
  for (const b of $('tabs').querySelectorAll('button')) b.setAttribute('aria-pressed', +b.dataset.l === l);
  ls.forEach(a => need(a[0])); // 노선을 바꿀 때 기다리지 않게 미리 받는다
  const g = shownTrains(l, now), plan = g.length && g.every(t => t.plan);
  const wait = live && !trains && !note || l !== 16 && TT.get(l) === null && !g.length;
  const body = g.length ? `<table>${g.map(t => `<tr><td>${esc(bound(t.dest))}${(l === 1 || LOOP[l] === cur) && (t.next || t.way) ? `<small>${esc(t.next ? t.next + ' 방면' : t.way.replace(/방면$/, ' 방면'))}</small>` : ''}${t.kind ? `<small class="ex">${esc(t.kind)}</small>` : ''}${t.last ? '<small class="last">막차</small>' : ''}${t.plan && !plan ? '<small>시간표</small>' : ''}</td><td>${when(t, now) === '곧 도착' ? `<span class="soon"><i style="animation-delay:-${Date.now() % 1600}ms"></i>곧 도착</span>` : esc(when(t, now))}</td><td>${esc(where(t, now))}</td></tr>`).join('')}</table>`
    : `<p${wait ? ' class="wait"' : ''}>${wait ? '불러오는 중' : l === 20 ? '시간표가 공개되지 않은 노선입니다. 시간대에 따라 4~10분 간격으로 다닙니다.' : '들어오는 열차 정보가 없습니다.'}</p>`;
  // 제목 줄은 바뀔 때만 다시 그린다. 매초 다시 그리면 누르는 사이에 단추가 사라진다
  const rail = trainLink(cur), head = `<div class="l ${op}" style="--c:${DATA.lines[l][1]}"><h2><i></i><span>${esc(DATA.lines[l][0])} ${esc(sign(cur, l))}역</span><div class="go">${rail ? `<a href="${rail}">기차</a>` : ''}${hasBoard([l, op]) ? '<button class="ledb">전광판</button>' : ''}</div></h2><div id="body"></div></div>`, main = `${body}${note && live ? `<p class="why">${esc(note)}</p>` : ''}`;
  if (shownHead !== head) { shownHead = head; $('rows').innerHTML = head; shownMain = ''; }
  $('rows').querySelector('.ledb')?.setAttribute('aria-pressed', led);
  if (shownMain !== main) { shownMain = main; patch($('body'), main); }
  renderBoards(now, l); ease();
  $('when').className = DEMO ? 'demo' : '';
  $('when').textContent = DEMO ? '예시입니다. 실제 운행 정보가 아닙니다.' : plan ? '시간표 기준' : g.length && isFinite(asked) ? new Date(asked).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul' }) + ' 기준' : '';
}
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) { line = +b.dataset.l; render(); boardsBox.scrollTop = 0; } };
// 화면 확인용 예시(?demo). 실제 운행과 관계없다
const ENDS = [['연천', '인천'], ['성수', '성수'], ['대화', '오금'], ['진접', '오이도'], ['방화', '마천'], ['응암', '신내'], ['장암', '석남'], ['별내', '모란'], ['개화', '중앙보훈병원'], ['문산', '용문'], ['춘천', '청량리'], ['청량리', '인천'], ['신사', '광교'], ['서울', '인천공항2터미널'], ['일산', '원시'], ['판교', '여주'], ['운정중앙', '서울'], , , , , ['북한산우이', '신설동'], ['샛강', '관악산']];
function demo(k) { return DATA.stations[k].flatMap(([l]) => (ENDS[l] ?? []).flatMap((dest, d) => dest === k ? [] : [230 + d * 65 + l * 11, 560 + d * 40 + l * 17].map(s => ({ line: l, dir: String(d), dest, eta: Date.now() + s * 1e3, stops: Math.max(1, Math.floor(s / 75)), state: '', msg: '', kind: '', last: false })))); }
// 9호선 급행이 서지 않는 역의 전광판: 양옆 급행역에서 지나갈 급행을 가져온다
let near = { k: '', at: 0, got: [] };
function express(now) {
  const tt = TT.get(8), k = cur, ss = sides(tt, k); if (!ss.length || DEMO) return [];
  if (near.k !== k) near = { k, at: 0, got: [] };
  if (Date.now() - near.at >= 2 * EVERY && Date.now() - touched < IDLE && asked !== Infinity) {
    const mine = near; near.at = Date.now();
    Promise.all(ss.map(async side => { try { const r = await fetch('/api/arrivals?station=' + encodeURIComponent(side)); return r.ok ? { side, at: Date.now(), trains: (await r.json()).trains } : null; } catch { return null; } })).then(g => { if (near !== mine) return; mine.got = g.filter(Boolean); if (cur === k) render(); });
  }
  // 실시간 자료가 끊긴 때는 boards가 시각표로 채운 급행을 쓴다
  const all = near.got.flatMap(({ side, at, trains }) => passing(tt, k, side, boards(tt, 8, side, trains, now, at + skew, true).flat().map(t => ({ ...t, w: t.plan ? t.dir : directionOf(tt, 8, side, t) })), now));
  return all.filter((t, i) => !all.slice(0, i).some(a => a.w === t.w && (a.no && t.no ? a.no === t.no : Math.abs(a.eta - t.eta) < 150e3))); // 같은 열차가 두 역에 다 나오면 하나만
}
// 안내 칸이 새 역으로 바뀔 때: 다 받을 때까지 높이를 그대로 두었다가, 새 내용에 맞춰 부드럽게 늘이거나 줄인다
let held = 0, grow = null;
function hold() { held = info.hidden ? 0 : info.getBoundingClientRect().height; info.style.minHeight = held ? held + 'px' : ''; }
function ease() {
  if (!held) return; const done = !$('body')?.querySelector('.wait') && !(pending && !WIDE.matches), t = { duration: 220, easing: 'cubic-bezier(.2,.7,.2,1)' };
  const from = grow?.playState === 'running' ? info.getBoundingClientRect().height : held; grow?.cancel(); grow = null; if (done) info.style.minHeight = '';
  const to = info.getBoundingClientRect().height; held = done ? 0 : to; if (calm.matches) return;
  if (Math.abs(to - from) > 1) grow = info.animate([{ height: from + 'px', minHeight: 0 }, { height: to + 'px', minHeight: 0 }], t);
  if (done) $('body').animate([{ opacity: 0 }, { opacity: 1 }], t);
}
// 고른 노선에 곧 닿을 열차가 있으면 10초마다, 아니면 30초마다 받는다
const soon = () => (raw ?? trains ?? []).some(t => t.line === line && close(t, Date.now() + skew)), due = () => Date.now() - asked >= (soon() ? FAST : EVERY);
async function load() {
  if (!cur) return; const k = cur, my = ++seq; asked = Date.now();
  if (DEMO) { trains = demo(k); render(); return; }
  if (DATA.stations[k].every(([l]) => NOAPI.includes(l))) { trains = []; render(); return; }
  let r;
  try {
    const res = await fetch('/api/arrivals?station=' + encodeURIComponent(k) + (soon() ? '&near=1' : '')), d = await res.json();
    r = res.ok ? d : { fail: ERR[d.error] ?? ERR.upstream, stop: d.error === 'nokey' || d.error === 'quota' };
    if (res.ok) { const sent = Date.parse(res.headers.get('Date')); if (sent && Math.abs(sent - Date.now()) > 5e3) skew = sent - Date.now(); }
  } catch { r = { fail: '연결이 끊겼습니다. 잠시 뒤 다시 시도합니다.' }; }
  if (my !== seq || k !== cur) return;
  if (r.fail) { note = r.fail; trains = raw = null; if (r.stop) asked = Infinity; } else { note = ''; raw = trains = r.trains; arrived(seen, raw, Date.now() + skew); }
  render();
}
const topEdge = () => innerWidth >= 760 ? 60 : $('find').getBoundingClientRect().bottom + 6; // 상단 바에 가리지 않는 곳
function open(k, center) {
  const p = pts.find(p => p.k === k); if (!p) return;
  if (!way.hidden && !center) { pickWay(k); return; }
  shutWay();
  const first = info.hidden; if (k !== cur) { hold(); opened = Date.now(); boardsBox.scrollTop = 0; cur = k; line = DATA.stations[k][0][0]; trains = raw = null; seen.clear(); note = ''; $('rows').scrollTop = 0; info.scrollTop = 0; }
  info.hidden = false; if (first && !calm.matches) info.animate([{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200, easing: 'ease-out' }); history.replaceState(null, '', location.pathname + location.search + '#' + encodeURIComponent(k)); document.title = `${full(k)} 실시간 전철`;
  svg.querySelector('#pick')?.remove(); const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  for (const [a, v] of Object.entries({ id: 'pick', cx: p.x, cy: p.y, r: p.r + 5 })) c.setAttribute(a, v); svg.querySelector('.st').append(c);
  render(); load();
  // 고른 역이 안내 칸에 가리지 않게
  const wide = innerWidth >= 760, bottom = wide ? innerHeight : info.getBoundingClientRect().top, left = wide ? 424 : 0, right = innerWidth - (WIDE.matches && !DEMO && DATA.stations[k].some(hasBoard) ? 404 : 0), top = topEdge(), s = vb.w / stage.clientWidth, X = (p.x - vb.x) / s, Y = (p.y - vb.y) / s;
  if (center || Y > bottom - 40 || Y < top || X < left + 20 || X > right - 20) { const w = center ? Math.min(vb.w, Math.max(430, innerWidth * .8)) : vb.w, z = w / stage.clientWidth; fly(p.x + (innerWidth / 2 - (left + right) / 2) * z, p.y + (innerHeight / 2 - (top + bottom) / 2) * z, w); }
}
function shut() { cur = null; blocks.clear(); boardsBox.replaceChildren(); boardsBox.hidden = true; seq++; held = 0; info.style.minHeight = ''; info.hidden = true; svg.querySelector('#pick')?.remove(); history.replaceState(null, '', location.pathname + location.search); document.title = '실시간 전철 노선도'; }
$('from').onclick = () => openWay('wf'); $('to').onclick = () => openWay('wt'); $('shut').onclick = shut; $('again').onclick = load;
setInterval(() => { if (!cur || document.hidden) return; if (!DEMO && due() && Date.now() - touched < IDLE) load(); else if (!getSelection().toString()) render(); }, 1000);
document.addEventListener('visibilitychange', () => { touched = Date.now(); if (!document.hidden && cur && !DEMO && due()) load(); });

// 맨 위 가운데의 현재 시각. 초가 바뀌는 때에 맞춰 고친다
(function tick() { const n = Date.now() + skew; $('clock').textContent = new Date(n + 9 * 3600e3).toISOString().slice(11, 19); setTimeout(tick, 1005 - n % 1000); })();

// ---- 길찾기 ----
const way = $('way'), wf = $('wf'), wt = $('wt'); let routes = [], chosen = 0, xfer = null, wseq = 0;
const NAMES = new Map(), shown = k => k.includes('|') ? `${label(k)} (${k.split('|')[1]}호선)` : k;
const named = v => { v = v.trim(); return NAMES.get(v) ?? NAMES.get(v.replace(/역$/, '')) ?? null; };
const local = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 16);
function openWay(slot) {
  const k = cur; if (cur) shut(); way.hidden = false; $('wm').textContent = ''; if (!$('wd').value || Date.parse($('wd').value + ':00+09:00') < Date.now()) $('wd').value = local(Date.now());
  if (k && slot) { $(slot).value = shown(k); if (wf.value && wt.value) return runWay(); }
  if (!routes.length) (wf.value ? wt : wf).focus({ preventScroll: true });
}
function shutWay() { if (way.hidden) return; way.hidden = true; wseq++; routes = []; $('wr').innerHTML = ''; wf.value = wt.value = ''; drawWay(null); }
function pickWay(k) { const box = !wf.value ? wf : wt; box.value = shown(k); if (wf.value && wt.value) runWay(); }
async function runWay() {
  const a = named(wf.value), b = named(wt.value), say = t => { routes = []; $('wr').innerHTML = ''; $('wm').textContent = t; drawWay(null); }, my = ++wseq;
  if (!a || !b) return say(!wf.value || !wt.value ? '출발역과 도착역을 모두 적어 주세요.' : `'${(a ? wt : wf).value}' 역을 찾지 못했습니다.`);
  if (a === b) return say('출발역과 도착역이 같습니다.');
  const gtx = [a, b].find(k => DATA.stations[k].every(x => x[0] === 16)); if (gtx) return say(`${full(gtx)}에는 GTX-A만 서는데, GTX-A는 공개된 시간표가 없어 길을 찾을 수 없습니다.`);
  document.activeElement?.blur(); say('찾는 중');
  try {
    if (!xfer) { const ids = DATA.lines.map((_, i) => i).filter(i => i !== 16), [x, ...t] = await Promise.all([fetch('tt/xfer.json').then(r => { if (!r.ok) throw 0; return r.json(); }), ...ids.map(timetable)]); xfer = { x, t: new Map(ids.map((l, i) => [l, t[i]])) }; }
  } catch { if (my === wseq) say('시간표를 불러오지 못했습니다. 다시 시도해 주세요.'); return; }
  if (my !== wseq) return;
  const at = Date.parse($('wd').value + ':00+09:00'), found = findRoutes(xfer.t, xfer.x, a, b, Number.isNaN(at) ? Date.now() : at);
  if (!found.length) return say('시간표로 갈 수 있는 길을 찾지 못했습니다.');
  $('wm').textContent = ''; routes = found; chosen = 0; listWay(); drawWay(routes[0]);
}
function listWay() {
  const tab = (r, i) => `<button data-i="${i}" aria-pressed="${i === chosen}">${i ? '환승 적은 길' : '빠른 길'} <b>${r.legs.some(l => l.est) ? '약 ' : ''}${length(r.arr - r.dep)}</b></button>`, r = routes[chosen];
  $('wr').innerHTML = `${routes.length > 1 ? `<div class="alt">${routes.map(tab).join('')}</div>` : ''}<h2>${clock(r.dep)} 출발, ${clock(r.arr)} 도착</h2><p>${r.legs.some(l => l.est) ? '약 ' : ''}${length(r.arr - r.dep)}, ${r.xfers ? `환승 ${r.xfers}번` : '환승 없음'}</p><ol>${r.legs.map(l => `<li>${badge(l.line)}<div><p><b>${esc(sign(l.stops[0], l.line))}</b><time>${clock(l.dep)}</time></p><p class="m"><span>${esc(bound(l.dest))}${l.kind ? ` <span class="ex">${esc(l.kind)}</span>` : ''}, ${l.stops.length - 1}개 역</span></p><p><b>${esc(sign(l.stops.at(-1), l.line))}</b><time>${clock(l.arr)}</time></p></div></li>`).join('')}</ol>${r.legs.some(l => l.est) ? '<p class="why">용인에버라인은 시간표가 공개되지 않아 어림한 시각입니다.</p>' : ''}<p class="why">시간표 기준입니다. GTX-A와 공항철도 직통열차는 넣지 않았습니다.</p>`;
}
$('wr').onclick = e => { const b = e.target.closest('.alt button'); if (b) { chosen = +b.dataset.i; listWay(); drawWay(routes[chosen]); $('wr').querySelector('[aria-pressed=true]').focus({ preventScroll: true }); } };
// 노선도의 선을 따라 역과 역 사이를 잘라 낸다
const traced = new Map();
function trace(l) {
  if (!traced.has(l)) traced.set(l, [...svg.querySelectorAll(`.ln path[data-l="${l}"]`)].map(p => { const n = p.getTotalLength(), a = []; for (let d = 0; d < n; d += 4) a.push(p.getPointAtLength(d)); a.push(p.getPointAtLength(n)); return a; }));
  return traced.get(l);
}
function between(l, a, b) {
  let best = null;
  for (const t of trace(l)) {
    const near = p => t.reduce((m, q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); return d < m.d ? { d, i } : m; }, { d: 9 }).i, i = near(a), j = near(b);
    if (i === undefined || j === undefined) continue;
    let c = i < j ? t.slice(i, j + 1) : t.slice(j, i + 1).reverse();
    const f = t[0], z = t.at(-1); if (Math.hypot(f.x - z.x, f.y - z.y) < 1 && c.length > t.length / 2) c = i < j ? [...t.slice(0, i + 1).reverse(), ...t.slice(j).reverse()] : [...t.slice(i), ...t.slice(0, j + 1)]; // 순환선은 짧은 쪽으로
    if (!best || c.length < best.length) best = c;
  }
  return best ?? [];
}
function drawWay(r) {
  svg.querySelector('#rt')?.remove(); svg.classList.toggle('dim', !!r); svg.querySelectorAll('.on').forEach(e => e.classList.remove('on')); if (!r) return;
  const at = new Map(pts.map(p => [p.k, p])), g = document.createElementNS('http://www.w3.org/2000/svg', 'g'), on = new Set(), all = []; g.id = 'rt';
  for (const l of r.legs) {
    const ps = l.stops.map(k => (on.add(k), at.get(k))), line = ps.slice(1).flatMap((p, i) => [ps[i], ...between(l.line, ps[i], p), p]); all.push(...line);
    const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', 'M' + line.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join('L')); e.setAttribute('stroke', DATA.lines[l.line][1]); g.append(e);
  }
  svg.querySelector('.st').before(g); const ends = new Set(r.legs.flatMap(l => [l.stops[0], l.stops.at(-1)]));
  svg.querySelectorAll('.st circle,.lbl text').forEach(e => { if (on.has(e.dataset.k)) e.classList.add('on'); });
  const xs = all.map(p => p.x), ys = all.map(p => p.y), wide = innerWidth >= 760, left = wide ? 424 : 0, bottom = wide ? innerHeight : way.getBoundingClientRect().top;
  const W = innerWidth - left, top = topEdge(), H = Math.max(bottom - top, 120), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys), z = Math.max((x1 - x0 + 90) / W, (y1 - y0 + 60) / H, 300 / innerWidth);
  fly((x0 + x1) / 2 + (innerWidth / 2 - (left + innerWidth) / 2) * z, (y0 + y1) / 2 + (innerHeight / 2 - (top + bottom) / 2) * z, z * innerWidth);
}
$('wgo').onsubmit = e => { e.preventDefault(); runWay(); };
$('wd').onchange = () => { if (wf.value && wt.value) runWay(); };
$('wx').onclick = () => { [wf.value, wt.value] = [wt.value, wf.value]; if (wf.value && wt.value) runWay(); };
for (const b of [wf, wt]) { b.onfocus = () => b.select(); b.onchange = () => { if (named(wf.value) && named(wt.value)) runWay(); }; }
$('wc').onclick = shutWay; $('route').onclick = () => way.hidden ? openWay() : shutWay();

const home = () => look(33, 180, Math.min(1500, Math.max(520, innerWidth * 1.05)));
$('home').onclick = () => { if (!svg) return; if (cur) shut(); shutWay(); q.value = ''; search(); land(); home(); };

// ---- 찾기 ----
const q = $('q'), hits = $('hits'); let sel = 0, found = [];
function search() {
  const v = q.value.trim().replace(/(.)역$/, '$1'); sel = 0;
  found = v ? pts.map(p => p.k).filter(k => k.includes(v) || k === '이수' && ISU.includes(v)).sort((a, b) => (label(a) !== v) - (label(b) !== v) || !a.startsWith(v) - !b.startsWith(v) || a.localeCompare(b, 'ko')).slice(0, 8) : [];
  hits.hidden = !v; q.setAttribute('aria-expanded', !!v); list();
}
function list() { hits.innerHTML = found.length ? found.map((k, i) => `<li role="option" aria-selected="${i === sel}"><button tabindex="-1" data-k="${esc(k)}">${esc(k === '이수' ? ISU : label(k))}<small>${DATA.stations[k].map(([l]) => esc(DATA.lines[l][0])).join(', ')}</small></button></li>`).join('') : '<li style="padding:10px 12px">찾는 역이 없습니다.</li>'; }
function go(k) { q.value = ''; search(); q.blur(); open(k, true); }
q.addEventListener('input', () => DATA && search());
q.addEventListener('keydown', e => { if (e.isComposing) return; if (e.key === 'Enter' && found[sel]) go(found[sel]); else if (e.key === 'Escape') { q.value = ''; search(); } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && found.length) { e.preventDefault(); sel = (sel + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % found.length; list(); } });
hits.addEventListener('click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.k); });
addEventListener('keydown', e => { if (e.key !== 'Escape' || document.activeElement === q) return; if (cur) shut(); else shutWay(); });

try {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r; };
  const [m, d] = await Promise.all([get('map.svg').then(r => r.text()), get('stations.json').then(r => r.json())]);
  DATA = d; stage.innerHTML = m; svg = stage.querySelector('svg'); svg.style.setProperty('--p', PAD * 100 + '%'); all = svg.getAttribute('viewBox').split(' ').map(Number);
  pts = [...svg.querySelectorAll('.st circle')].map(c => ({ k: c.dataset.k, x: +c.getAttribute('cx'), y: +c.getAttribute('cy'), r: +c.getAttribute('r') }));
  for (const p of pts) NAMES.set(shown(p.k), p.k); NAMES.set(ISU, '이수').set('총신대입구', '이수'); $('names').innerHTML = pts.map(p => `<option value="${esc(shown(p.k))}">`).join('');
  for (const f of ['500 18px Namsan', '800 18px Namsan', '500 18px Korail', '800 18px Korail', '18px Jihacheol']) document.fonts.load(f, '가'); // 노선을 바꿀 때 글꼴이 늦게 바뀌지 않게
  home();
  const k = decodeURIComponent(location.hash.slice(1)); if (k) open(k, true);
} catch { stage.innerHTML = '<p style="padding:90px 20px">노선도를 불러오지 못했습니다. 새로고침해 주세요.</p>'; }
