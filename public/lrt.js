// 우이신설선·신림선·김포골드라인·인천 1·2호선·신분당선·공항철도·GTX-A의 승강장 화면. 모두 현장 사진을 보고 새로 그렸다
import { boards } from './board.js';
import { road, spot, slot } from './lcd.js';
import { bound } from './tt.js';
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), name = k => k.split('|')[0];
const kst = now => new Date(now + 9 * 3600e3), hm = now => kst(now).toISOString().slice(11, 16);
const day = (now, w = true) => { const k = kst(now); return `${k.getUTCMonth() + 1}월 ${k.getUTCDate()}일${w ? `(${'일월화수목금토'[k.getUTCDay()]})` : ''}`; };
const to = s => (s.find(t => !t.end) ?? s[0]).dest; // 이 화면의 방면. 당역종착 열차는 빼고 본다
const airy = s => s.length === 2 ? `${s[0]}&emsp;${s[1]}` : esc(s); // 두 글자 역은 벌려 쓴다
const mins = (t, now) => t.eta === null ? `${t.stops}역 전` : `${Math.max(1, Math.round((t.eta - now) / 60e3))}분 후`;
const SUB = { 북한산우이: '도선사입구', 관악산: '서울대' }; // 화면에 함께 적는 부역명
const state = (t, now) => t.stops === 0 && !t.parked && !t.plan ? ['당역', '도착'] : t.stops === 1 && !t.parked ? ['전역', t.state === '전역 도착' || t.plan && t.eta - now > 60e3 ? '도착' : '출발'] : ['', mins(t, now)];
export const LRT = [12, 13, 16, 17, 18, 21, 22, 23];
// 노선 띠. 이 역이 맨 오른쪽(right%), 앞 역마다 step%씩 왼쪽
function rail(tt, l, station, list, far, right, step, only, txt = esc) {
  const { path } = road(tt, l, station, list.dir, list[0], far), x = d => right - d * step;
  const cars = list.map(t => [t, spot(path, t)]).filter(a => a[1] !== null && a[1] <= far).reverse();
  return `<div class="rail">${path.map((n, d) => n ? `<span class="${d ? '' : 'me'}${name(n).length > 5 ? ' lg' : ''}" style="left:${x(d)}%">${only && d ? '' : txt(name(n)) + (only ? '역' : '')}</span>` : '').join('')}${cars.map(([t, d]) => slot(`${l}|${station}|${list.dir}`, t, d, right, -step, `<i>${esc(t.no || '')}</i>`)).join('')}</div>`;
}
const ui = (tt, station, s, now) => `<div class="lcd lrt ui"><time>${hm(now)}</time><em>UI</em>${[0, 1].map(i => { const t = s[i]; return t ? `<p><small>${i ? '다음' : '이번'}열차</small><b>${esc(t.dest)}${SUB[t.dest] ? `<span>(${SUB[t.dest]})</span>` : ''}</b><i>일반열차</i></p>` : '<p></p>'; }).join('')}${rail(tt, 21, station, s, 3, 88, 26)}</div>`;
const sl = (tt, station, s, now) => `<div class="lcd lrt sl"><div class="side"><h3>신림선 경전철</h3><time><small>${day(now, false)}</small>${hm(now)}</time><h4>${esc(to(s))}${SUB[to(s)] ? `<br>(${SUB[to(s)]})` : ''}<b>방&emsp;면</b></h4></div><div class="inf">${s.slice(0, 2).map((t, i) => { const [a, b] = state(t, now); return `<p><small>${i ? '다음' : '이번'}열차</small><b>${esc(bound(t.dest))}</b><i>${a} ${b}</i></p>`; }).join('')}</div>${rail(tt, 22, station, s, 2, 85, 35)}</div>`;
// 양촌 쪽은 노랑, 김포공항 쪽은 파랑
const gp = (tt, station, s, now) => { const out = to(s) !== '김포공항'; return `<div class="lcd lrt gp${out ? '' : ' in'}"><div class="top"><time><small>${day(now)}</small>${hm(now).replace(':', ' ')}</time><h3>${out ? '양촌' : '김포공항'} 방면</h3><em>김포 <b>GOLDLINE</b></em></div>${s.slice(0, 2).map((t, i) => `<p><small>${i ? '다음' : '이번'}열차</small><b>${airy(t.dest)}</b><small>${t.end ? '' : '행'}</small></p>`).join('')}${rail(tt, 23, station, s, 3, 88, 26, true)}</div>`; };
// 인천 2호선은 두 방향이 한 장이다
const ic = (tt, station, sheets, now) => `<div class="lcd lrt i2"><div class="side"><h3>인천교통공사</h3><time><small>${day(now)}</small>${hm(now)}</time></div><div>${sheets.map(s => { const t = s[0], [a, b] = state(t, now), up = s.dir === '0'; return `<section class="${up ? 'yy' : 'oo'}"><h4><b>${up ? '검단오류' : '운연'}</b> 방면</h4><p><small>이번열차</small><span><b>${esc(t.dest)}</b>${t.end ? '' : ' 행'}</span><i>${a ? `<b>${a}</b> ` : ''}${b}</i></p>${rail(tt, 18, station, s, 2, 86, 38)}</section>`; }).join('')}</div></div>`;
// 인천 1호선은 문장으로 알린다. 시간표로 이 역을 막 떠난 열차가 있으면 25초 동안 '방금 출발'
const i1 = (tt, station, s, now) => {
  const gone = boards(tt, 17, station, [], now - 25e3, now, true).find(x => x[0].dir === s[0].dir)?.find(t => t.eta < now), t = gone ?? s[0], [a, b] = state(t, now);
  const say = gone ? ['열차가 방금 ', '출발', ' 하였습니다.'] : a === '전역' ? [`열차가 전역${b === '도착' ? '에' : '을'} `, b, ' 하였습니다.'] : a ? ['열차가 ', b, ' 하였습니다.'] : ['열차는 ', b, ' 도착합니다.'];
  const list = Object.assign([...gone ? [{ ...gone, at: station, stops: 0 }] : [], ...s.filter(x => x.eta !== gone?.eta)], { dir: s.dir });
  return `<div class="lcd lrt i1"><div class="top"><span>${day(now)}</span><time>${hm(now)}</time></div><p><b>${esc(t.dest)}</b>${t.end ? '' : ' <em>행</em>'}<br>${say[0]}<i>${say[1]}</i>${say[2]}</p>${rail(tt, 17, station, list, 2, 86, 37)}</div>`;
};
// 신분당선. 신사 쪽 열차는 왼쪽에서, 광교 쪽 열차는 오른쪽에서 온다. 화면은 한글과 영문을 번갈아 띄운다
const DXEN = { 신사: 'Sinsa', 광교: 'Gwanggyo', 정자: 'Jeongja', 당역종착: 'Terminating' };
const dx = (tt, station, s, now) => {
  const out = s.dir === '1', en = Math.floor(now / 6e3) % 2 === 1, k = kst(now), h = k.getUTCHours(), ap = `${h < 12 ? 'AM' : 'PM'} ${String(h % 12 || 12).padStart(2, '0')}:${hm(now).slice(3)}`;
  return `<div class="lcd lrt dx${out ? ' out' : ''}"><div class="top"><em>DX<small>LINE</small></em><h3>${esc(to(s))} 방면</h3><time>${ap}</time></div>${s.slice(0, 2).map((t, i) => `<p><small>${en ? ['THIS', 'NEXT'][i] : ['이번열차', '다음열차'][i]}</small><b>${en ? DXEN[t.dest] ?? esc(t.dest) : esc(t.dest) + (t.dest === '광교' ? '(경기대)' : '')}</b><i>${en || t.end ? '' : '행'}</i></p>`).join('')}${rail(tt, 12, station, s, 3, out ? 11 : 89, out ? -26 : 26, false, n => ({ 청계산입구: '청계산<br>입구', 양재시민의숲: '양재<br>시민의숲' })[n] ?? (n.length > 3 ? `<em>${esc(n)}</em>` : esc(n)))}</div>`;
};
// 공항철도. 두 방향이 한 장이고, 서울역 쪽 열차는 왼쪽에서, 인천공항 쪽 열차는 오른쪽에서 온다
const AREX = { 서울: ['A01', 'Seoul'], 공덕: ['A02', 'Gongdeok'], 홍대입구: ['A03', 'Hongik Univ.'], 디지털미디어시티: ['A04', 'Digital Media City'], 마곡나루: ['A042', 'Magongnaru'], 김포공항: ['A05', "Gimpo Int'l Airport"], 계양: ['A06', 'Gyeyang'], 검암: ['A07', 'Geomam'], 청라국제도시: ['A071', "Cheongna Int'l City"], 영종: ['A072', 'Yeongjong'], 운서: ['A08', 'Unseo'], 공항화물청사: ['A09', 'Airport Cargo Terminal'], 인천공항1터미널: ['A10', 'Airport Terminal 1'], 인천공항2터미널: ['A11', 'Airport Terminal 2'] };
// 어느 역에 닿았는지, 떠났는지. '진입'은 실물 문구에 없으므로 아직 그 앞 역 출발로 본다
const seat = (path, at, state, none = '') => { const i = path.indexOf(at), s = state.match(/(도착|출발|진입)$/)?.[0]; if (state === '전전역 출발' && i >= 0 && path[i + 1]) return [path[i + 1], s]; return s !== '진입' ? [at, s ?? none] : i >= 0 && path[i + 1] ? [path[i + 1], '출발'] : [at, '도착']; };
const T12 = s => s.replace(/^인천공항(\d)터미널$/, '인천공항T$1'), arn = s => s === '서울' ? '서울역' : T12(s);
const T2L = s => ({ 디지털미디어시티: '디지털<br>미디어시티', 공항화물청사: '공항화물<br>청사', 인천공항1터미널: '인천공항<br>T1', 인천공항2터미널: '인천공항<br>T2' })[s] ?? esc(arn(s)); // 긴 이름은 줄을 바꾼다
const ax = (tt, station, sheets, now) => {
  const sides = ['0', '1'].map((dir, i) => ({ dir, m: i ? 19.5 : -19.5, list: Object.assign([...sheets.find(s => s.dir === dir) ?? []], { dir }) }));
  const half = ({ dir, list: [t] }) => {
    if (!t) return '<section></section>'; const here = t.stops === 0 && !t.plan && !t.parked, { path } = road(tt, 13, station, dir, t, 12), [place, st] = seat(path, here ? station : t.at, t.state, '도착'), n = arn(name(place || ''));
    return `<section><b${n.length > 6 ? ' class="xl"' : n.length > 5 ? ' class="lg"' : ''}>${place && (here || t.stops) ? airy(n) : ''}</b><i>${place && (here || t.stops) ? st : ''}</i>${here || t.eta === null ? '' : `<p><strong>${Math.max(1, Math.round((t.eta - now) / 60e3))}</strong><span>분후<br>도착예정</span></p>`}</section>`;
  };
  const line = sides.map(({ dir, m, list }) => {
    const { path } = road(tt, 13, station, dir, list[0], 2);
    return path.slice(1).map((n, j) => { const s = name(n); return n ? `<span style="left:${50 + m * (j + 1)}%"><u>${AREX[s]?.[0] ?? ''}</u>${m > 0 ? '◀'.repeat(j + 1) + ' ' : ''}${T2L(s)}${m < 0 ? ' ' + '▶'.repeat(j + 1) : ''}<small>${esc(AREX[s]?.[1] ?? '')}</small></span>` : ''; }).join('')
      + list.map(t => [t, spot(path, t)]).filter((a, i, all) => a[1] !== null && a[1] <= 2 && all.findIndex(b => b[1] !== null && Math.abs(b[1] - a[1]) < .75) === i).reverse().map(([t, d]) => slot(`13|${station}|${dir}`, t, d, 50, m, `<b>${t.end ? '당역종착' : esc(arn(t.dest)) + '행'}</b><i></i>`)).join('');
  }).join('');
  const me = name(station);
  return `<div class="lcd lrt ax"><div class="in2"><h4>서울역 <small>방면</small><span>To Seoul</span></h4><div class="mid"><em>A'REX</em><time>${hm(now)}<small>${day(now)}</small></time></div><h4>인천공항 <small>방면</small><span>To Incheon Int'l Airport</span></h4>${half(sides[0])}${half(sides[1])}</div><div class="rail">${line}<strong${arn(me).length > 3 ? ' class="lg"' : ''}>${me === '청라국제도시' ? '청라<br>국제도시' : T2L(me)}<small>${esc(AREX[me]?.[1] ?? '')}</small></strong></div></div>`;
};
// GTX-A. 시간표가 없어 실시간 위치만으로 채운다. 두 구간이 떨어져 있다
const GTX = [['운정중앙', '킨텍스', '대곡', '연신내', '서울'], ['수서', '성남', '구성', '동탄']];
export function gtx(station, trains) {
  const me = name(station), seg = GTX.find(s => s.includes(me)); if (!seg) return [];
  return ['1', '0'].map(dir => {
    const way = dir === '1' ? seg : [...seg].reverse(), i = way.indexOf(me), seen = new Set();
    const list = trains.filter(t => t.line === 16 && (t.dir === '하행') === (dir === '1')).map(t => ({ ...t, stops: i - way.indexOf(name(t.at || '')), to: way.indexOf(t.dest) }))
      .filter(t => way.includes(name(t.at || '')) && t.stops >= 0 && t.to >= i && !(t.stops === 0 && t.state === '출발') && !seen.has(t.no) && seen.add(t.no))
      .map(t => t.dest === me ? { ...t, dest: '당역종착', end: true } : t);
    const here = list.filter(t => !t.stops), come = here.find(t => t.state === '진입') ?? here[0]; // 이미 닿은 열차가 자료에 남아 있으면 지금 들어오는 것만
    return Object.assign([...come ? [come] : [], ...list.filter(t => t.stops).sort((a, b) => a.stops - b.stops || /출발$/.test(b.state) - /출발$/.test(a.state))].slice(0, 3), { dir, d: dir, path: [0, 1, 2, 3].map(d => way[i - d] ?? '') });
  }).filter(s => s.length);
}
const gx = (station, s) => {
  const x = d => 89 - d * 26;
  return `<div class="lcd lrt gx"><em>GTX</em>${[0, 1].map(i => { const t = s[i]; if (!t) return '<p></p>'; const [at, st] = seat(s.path, name(t.at), t.state); return `<p><b>${esc(bound(t.dest))}</b><span>${airy(at === s.path[0] ? '당역' : at)}</span><i>${st}</i></p>`; }).join('')}<div class="rail">${s.path.map((n, d) => n ? `<span style="left:${x(d)}%">${esc(n)}</span>` : '').join('')}${s.map(t => [t, spot(s.path, { ...t, at: name(t.at) })]).filter(a => a[1] !== null).reverse().map(([t, d]) => slot(`16|${station}|${s.dir}`, t, d, 89, -26, `<b>${esc(t.no || '')}</b><i>${esc(t.end ? name(station) : t.dest)}행</i>`)).join('')}</div></div>`;
};
export const lrt = (l, tt, station, sheets, now) => l === 18 ? ic(tt, station, sheets, now) : l === 13 ? ax(tt, station, sheets, now) : l === 16 ? sheets.map(s => gx(station, s)).join('') : sheets.map(s => ({ 12: dx, 17: i1, 21: ui, 22: sl, 23: gp })[l](tt, station, s, now)).join('');
