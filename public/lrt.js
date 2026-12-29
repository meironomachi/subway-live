// 우이신설선·신림선·김포골드라인·인천 1·2호선·신분당선의 승강장 화면. 신분당선만 글로 된 설명을, 나머지는 현장 사진을 따랐다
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
export const LRT = [12, 17, 18, 21, 22, 23];
// 노선 띠. 이 역이 맨 오른쪽(right%), 앞 역마다 step%씩 왼쪽
function rail(tt, l, station, list, far, right, step, only) {
  const { path } = road(tt, l, station, list.dir, list[0], far), x = d => right - d * step;
  const cars = list.map(t => [t, spot(path, t)]).filter(a => a[1] !== null && a[1] <= far).reverse();
  return `<div class="rail">${path.map((n, d) => n ? `<span class="${d ? '' : 'me'}${name(n).length > 5 ? ' lg' : ''}" style="left:${x(d)}%">${only && d ? '' : esc(name(n)) + (only ? '역' : '')}</span>` : '').join('')}${cars.map(([t, d]) => slot(`${l}|${station}|${list.dir}`, t, d, right, -step, `<i>${esc(t.no || '')}</i>`)).join('')}</div>`;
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
const dx = (tt, station, s, now) => `<div class="lcd lrt dx"><div class="side"><time>${hm(now)}</time><h4>${esc(to(s))}<small>방면</small></h4></div><div class="inf">${s.slice(0, 2).map((t, i) => { const [a, b] = state(t, now); return `<p><small>${i ? '다음' : '이번'}열차</small><b>${esc(bound(t.dest))}</b><i>${a} ${b}</i></p>`; }).join('')}</div>${rail(tt, 12, station, s, 3, 87, 26)}</div>`;
export const lrt = (l, tt, station, sheets, now) => l === 18 ? ic(tt, station, sheets, now) : sheets.map(s => ({ 12: dx, 17: i1, 21: ui, 22: sl, 23: gp })[l](tt, station, s, now)).join('');
