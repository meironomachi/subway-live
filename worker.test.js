import test from 'node:test';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import DATA from './public/stations.json' with { type: 'json' };
import { arrivals, toTrain, ALIAS, LINE } from './worker.js';
import { sign, NIGHT, special, extend, nextTrains, directionOf, loopName, estimate, named, stopsShort, dayType, midnight, clock } from './public/tt.js';
import { berth, settle, HOLD, COME } from './public/berth.js';
import { board, boards } from './public/board.js';
import { sheet, say } from './public/led.js';
import { trainLink } from './public/train.js';
import { arrive, hall, firsts, lasts, turn, place, fold, road, spot, wide, pair } from './public/lcd.js';
import { LRT, lrt, gtx } from './public/lrt.js';
import { glide, leaving } from './public/glide.js';
import { distance, dots9, icons, passing, sides, stops3 } from './public/led9.js';
import { findRoutes } from './public/route.js';
import { close, when, where, rows, NOAPI } from './public/format.js';

const now = Date.parse('2026-12-28T08:00:10+09:00');
const row = { subwayId: '1003', updnLine: '상행', trainLineNm: '대화행 - 을지로3가방면', bstatnNm: '대화', barvlDt: '240', arvlMsg2: '[3]번째 전역 (옥수)', arvlCd: '99', ordkey: '01003대화0', recptnDt: '2026-12-28 08:00:00', btrainSttus: '일반', lstcarAt: '0' };

test('대화행 3분 50초 3전역', () => {
  const t = toTrain(row, now); // 받은 지 10초 지났으므로 240초 -> 3분 50초
  assert.deepEqual([t.dest + '행', when(t, now), where(t)], ['대화행', '3분 50초', '3전역']);
});
test('초를 주지 않는 노선', () => {
  const t = toTrain({ ...row, barvlDt: '0', arvlCd: '3', arvlMsg2: '전역 출발' }, now);
  assert.deepEqual([when(t, now), where(t, now)], ['곧 도착', '1전역']);
  const u = toTrain({ ...row, barvlDt: '0', arvlMsg2: '[4]번째 전역 (옥수)' }, now);
  assert.deepEqual([when(u, now), where(u, now)], ['운행 중', '4전역']);
});
test('1분 이하면 곧 도착', () => {
  const t = s => when({ eta: now + s * 1e3, stops: 2, state: '' }, now);
  assert.deepEqual([t(60), t(61), t(90), t(-5)], ['곧 도착', '1분 1초', '1분 30초', '곧 도착']);
});
test('앞 역에서 첫차 시각을 기다리는 열차는 곧 도착이 아니다', () => {
  const t = (s, stops, state) => { const x = { eta: now + s * 1e3, stops, state }; return [when(x, now), where(x, now)]; };
  assert.deepEqual(t(3461, 1, '전역 도착'), ['08:57', '57분 후']); // 04:35 천왕, 온수에 서 있는 장암행
  assert.deepEqual(t(3270, 0, '도착'), ['08:54', '54분 후']);
  assert.deepEqual(t(750, 1, '전역 도착'), ['12분 30초', '1전역']);
  assert.deepEqual(t(170, 1, '전역 도착'), ['2분 50초', '1전역']);
  assert.deepEqual(t(20, 0, '도착'), ['도착', '이번 역']);
});
test('묵은 정보와 모르는 노선은 버린다', () => {
  assert.equal(toTrain({ ...row, recptnDt: '2026-12-28 07:40:00' }, now), null);
  assert.equal(toTrain({ ...row, subwayId: '9999' }, now), null);
});
test('방향마다 먼저 오는 열차 하나씩', () => {
  const t = [toTrain({ ...row, barvlDt: '600' }, now), toTrain(row, now), toTrain({ ...row, updnLine: '하행', bstatnNm: '오금' }, now)];
  assert.deepEqual(rows(t, 2, now).map(x => [x.dest, when(x, now)]), [['대화', '3분 50초'], ['오금', '3분 50초']]);
});
test('같은 이름의 양평역은 노선으로 가른다', async () => {
  const get = async () => Response.json({ errorMessage: { code: 'INFO-000' }, realtimeArrivalList: [{ ...row, subwayId: '1005' }, { ...row, subwayId: '1063' }] });
  assert.deepEqual((await arrivals('양평|5', 'k', now, get)).map(t => t.line), [4]);
  assert.deepEqual((await arrivals('양평', 'k', now, get)).map(t => t.line), [9]);
});
test('데이터 없음은 빈 목록, 그 밖의 오류는 던진다', async () => {
  assert.deepEqual(await arrivals('충무로', 'k', now, async () => Response.json({ code: 'INFO-200' })), []);
  await assert.rejects(arrivals('충무로', 'k', now, async () => Response.json({ code: 'ERROR-337' })), /ERROR-337/);
});
test('별칭과 노선 표가 노선도와 맞는다', () => {
  for (const k of Object.keys(ALIAS)) assert.ok(DATA.stations[k], k);
  const all = new Set([...Object.values(LINE), ...NOAPI]);
  DATA.lines.forEach((l, i) => assert.ok(all.has(i), l[0]));
});

const TT = new Map(DATA.lines.flatMap((_, i) => { const f = new URL(`public/tt/${i}.json`, import.meta.url); return fs.existsSync(f) ? [[i, JSON.parse(fs.readFileSync(f))]] : []; }));
const XF = JSON.parse(fs.readFileSync(new URL('public/tt/xfer.json', import.meta.url))), at = s => Date.parse(s + ':00+09:00');
test('시각표에는 노선도의 모든 역이 있고 시각이 거꾸로 가지 않는다', () => {
  DATA.lines.forEach((l, i) => {
    if (i === 16) return assert.ok(!TT.has(i)); // GTX-A는 공개 시각표가 없다
    const want = Object.keys(DATA.stations).filter(k => DATA.stations[k].some(a => a[0] === i)).sort(); assert.deepEqual([...TT.get(i).n].sort(), want, l[0]);
    for (const p of TT.get(i).t) for (const f of p.p) { assert.equal(f.length, p.s.length); f.forEach((x, j) => assert.ok(!j || x >= f[j - 1] && x - f[j - 1] < (p.k === '직통' ? 3600 : 1500), `${l[0]} ${p.s}`)); }
  });
});
test('쉬는 날과 자정 넘은 시각', () => {
  const d = s => dayType(midnight(at(s)));
  assert.deepEqual([d('2026-12-28T03:00'), d('2026-12-27T03:00'), d('2027-01-01T00:10'), d('2027-02-09T12:00')], ['wk', 'hol', 'hol', 'hol']);
  const [up, down] = nextTrains(TT.get(0), 0, '두정', at('2026-12-28T03:24'));
  assert.deepEqual([up.dest, when(up, at('2026-12-28T03:24')), where(up, at('2026-12-28T03:24')), down.dest], ['청량리', '05:05', '1시간 41분 후', '신창']);
  assert.equal(clock(nextTrains(TT.get(0), 0, '두정', at('2026-12-29T00:05'))[1].eta), '00:15'); // 전날 평일의 막차
});
test('실시간 열차의 방향을 시각표에서 찾는다', () => {
  assert.notEqual(directionOf(TT.get(2), 2, '충무로', { dest: '대화', way: '' }), directionOf(TT.get(2), 2, '충무로', { dest: '오금', way: '' }));
  assert.notEqual(directionOf(TT.get(1), 1, '시청', { dest: '성수', way: '을지로입구방면' }), directionOf(TT.get(1), 1, '시청', { dest: '성수', way: '충정로방면' }));
  assert.equal(directionOf(TT.get(2), 2, '충무로', { dest: '없는역', way: '' }), null);
});
test('길찾기: 이어지고, 환승 시간을 지키고, 모든 역에 닿는다', () => {
  const t = at('2026-12-28T08:30'), go = (a, b) => findRoutes(TT, XF, a, b, t);
  for (const k of Object.keys(DATA.stations)) {
    if (k === '시청' || DATA.stations[k].every(a => a[0] === 16)) continue;
    const rs = go('시청', k); assert.ok(rs.length, k);
    for (const r of rs) {
      assert.equal(r.legs[0].stops[0], '시청'); assert.equal(r.legs.at(-1).stops.at(-1), k); assert.ok(r.dep >= t);
      r.legs.forEach((l, i) => { assert.ok(l.arr >= l.dep); if (i) { const b = r.legs[i - 1]; assert.equal(b.stops.at(-1), l.stops[0]); assert.ok(l.dep - b.arr >= l.walk * 1e3, k); } });
    }
  }
  assert.equal(go('뚝섬', '건대입구')[0].xfers, 0); // 성수를 그대로 지난다
  assert.deepEqual(go('운정중앙', '시청'), []);
});
test('2호선은 평소에 내선·외선순환, 성수에서 끝날 때만 성수행', () => {
  const now = at('2026-12-28T12:00'), two = TT.get(1);
  assert.deepEqual(nextTrains(two, 1, '강남', now).map(t => [t.dest, t.next]), [['내선순환', '교대'], ['외선순환', '역삼']]);
  const last = [...Array(200)].flatMap((_, i) => nextTrains(two, 1, '뚝섬', at('2026-12-28T23:00') + i * 60e3)).filter(t => t.dest === '성수' && t.next === '성수'); assert.ok(last.length);
  const live = { dest: '성수', dir: '내선', way: '성수방면' };
  assert.equal(loopName(two, '뚝섬', { ...live, eta: last[0].eta }, last[0].eta), '성수');
  assert.equal(loopName(two, '강남', { ...live, way: '교대방면', eta: now }, now), '내선순환');
});
test('급행은 지나가는 역에 서지 않는다', () => {
  const stops = (l, k) => TT.get(l).t.filter(p => p.k === '급행' && p.s.includes(TT.get(l).n.indexOf(k))).length;
  for (const [l, k] of [[0, '독산'], [0, '세마'], [11, '영통'], [3, '반월'], [8, '신방화']]) assert.equal(stops(l, k), 0, k);
  for (const [l, k] of [[0, '안양'], [0, '부평'], [9, '대곡'], [11, '기흥'], [3, '산본'], [8, '가양']]) assert.ok(stops(l, k), k);
});
test('남은 시간이 없는 1호선은 지금 있는 역과 시각표로 셈한다', () => {
  const go = (time, x, k) => { const now = at('2026-12-28T' + time), t = estimate(TT.get(0), k, { line: 0, dir: '하행', dest: '천안', way: '', kind: '', eta: null, stops: 0, state: '', msg: '', ...x }, now); return [when(t, now), where(t, now)]; };
  assert.deepEqual(go('04:36', { at: '구로', state: '도착' }, '구로'), ['약 24분', '이번 역']); // 05:00에 떠날 첫차가 서 있다
  assert.deepEqual(go('04:48', { at: '구로', dest: '동두천', stops: 8 }, '서울'), ['05:20', '32분 후']);
  assert.deepEqual(go('12:01', { at: '용산', dest: '인천', stops: 4 }, '신도림')[1], '4전역');
  assert.match(go('12:01', { at: '용산', dest: '인천', stops: 4 }, '신도림')[0], /^약 1\d분$/);
  assert.deepEqual(go('12:01', { at: '영등포', dest: '인천', stops: 1, state: '전역 도착' }, '신도림'), ['약 3분', '1전역']);
  assert.deepEqual(go('12:01', { at: '모르는역', dest: '인천', stops: 5 }, '신도림'), ['운행 중', '5전역']);
});
test('6호선 응암순환과 끊긴 응답', async () => {
  const t = toTrain({ ...row, subwayId: '1006', bstatnNm: '응암순환', trainLineNm: '응암순환행 - 응암순환방면', arvlMsg3: '새절(신사)' }, now);
  assert.deepEqual([t.dest, t.way, t.at], ['응암', '역촌방면', '새절']); assert.equal(directionOf(TT.get(5), 5, '응암', t), '역촌'); assert.notEqual(directionOf(TT.get(5), 5, '신내', t), null);
  let n = 0; assert.deepEqual(await arrivals('충무로', 'k', now, async () => { if (!n++) throw new Error('끊김'); return Response.json({ code: 'INFO-200' }); }), []);
});
test('첫차 전의 회송 열차와 종점행 열차는 빼고, 빈 방향은 시각표로 채운다', () => {
  const now = at('2026-12-28T04:48'), t = (x, l) => ({ line: l, dir: '하행', way: '', kind: '', state: '', msg: '', stops: 1, eta: now + 141e3, ...x });
  assert.ok(board(TT.get(2), 2, '신사', [t({ dest: '오금' }, 2)], now).every(x => x.plan)); // 시각표의 첫차는 05:32
  const c = board(TT.get(0), 0, '인천', [t({ dest: '인천', eta: null, at: '영등포', stops: 19 }, 0)], now); assert.deepEqual(c.map(x => x.dest), ['동두천']);
  const noon = at('2026-12-28T12:00'), d = board(TT.get(2), 2, '신사', [t({ dest: '오금', eta: noon + 141e3 }, 2)], noon); assert.deepEqual(d.map(x => !!x.plan), [false, true]);
});
test('응암의 두 방향, 먼 열차보다 먼저 오는 시각표 열차', () => {
  const now = at('2026-12-28T12:00'), e = (dir, dest) => ({ line: 5, dir, dest, way: '역촌방면', kind: '', state: '', msg: '', stops: 3, eta: now + 240e3 });
  assert.deepEqual(board(TT.get(5), 5, '응암', [e('상행', '응암'), e('하행', '봉화산')], now).map(t => [t.dest, t.way, !!t.plan]), [['응암순환', '역촌방면', false], ['봉화산', '새절방면', false]]);
  const early = at('2026-12-28T04:48'), y = board(TT.get(9), 9, '용산', [{ line: 9, dir: '상행', dest: '문산', way: '', kind: '', state: '', msg: '', at: '용문', stops: 27, eta: null }], early);
  assert.ok(y.every(t => t.plan && t.eta - early < 75 * 60e3));
  const z = board(TT.get(9), 9, '서울', [{ line: 9, dir: '상행', dest: '문산', way: '', kind: '', state: '', msg: '', at: '용문', stops: 32, eta: null }], early); assert.deepEqual(z.map(t => [t.dest, !!t.plan]), [['문산', true]]);
});
test('화면에 쓰는 글자가 글꼴에 모두 들어 있다', () => {
  const has = JSON.parse(fs.readFileSync(new URL('tools/chars.json', import.meta.url)));
  const text = Object.keys(DATA.stations).join('') + DATA.lines.map(l => l[0]).join('') + '급행직통막차시간표방면곧도착이번전역약분초후내외선순환행역응암성수';
  for (const [f, c] of Object.entries(has)) { const miss = [...new Set(text)].filter(x => /[가-힣]/.test(x) && !c.includes(x)); if (!/^Jihacheol/.test(f)) assert.deepEqual(miss, [], f); }
});
test('8호선 상태, 2호선 전역 수, 서지 않는 열차', () => {
  const now = at('2026-12-28T08:00'), e = (arvlMsg2, x = {}) => toTrain({ ...row, subwayId: '1008', barvlDt: '0', arvlCd: '1', arvlMsg2, ...x }, now);
  assert.deepEqual(['[7]번째 전역 (구리)', '전역 출발', '전역 진입', '별내 도착'].map(m => [e(m).stops, e(m).state]), [[7, ''], [1, '전역 출발'], [1, '전역 진입'], [0, '도착']]);
  const l = (dir, at0, s) => board(TT.get(1), 1, s, [{ line: 1, dir, dest: '성수', way: dir === '내선' ? '건대입구방면' : '상왕십리방면', at: at0, kind: '', state: '', msg: '', stops: 41, eta: now + 207e3 }], now)[0].stops;
  assert.equal(l('내선', '왕십리', '성수'), 3); assert.equal(l('외선', '강변', '왕십리'), 6);
  const k = (line, s, dest, at0) => board(TT.get(line), line, s, [{ line, dir: '하행', dest, way: '', at: at0, kind: '', state: '', msg: '', stops: 5, eta: null }], now);
  assert.ok(k(0, '인천', '동인천', '구로').every(t => t.plan)); assert.ok(k(9, '서울', '용문', '한국항공대').every(t => t.plan));
});
test('전광판: 셋까지 가까운 순서, 바로 앞 역이면 안내 글, 글자가 모두 있다', () => {
  const now = at('2026-12-28T12:00'), font = JSON.parse(fs.readFileSync(new URL('public/led.json', import.meta.url)));
  const t = (dest, a, stops, x = {}) => ({ line: 0, dir: '하행', dest, way: '', at: a, kind: '', state: '', msg: '', stops, eta: null, ...x });
  const b = boards(TT.get(0), 0, '신도림', [t('인천', '종로3가', 9), t('서동탄', '영등포', 1, { state: '전역 출발' }), t('인천', '용산', 4)], now), s = b.find(x => !x[0].plan);
  assert.deepEqual(s.map(x => x.at), ['영등포', '용산', '종로3가']);
  assert.deepEqual(sheet(s, now, 0)[0].cells.map(c => c.s), ['서동탄', '행', '전역', '출발']);
  assert.equal(sheet(s, now, 1)[2].cells.map(c => c.s).join(''), '전역을 출발하였습니다');
  assert.deepEqual(sheet(s, now, 0).map(r => r.cells[2].s + r.cells[3].s), ['전역출발', '용산4전 역', '종로3가9전 역']); assert.equal(sheet([t('인천', '노량진', 2)], now, 0)[0].cells[3].s, '전전 역');
  const digi = sheet([t('인천', '가산디지털단지', 3)], now, 0)[0].cells[2]; assert.deepEqual([digi.s, digi.w, digi.spread], ['가산Digi', 80, 80]);
  assert.equal(sheet([t('용문', '디지털미디어시티', 3)], now, 0)[0].cells[2].s, 'D.M.C.');
  const x = boards(TT.get(0), 0, '대방', [t('동인천', '노량진', 1, { kind: '급행', state: '전역 출발' }), t('인천', '노량진', 0, { state: '진입' })], now).flat().find(y => y.kind); if (x?.halt) assert.match(x.halt, /^(신길|영등포|신도림)$/);
  const ex = [t('청량리', '영등포', 3, { kind: '급행', halt: '신길' })]; assert.deepEqual(sheet(ex, now, 1).map(r => r.cells.map(c => c.s).join('')), ['이번열차 : 청량리 급행', '다음에 정차하는 역은', '신길 역입니다']);
  for (const r of sheet(ex, now, 1)) for (const c of r.cells) for (const ch of c.s) assert.ok(font[ch], ch);
  assert.deepEqual(sheet([t('인천', '노량진', 1, { state: '전역 도착' })], now, 1)[0].cells.map(c => c.s), ['인천', '행', '노량진', '전 역']); // 전역 도착은 상태로 쓰지 않는다
  assert.deepEqual(boards(TT.get(0), 0, '광명', [], at('2026-12-28T04:48')), []); // 아직 떠나지 않은 열차는 띄우지 않는다
  for (const k of ['이매', '수원', '정자']) for (const r of boards(TT.get(11), 11, k, [], now).flatMap(x => sheet(x, now, 0))) { assert.ok(r.cells[2].s.length && !/[:]/.test(r.cells.map(c => c.s).join(''))); assert.match(r.cells[3].s, /전 역$/); }
  assert.deepEqual(sheet([t('영등포', '금천구청', 4)], now, 0)[0].cells.slice(0, 2).map(c => c.s), ['영등포', '4량']);
  for (const d of ['춘천', '용산']) assert.deepEqual(sheet([t(d, '마석', 4, { line: 10, kind: 'ITX' })], now, 0)[0].cells.slice(0, 2).map(c => [c.s, c.c]), [[d, '#ff9c2e'], ['8량', '#ff9c2e']]);
  assert.equal(sheet([t('영등포', '독산', 1, { state: '전역 출발' })], now, 1)[1].cells.map(c => c.s).join(''), '영등포 4량 열차가');
  assert.ok(boards(TT.get(0), 0, '인천', [t('동인천', '동인천', 1, { kind: '급행', state: '전역 도착' })], now).flat().every(x => x.plan)); // 종점에 닿은 열차
  { const [x, y] = sheet([t('인천', '신도림', 0, { state: '도착' }), t('인천', '주안', 1)], now, 0).map(r => r.cells[3]); assert.deepEqual([x.s, x.x, x.spread, y.s, y.x, y.w], ['도착', 200, 40, '전 역', 200, 40]); }
  assert.deepEqual([1, 2, 4, 14].map(n => sheet([t('인천', '용산', n)], now, 0)[0].cells[3]).map(c => [c.s, c.x + c.w]), [['전 역', 240], ['전전 역', 240], ['4전 역', 240], ['14전 역', 240]]);
  assert.deepEqual([t('인천', '신도림', 0, { state: '도착' }), t('인천', '주안', 5)].map(x => sheet([x], now, 0)[0].cells[2]).map(c => [c.s, c.x, c.spread]), [['당역', 96, 80], ['주안', 96, 80]]);
  const come = [t('인천', '신도림', 0, { state: '진입' })];
  assert.deepEqual(sheet(come, now, 0)[0].cells.map(c => c.s), ['인천', '행', '전역', '출발']); const words = (x, n) => sheet(x, now, n).slice(1).map(r => r.cells.map(c => c.s).join(''));
  assert.deepEqual(words(come, 1), ['열차가 들어오고 있습니다']); assert.deepEqual(words(come, 2), ['질서있게 승차하여', '주시기 바랍니다']);
  assert.deepEqual(words([t('인천', '신도림', 0, { state: '도착', last: true })], 1), ['열차가 도착하고 있습니다']); assert.deepEqual(words([t('인천', '신도림', 0, { state: '도착', last: true })], 3), ['이번열차는 오늘의', '마지막 열차입니다']);
  for (const n of [1, 2, 3]) for (const r of sheet([t('동두천', '신도림', 0, { state: '진입', last: true, kind: '급행' })], now, n)) for (const c of r.cells) { assert.ok(c.x >= 0 && c.x + c.w <= 240); for (const ch of c.s) assert.ok(font[ch], ch); }
  assert.deepEqual(sheet([t('인천', '신도림', 0, { state: '도착' })], now, 0)[0].cells.map(c => c.s), ['인천', '행', '당역', '도착']);
  for (const n of [0, 1, 2]) for (const r of sheet(s, now, n)) for (const c of r.cells) { assert.ok(c.x + c.w <= 240); for (const ch of c.s) assert.ok(font[ch], ch); }
  for (const k of Object.keys(DATA.stations)) for (const ch of k) assert.ok(font[ch], ch);
  const p = b.find(x => x[0].plan); assert.ok(p.length >= 2);
  const far = p.map(x => x.stops ?? 99); assert.deepEqual(far, [...far].sort((x, y) => x - y)); assert.ok(far[2] > far[0]);
});
test('9호선 전광판: 세 역, 급행이 일반을 추월하면 그림이 겹쳤다가 앞선다', () => {
  const now = at('2026-12-28T12:00'), tt = TT.get(8), f = JSON.parse(fs.readFileSync(new URL('public/led.json', import.meta.url))), big = JSON.parse(fs.readFileSync(new URL('public/led9.json', import.meta.url)));
  assert.deepEqual(stops3(tt, 1, '고속터미널'), ['구반포', '신반포', '고속터미널']); assert.deepEqual(stops3(tt, 1, '개화'), ['', '', '개화']);
  const t = (kind, s, x = {}) => ({ line: 8, dir: '상행', dest: '중앙보훈병원', way: '', kind, state: '', msg: '', stops: 2, eta: now + s * 1e3, ...x }), d = (kind, s) => distance(tt, 1, '고속터미널', t(kind, s), now);
  assert.equal(d('', 0), 0); assert.ok(d('', 60) < d('', 120)); assert.ok(d('급행', 100) > d('', 100)); // 같은 시간이 남았으면 급행이 더 멀리 있다
  assert.equal(distance(tt, 1, '고속터미널', t('', 500, { at: '신반포' }), now), 1); assert.equal(distance(tt, 1, '고속터미널', t('', 90, { stops: 0, state: '도착' }), now), 0);
  const icon = l => [...dots9(f, big, tt, 1, '고속터미널', l, now)].filter(([k]) => +k.split(',')[1] >= 92), a = t('', 0, { stops: 0, state: '도착' }), b = t('급행', 0, { stops: 0, state: '도착' });
  assert.ok(new Set(icon([a]).map(x => x[1])).size === 1); assert.ok(icon([a, b]).some(x => x[1] === '#ff3040') && icon([a, b]).length <= icon([a]).length); // 겹치면 급행이 위
  for (const n of tt.n) for (const ch of n) assert.ok(big.L[ch], ch);
});
test('서울교통공사 화면: 앞의 세 역, 순환선과 응암, 열차 자리', () => {
  const now = at('2026-12-28T12:00'), r = (l, s, d, t, n) => road(TT.get(l), l, s, d, t, n);
  const jg = ['0', '1'].map(d => r(0, '종각', d, null)).find(x => x.next === '시청'); assert.deepEqual(jg.path, ['종각', '종로3가', '종로5가', '동대문']);
  assert.deepEqual(r(1, '건대입구', '1', null).path.length, 4); for (const d of ['0', '1']) for (const s of ['성수', '건대입구', '뚝섬']) assert.ok(r(1, s, d, null).path.every(Boolean), s + d);
  assert.equal(boards(TT.get(1), 1, '건대입구', [{ line: 1, dir: '내선', dest: '성수', way: '구의방면', kind: '', state: '', msg: '', at: '뚝섬', stops: 2, eta: now + 170e3 }], now).find(x => !x[0].plan).length, 1); // 같은 열차가 두 번 나오지 않는다
  assert.equal(spot(jg.path, { at: '종로3가', stops: 1, state: '전역 출발' }), .7); assert.equal(spot(jg.path, { at: '회기', stops: 9, state: '' }), null);
  for (const [k, v] of Object.entries(DATA.stations)) for (const [l, op] of v) if (l < 8 && op === 'sm') {
    const tt = TT.get(l), b = boards(tt, l, k, [], now, now, true); for (const s of b) s.dir = s[0].dir; assert.ok(b.length, k);
    const html = l < 4 ? b.map(s => wide(tt, l, k, s, now, '#000', {})).join('') : pair(tt, l, k, b, now, '#000'); assert.ok(!/undefined|NaN|null/.test(html), k);
  }
});
test('긴 역명은 줄을 바꾼다', () => {
  assert.equal(fold('디지털미디어시티'), '디지털<br>미디어시티'); assert.equal(fold('광명사거리'), '광명사거리'); assert.equal(fold('구로디지털단지', 7), '구로<br>디지털단지');
  for (const [k, v] of Object.entries(DATA.stations)) if (k.length > 5 && !k.includes('|') && v.some(([l, op]) => l < 8 && op === 'sm')) assert.match(fold(k), /<br>/, k);
  const now = at('2026-12-28T12:00'), a = [{ line: 6, dir: '하행', dest: '석남', way: '', kind: '', state: '전역 출발', msg: '', at: '광명사거리', stops: 1, eta: now + 90e3 }]; a.dir = '1'; a.down = true;
  assert.match(pair(TT.get(6), 6, '천왕', [a], now, '#000'), /class="p long"><b>광명사거리<\/b> <i>출발/);
});
test('1~4호선 화면 문구: ○○행 열차 / 전역 출발, 당역 도착', () => {
  const now = at('2026-12-28T12:00'), say = (stops, state, eta = now + 60e3) => { const l = [{ line: 3, dir: '상행', dest: '불암산', way: '', kind: '', state, msg: '', at: stops ? '남태령' : '사당', stops, eta }]; l.dir = '0'; return wide(TT.get(3), 3, '사당', l, now, '#000', {}).match(/<p class="a">(.*?)<\/p>/)[1].replace(/<em.*?<\/em>/, '').replace('<br>', '/').replace(/<.*?>/g, ''); };
  assert.equal(say(1, '전역 출발'), '불암산행 열차/전역 출발'); assert.equal(say(0, '진입'), '불암산행 열차/전역 출발'); assert.equal(say(0, '도착'), '불암산행 열차/당역 도착'); assert.equal(say(2, '', now + 300e3), '불암산행/5분 후 도착 예정');
});
test('기차 버튼은 기차가 서는 역에만', () => {
  for (const k of ['서울', '수원', '의정부', '양평', '수서', '판교']) assert.match(trainLink(k), /^https:\/\/train-live/, k);
  for (const k of ['양평|5', '상동', '마산', '양원', '강남', '금정']) assert.equal(trainLink(k), '', k);
});
test('9호선 급행이 서지 않는 역에도 지나가는 급행이 뜬다', () => {
  const tt = TT.get(8), now = at('2026-12-28T12:00'), t = (x = {}) => ({ line: 8, dir: '상행', w: '1', dest: '중앙보훈병원', kind: '급행', state: '', at: '동작', stops: 4, eta: now + 300e3, no: '9658', ...x }), pass = (side, x) => passing(tt, '사평', side, [t(x)], now);
  assert.deepEqual(sides(tt, '사평'), ['고속터미널', '신논현']); assert.deepEqual(sides(tt, '고속터미널'), []); assert.deepEqual(sides(tt, '개화'), []); assert.deepEqual(sides(tt, '흑석'), ['노량진', '동작']);
  const [a] = pass('신논현'), [b] = pass('고속터미널'); assert.ok(a.eta < now + 300e3 && b.eta > now + 300e3); assert.equal(a.stops, 4);
  assert.equal(pass('신논현', { at: '신논현' }).length, 0); assert.equal(pass('신논현', { kind: '' }).length, 0); assert.equal(pass('고속터미널', { dest: '고속터미널' }).length, 0); // 이미 지나간 것, 일반, 앞에서 끝나는 것
  const d = s => distance(tt, 1, '사평', t({ at: '', eta: now + s * 1e3 }), now); assert.equal(d(0), 0); assert.ok(d(30) > 0 && d(30) < d(80) && d(80) < d(200));
});
test('열차 그림은 천천히 움직이고, 떠난 열차는 앞으로 빠져나간다', () => {
  assert.equal(glide('x|1', 2, 0, .1), 2); assert.equal(glide('x|1', 1, 1000, .1), 1.9); assert.equal(glide('x|1', 2, 2000, .1), 1.9); assert.equal(glide('x|1', 1.85, 3000, .1), 1.85); assert.equal(glide('x|1', 5, 4000, .1), 5);
  glide('x|2', 0, 4000, .1, { fast: true }); const g = leaving('x|', new Set(['x|1']), 5000, .1, -.7); assert.deepEqual(g, [{ d: -.1, fast: true }]); assert.equal(leaving('x|', new Set(['x|1']), 15000, .1, -.7).length, 0);
});
test('9호선 추월: 급행 그림이 일반 뒤에서 나와 겹치는 동안 효과가 붙고 앞으로 나간다', () => {
  const tt = TT.get(8), now = at('2026-12-28T12:00'), tr = (kind, no, eta) => ({ line: 8, dest: '중앙보훈병원', kind, no, state: '', stops: 2, at: '', eta: now + eta * 1e3 });
  const f = [140, 60, 40, 0].map(s => { const [a, b] = [icons(tt, 1, '고속터미널', [tr('', '1', 70), tr('급행', '2', s)], now)].map(l => [l.find(x => !x.fast), l.find(x => x.fast)])[0]; return [b ? b.d - a.d : 9, !!b?.over]; });
  assert.ok(f[0][0] > 0 && f[3][0] < 0, JSON.stringify(f)); assert.ok(f.some(x => x[1]) && !f[3][1], JSON.stringify(f));
});
test('9호선 실시간 자료가 끊기면 시각표의 급행이 지나간다', () => {
  const tt = TT.get(8); let n = 0;
  for (let m = 0; m < 60; m += 5) { const now = at('2026-12-28T17:30') + m * 60e3; for (const side of sides(tt, '사평')) n += passing(tt, '사평', side, boards(tt, 8, side, [], now, now, true).flat().map(t => ({ ...t, w: t.dir })), now).filter(t => t.eta >= now && t.stops > 0).length; }
  assert.ok(n > 20, String(n));
});
test('경전철·인천 2호선 승강장 화면: 방향마다 채워지고 빈 값이 새지 않는다', () => {
  const now = at('2026-12-29T14:05');
  for (const l of LRT) if (l !== 16) for (const [k, ls] of Object.entries(DATA.stations)) if (ls.some(a => a[0] === l)) {
    const tt = TT.get(l), sheets = boards(tt, l, k, [], now, now, true); sheets.forEach(s => { s.dir = s[0].dir; });
    const h = lrt(l, tt, k, sheets, now); assert.ok(sheets.length >= 1, k); assert.doesNotMatch(h, /undefined|NaN|null/, k); assert.equal((h.match(/class="rail"/g) ?? []).length, l === 13 ? 1 : sheets.length, k);
  }
  const t = { line: 21, dir: '0', dest: '북한산우이', at: '가오리', stops: 2, state: '', eta: now + 2e5, no: '1003', kind: '' }, h = lrt(21, TT.get(21), '솔밭공원', [Object.assign([t], { dir: '0' })], now);
  assert.match(h, /도선사입구/); assert.match(h, /data-d="2"[^>]*><i>1003</);
});
test('GTX-A 화면: 실시간 위치만으로 두 구간을 채우고, 떠난 열차는 뺀다', () => {
  const T = (dir, dest, at, state, no) => ({ line: 16, dir, dest, at, state, no, stops: 0, eta: null, kind: '' });
  const [out, end] = gtx('수서', [T('상행', '수서', '수서', '도착', '0082'), T('상행', '수서', '수서', '진입', '0084'), T('상행', '수서', '동탄', '', '0086'), T('하행', '동탄', '수서', '도착', '0085'), T('하행', '동탄', '수서', '출발', '0083')]);
  assert.deepEqual(out.map(t => t.no), ['0085']); assert.deepEqual(end.map(t => [t.no, t.dest, t.stops]), [['0084', '당역종착', 0], ['0086', '당역종착', 3]]); assert.deepEqual(end.path, ['수서', '성남', '구성', '동탄']);
  assert.deepEqual(gtx('대곡', [T('하행', '동탄', '수서', '도착', '1')]), []); const h = lrt(16, null, '수서', [end], 0); assert.match(h, /성&emsp;남<\/span><i>출발/); assert.doesNotMatch(h, /진입/);
});
test('전광판의 당역종착: 이 역에서 끝나는 열차도 제 방향에 끼어 나온다', () => {
  const now = at('2026-12-29T14:05'), base = { line: 0, way: '', state: '', msg: '', last: false, kind: '' };
  const live = [{ ...base, dir: '하행', dest: '인천', at: '용산', stops: 4, eta: now + 6e5, no: '1' }, { ...base, dir: '하행', dest: '구로', at: '영등포', stops: 2, eta: now + 2e5, no: '2' }];
  const [s] = boards(TT.get(0), 0, '구로', live, now, now, true).filter(b => b.some(t => !t.plan));
  assert.deepEqual(s.slice(0, 2).map(t => t.dest), ['당역종착', '인천']); assert.match(say(s), /^당역종착 영등포/);
  // 구일(인천 쪽)에서 오는 열차는 서울 쪽 전광판에만
  for (const b of boards(TT.get(0), 0, '구로', [{ ...live[1], dir: '상행', at: '구일' }, ...live.slice(0, 1)], now, now, true)) if (b.some(t => t.dest === '인천')) assert.ok(b.every(t => !t.end));
  // 시각표: 구래역에는 구래행이 당역종착으로 나온다. 순환역과 갈래 없는 역에는 없다
  assert.ok(boards(TT.get(23), 23, '구래', [], now, now, true).some(b => b.some(t => t.end) && b.some(t => t.dest === '양촌')));
  for (const [l, k] of [[1, '성수'], [5, '응암'], [23, '사우']]) assert.ok(boards(TT.get(l), l, k, [], now, now, true).every(b => b.every(t => !t.end)), k);
  assert.ok(nextTrains(TT.get(23), 23, '구래', now).every(t => t.dest !== '구래'));
});
test('5~8호선: 앞 역 출발 다음은 당역 도착, 전전역 출발은 두 역 앞', () => {
  const now = 1e12, T = (stops, state, sec, at = '철산') => ({ line: 6, dest: '도봉산', stops, state, at, eta: sec === null ? null : now + sec * 1e3 }), a = (...v) => { const t = arrive(T(...v), '철산', now); return t && [t.stops, t.state]; };
  assert.deepEqual(a(1, '전역 출발', 20), [1, '전역 출발']); assert.deepEqual(a(1, '전역 출발', -5), [0, '도착']); assert.equal(a(1, '전역 출발', -50), null);
  assert.deepEqual(a(0, '진입', 25), [1, '전역 출발']); assert.deepEqual(a(0, '진입', 5), [0, '도착']); assert.deepEqual(a(0, '진입', null), [1, '전역 출발']); assert.deepEqual(a(0, '도착', 20), [0, '도착']); assert.deepEqual(a(1, '전역 도착', -5), [1, '전역 도착']);
  const row = { subwayId: '1006', updnLine: '하행', trainLineNm: '봉화산행 - 합정방면', bstatnNm: '봉화산', btrainNo: '6201', barvlDt: '129', arvlCd: '2', arvlMsg2: '전전역 출발', arvlMsg3: '마포구청', recptnDt: '2026-12-30 14:20:00' }, t = toTrain(row, Date.parse('2026-12-30T14:20:05+09:00'));
  assert.deepEqual([t.stops, t.state, t.at], [2, '전전역 출발', '마포구청']); assert.equal(spot(['망원', '마포구청', '월드컵경기장'], t), 1.7);
});

test('곧 닿을 열차가 있을 때만 자주 받고, 서버도 그때만 새로 묻는다', async () => {
  const now = 1e12, c = (stops, state, sec, o = {}) => close({ stops, state, eta: sec === null ? null : now + sec * 1e3, ...o }, now);
  assert.deepEqual([c(1, '전역 출발', 40), c(0, '진입', null), c(1, '전역 출발', null), c(1, '전역 도착', 0), c(0, '진입', 84), c(1, '전역 출발', 95)], [true, true, true, true, true, true]);
  assert.deepEqual([c(0, '도착', 10), c(3, '', 200), c(1, '전역 도착', null), c(1, '전역 도착', 95), c(1, '전역 출발', -60), c(1, '', 20, { plan: true })], [false, false, false, false, false, false]);
  const g = (arvlMsg2, arvlCd = '2') => { const t = toTrain({ subwayId: '1005', updnLine: '상행', trainLineNm: '방화행 - 왕십리방면', bstatnNm: '방화', btrainNo: '5210', barvlDt: '30', arvlCd, arvlMsg2, arvlMsg3: '행당', recptnDt: '2026-12-30 20:00:00' }, Date.parse('2026-12-30T20:00:05+09:00')); return [t.stops, t.state]; };
  assert.deepEqual([g('행당 전역출발'), g('안암(고대병원앞) 전역출발'), g('행당 전역도착'), g('행당 출발'), g('전역 출발')], [[1, '전역 출발'], [1, '전역 출발'], [1, '전역 도착'], [0, '출발'], [1, '전역 출발']]);
  const { default: w } = await import('./worker.js'), keep = [globalThis.caches, globalThis.fetch]; let asked = 0, age = 0;
  globalThis.caches = { default: { match: async () => new Response(JSON.stringify({ now: Date.now() - age, trains: [] })), put: async () => {} } };
  globalThis.fetch = async () => { asked++; return new Response(JSON.stringify({ code: 'INFO-200' })); };
  const go = async (a, q) => { age = a; asked = 0; const r = await w.fetch(new Request('https://x.dev/api/arrivals?station=' + encodeURIComponent('철산') + q), { SEOUL_SUBWAY_KEY: 'k' }, { waitUntil() {} }); assert.equal(r.status, 200); assert.ok(Array.isArray((await r.json()).trains)); return asked; };
  try { assert.deepEqual([await go(12e3, ''), await go(12e3, '&near=1'), await go(4e3, '&near=1')], [0, 1, 0]); } finally { [globalThis.caches, globalThis.fetch] = keep; }
});

test('5~8호선: 앞 역을 떠난 열차의 위치가 이번 역으로 와도 앞 역 이름을 쓴다', () => {
  const now = Date.parse('2026-12-30T20:20:00+09:00'), text = sec => { const l = Object.assign([{ line: 5, dir: '하행', dest: '봉화산', at: '안암', way: '', stops: 1, state: '전역 출발', eta: now + sec * 1e3, kind: '', no: '1', msg: '' }], { dir: directionOf(TT.get(5), 5, '안암', { dest: '봉화산', way: '' }), down: true }); return pair(TT.get(5), 5, '안암', [l], now, '#a').match(/<p class="p.*?<\/p>/)[0].replace(/<[^>]+>/g, ''); };
  assert.deepEqual([text(20), text(-50), text(-5)], ['보문 출발', '보문 출발', '안암 도착']);
});

test("행선지가 '-2'로 온 열차는 시각표에서 행선지를 찾는다", () => {
  const raw = { subwayId: '1004', updnLine: '하행', trainLineNm: '-2행 - 숙대입구방면', bstatnNm: '-2', btrainNo: '4335', barvlDt: '100', arvlCd: '5', arvlMsg2: '전역 도착', arvlMsg3: '회현', recptnDt: '2026-12-30 23:50:00' }, now = Date.parse('2026-12-30T23:50:10+09:00'), tt = TT.get(3);
  assert.equal(toTrain({ ...raw, arvlMsg3: '뚝섬유원지' }, now).at, '자양'); assert.equal(toTrain({ ...raw, arvlMsg3: '춘의역' }, now).at, '춘의'); assert.equal(toTrain({ ...raw, arvlMsg3: '서울역' }, now).at, '서울');
  for (const [a, b] of [['뚝섬유원지방면', '자양방면'], ['4.19 민주묘지방면', '4.19민주묘지방면'], ['총신대입구', '이수'], ['', '']]) assert.equal(toTrain({ ...raw, trainLineNm: '금정행 - ' + a }, now).way, b);
  assert.equal(toTrain(raw, now).dest, ''); assert.equal(toTrain({ ...raw, trainLineNm: '금정행 - 숙대입구방면' }, now).dest, '금정');
  assert.equal(boards(tt, 3, '서울', [toTrain(raw, now)], now, now, true).flat().find(t => !t.plan).dest, '금정');
  // 6분 늦게 달려도, 어느 역에서 보아도 같은 행선지다
  for (const [k, way] of [['서울', '숙대입구방면'], ['숙대입구', '삼각지방면'], ['이촌', '동작방면'], ['사당', '남태령방면'], ['범계', '금정방면']]) assert.equal(named(tt, k, { dest: '-2', at: '회현', way, stops: 1, eta: null }, now + 5 * 60e3).dest, '금정', k);
  const late = Date.parse('2026-12-31T00:56:20+09:00'), t = (at, stops, way) => ({ line: 3, dir: '상행', dest: '', way, at, stops, state: '', msg: '', kind: '', no: '4', eta: late + stops * 120e3 });
  assert.equal(named(tt, '혜화', t('동대문', 1, '한성대입구방면'), late).dest, '한성대입구');
  const end = boards(tt, 3, '한성대입구', [t('동대문', 2, '성신여대입구방면')], late, late, true).flat(); assert.ok(end.every(x => x.dest && x.dest !== '-2')); assert.equal(end.find(x => !x.plan).dest, '당역종착');
  const here = boards(tt, 3, '한성대입구', [{ ...t('한성대입구', 0, '성신여대입구방면'), eta: null, state: '도착' }], late, late, true).find(l => l.some(x => !x.plan)); assert.deepEqual([here[0].dest, here[0].stops], ['당역종착', 0]);
});

test('이 역에 닿기 전에 끝나는 열차는 어느 역에서도 띄우지 않는다', () => {
  const now = Date.parse('2026-12-31T00:47:40+09:00'), t = (k, stops) => ({ line: 2, dir: '상행', dest: '', way: k + '방면', at: '약수', stops, state: '', msg: '', kind: '', no: '3432', eta: now + 70e3 });
  assert.deepEqual([['종로3가', '안국', 4], ['동대입구', '충무로', 1]].map(([k, w, n]) => named(TT.get(2), k, t(w, n), now).dest), ['독립문', '독립문']);
  assert.deepEqual([['무악재', '홍제', 8], ['구파발', '지축', 13], ['연신내', '구파발', 12]].map(([k, w, n]) => named(TT.get(2), k, t(w, n), now)), [null, null, null]);
  const d = { line: 0, dest: '동묘앞', at: '서울', way: '', stops: 7, eta: null }; assert.equal(stopsShort(TT.get(0), 0, '신설동', d), true); assert.equal(stopsShort(TT.get(0), 0, '종각', d), false); assert.equal(stopsShort(TT.get(0), 0, '동묘앞', d), false);
});

test('시간표 열차에는 방면이 없어도 방향과 이름을 셀 수 있다', () => {
  const now = Date.parse('2026-12-31T00:48:00+09:00'), l = boards(TT.get(1), 1, '신설동', [], now, now, true)[0]; assert.ok(l[0].plan);
  assert.doesNotThrow(() => directionOf(TT.get(1), 1, '신설동', l[0])); assert.doesNotThrow(() => loopName(TT.get(1), '신설동', l[0], now));
});

test('수인분당선 청량리행도 왕십리 쪽 전광판에 나온다', () => {
  const now = Date.parse('2026-12-31T08:12:00+09:00'), t = (dest, at, stops, kind = '') => ({ line: 11, dir: '상행', dest, way: '수내방면', at, stops, state: '', msg: '', kind, no: dest, eta: null });
  const l = boards(TT.get(11), 11, '정자', [t('왕십리', '오리', 2), t('청량리', '수원', 15, '급행')], now); assert.deepEqual(l.find(s => !s[0].plan).filter(x => !x.plan).map(x => x.dest), ['왕십리', '청량리']);
});

test('수인분당선은 청량리까지 이어진다', () => {
  assert.ok(DATA.stations['청량리'].some(([l]) => l === 11));
  const tt = TT.get(11), q = tt.n.indexOf('청량리'), w = tt.n.indexOf('왕십리'), up = tt.t.filter(p => p.s.at(-1) === q), down = tt.t.filter(p => p.s[0] === q);
  assert.ok(up.length && down.length); assert.ok(up.every(p => p.s.at(-2) === w) && down.every(p => p.s[1] === w));
  assert.equal(directionOf(tt, 11, '왕십리', { dest: '청량리', way: '청량리방면' }), String(up[0].w)); assert.equal(directionOf(tt, 11, '청량리', { dest: '고색', way: '왕십리방면' }), String(down[0].w));
});

test('경춘선은 청량리와 광운대까지 이어진다', () => {
  const tt = TT.get(10), W = { 청량리: '회기', 광운대: '상봉' };
  for (const [k, next] of Object.entries(W)) {
    assert.ok(DATA.stations[k].some(([l]) => l === 10), k);
    const q = tt.n.indexOf(k), up = tt.t.filter(p => p.s.at(-1) === q), down = tt.t.filter(p => p.s[0] === q);
    assert.ok(up.length && down.length); assert.ok(up.every(p => p.w === 1 && tt.n[p.s.at(-2)] === next) && down.every(p => p.w === 0 && tt.n[p.s[1]] === next));
    assert.equal(directionOf(tt, 10, '상봉', { dest: k, way: next + '방면' }), '1');
  }
});

test('1~4호선 대합실 화면: 2호선만 방향, 나머지는 행선지. 닿으면 당역 도착', () => {
  const now = Date.parse('2026-12-31T22:28:00+09:00'), t = (line, dest, at, stops, state) => ({ line, dir: '외선', dest, way: '', at, stops, state, eta: null, kind: '', no: '1', msg: '' }), say = (l, k, dir, ...ts) => hall(TT.get(l), l, k, Object.assign(ts, { dir }), now, '#0a0').match(/aria-label="([^"]*)"/)[1];
  const d2 = directionOf(TT.get(1), 1, '구로디지털단지', { dest: '성수', way: '신대방방면' }), d4 = directionOf(TT.get(3), 3, '한성대입구', { dest: '사당', way: '' });
  assert.equal(say(1, '구로디지털단지', d2, t(1, '외선순환', '신도림', 2, '전전역 출발'), t(1, '외선순환', '문래', 3, '')), '신대방역 방향 신도림역 출발, 신대방역 방향 문래역 도착');
  assert.equal(say(1, '구로디지털단지', d2, t(1, '외선순환', '구로디지털단지', 0, '도착')), '신대방역 방향 당역 도착');
  assert.equal(say(1, '구로디지털단지', d2, t(1, '외선순환', '구로디지털단지', 0, '진입')), '신대방역 방향 열차 접근 중');
  assert.equal(say(3, '한성대입구', d4, t(3, '사당', '성신여대입구', 1, '전역 진입'), t(3, '오이도', '성신여대입구', 1, '전역 도착')), '사당행 길음역 출발, 오이도행 성신여대입구역 도착');
  assert.deepEqual(place(['한성대입구', '성신여대입구'], '한성대입구', t(3, '사당', '한성대입구', 0, '진입')), ['성신여대입구역', '출발']);
});

test('서울교통공사 전광판 문구의 글자가 모두 글꼴에 있다', () => {
  const has = JSON.parse(fs.readFileSync(new URL('tools/chars.json', import.meta.url))), src = fs.readFileSync(new URL('public/lcd.js', import.meta.url), 'utf8').replace(/\/\/.*/g, '');
  for (const f of ['SeoulNamsan-Medium', 'SeoulNamsan-ExtraBold']) assert.deepEqual([...new Set(src.match(/[가-힣]/g))].filter(c => !has[f].includes(c)), []);
});

test('막차 화면: 모든 행선지를 둘씩 차례로, 짧게', () => {
  const now = Date.parse('2026-12-30T22:32:00+09:00'), tt = TT.get(1), dir = directionOf(tt, 1, '구로디지털단지', { dest: '성수', way: '신대방방면' }), x = lasts(tt, '구로디지털단지', dir, now);
  assert.equal(x.day, '평일'); assert.deepEqual(x.rows.slice(0, 2), [['서울대입구', '00:52'], ['삼성', '00:31']]);
  const seen = new Set(); let on = 0; for (let s = 0; s < 600; s++) { const p = turn([x], now + s * 1e3); if (p) { on++; p.rows.forEach(r => seen.add(r[0])); } }
  assert.equal(seen.size, x.rows.length); assert.equal(on, 150);
  const t = (stops, state) => Object.assign([{ dest: '외선순환', at: '대림', way: '', stops, state, eta: null, kind: '', no: '1' }], { dir }), last = { ...x, rows: x.rows.slice(0, 2) };
  assert.match(hall(tt, 1, '구로디지털단지', t(1, ''), now, '#0a0', last), /막차\(평일\) 서울대입구행 00:52, 삼성행 00:31/);
  assert.match(hall(tt, 1, '구로디지털단지', t(0, '도착'), now, '#0a0', last), /당역 도착/);
  assert.match(hall(tt, 1, '구로디지털단지', t(1, '전역 도착'), now, '#0a0', last), /막차/); for (const [n, st] of [[1, '전역 출발'], [0, '진입']]) assert.doesNotMatch(hall(tt, 1, '구로디지털단지', t(n, st), now, '#0a0', last), /막차/);
});

test('연말 연장 운행: 그날 밤만 열차를 더하고 뺀다', () => {
  const night = JSON.parse(fs.readFileSync(new URL('public/tt/night.json', import.meta.url)));
  assert.equal(night.date, NIGHT);
  assert.ok(special(Date.parse('2026-12-31T23:00:00+09:00'))); assert.ok(special(Date.parse('2027-01-01T01:30:00+09:00'))); assert.ok(!special(Date.parse('2027-01-01T05:00:00+09:00'))); assert.ok(!special(Date.parse('2026-12-31T03:00:00+09:00')));
  const tt = extend(TT.get(1), 1, night), now = Date.parse('2027-01-01T00:40:00+09:00'), dir = directionOf(tt, 1, '구로디지털단지', { dest: '성수', way: '신대방방면' });
  assert.deepEqual(lasts(tt, '구로디지털단지', dir, now).rows.slice(0, 2), [['서울대입구', '02:00'], ['삼성', '01:43']]);
  for (const l of Object.keys(night.add)) for (const p of night.add[l]) { assert.equal(p.s.length, p.p[0].length); assert.ok(p.p[0].every((x, i, a) => !i || x > a[i - 1])); assert.ok(p.wk[0][0] + p.p[0].at(-1) < 26.4 * 3600); }
  for (const [l, c] of Object.entries(night.cut)) for (const [i, t0] of c) assert.ok(TT.get(+l).t[i].wk.some(x => x[0] === t0));
});

test('역에 닿은 열차는 적어도 30초 동안 도착으로 남는다', () => {
  const t = (stops, state, no = '1') => ({ line: 1, dir: '외선', no, stops, state, eta: null }), seen = new Map(), at = (raw, now) => berth(seen, raw, now).filter(x => x.no === '1').map(x => x.state).join();
  let raw = [t(0, '진입'), t(3, '', '2')]; settle(seen, raw, 0); assert.equal(at(raw, 5e3), '진입'); assert.equal(at(raw, COME), '도착');
  raw = [t(3, '', '2')]; settle(seen, raw, 1e4); // 도착을 못 본 채 자료에서 사라짐
  assert.equal(at(raw, 1e4), '도착'); assert.equal(at(raw, 1e4 + HOLD - 1), '도착'); assert.equal(at(raw, 1e4 + HOLD), ''); assert.equal(berth(seen, raw, 1e4).length, 2);
  seen.clear(); raw = [t(0, '도착')]; settle(seen, raw, 0); raw = [t(0, '출발')]; settle(seen, raw, 1e4); assert.equal(at(raw, 2e4), '도착'); assert.equal(at(raw, HOLD), '출발');
  seen.clear(); raw = [t(0, '도착')]; settle(seen, raw, 0); assert.equal(at(raw, 6e4), '도착'); // 자료가 아직 도착이면 그대로
  settle(seen, [], 9e4); assert.equal(seen.size, 0);
});

test('첫차 화면: 이른 것부터, 낮 12시가 지나면 다음 날 첫차', () => {
  const tt = TT.get(3), dir = directionOf(tt, 3, '한성대입구', { dest: '사당', way: '혜화방면' }), at = s => firsts(tt, '한성대입구', dir, Date.parse(s + '+09:00'));
  const a = at('2026-12-30T09:00:00'); assert.equal(a.what, '첫차'); assert.equal(a.day, '평일'); assert.ok(a.rows.length); assert.deepEqual(a.rows.map(r => r[1]), a.rows.map(r => r[1]).sort()); assert.ok(a.rows.every(r => r[1] >= '05:00' && r[1] < '10:00'));
  assert.equal(at('2026-12-31T23:00:00').day, '주말'); assert.equal(at('2027-01-01T01:30:00').day, '주말'); assert.equal(at('2027-01-03T20:00:00').day, '평일');
  const l = lasts(tt, '한성대입구', dir, Date.parse('2026-12-30T22:00:00+09:00')), seen = new Set(); for (let s = 0; s < 1200; s++) { const p = turn([l, a], s * 1e3); if (p) seen.add(p.what); } assert.deepEqual([...seen].sort(), ['막차', '첫차']);
});

test('4호선에서는 총신대입구(이수), 7호선에서는 이수', () => {
  const now = Date.parse('2027-01-02T12:00:00+09:00'), t = (line, at, stops) => ({ line, dir: '하행', dest: '오이도', at, way: '사당방면', stops, state: '', eta: now + 3e5, kind: '', no: '1' }), tt = TT.get(3);
  const at = (k, a) => { const d = directionOf(tt, 3, k, t(3, a, 1)), l = Object.assign([t(3, a, 1)], { dir: d }); return [hall(tt, 3, k, l, now, '#0a0', null), wide(tt, 3, k, l, now, '#0a0', { '총신대입구(이수)': 'Chongshin Univ.(Isu)' })]; };
  const [h, w] = at('이수', '동작'); assert.match(h, /총신대입구<br>\(이수\)/); assert.match(w, /총신대입구<br>\(이수\)<small>Chongshin Univ\.\(Isu\)/);
  assert.match(at('사당', '이수')[0], />총신대입구<.*>\(이수\)역</s); assert.equal(sign('이수', 6), '이수'); assert.equal(sign('이수', 3), '총신대입구(이수)'); assert.equal(sign('양평|5', 4), '양평');
});
