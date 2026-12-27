// 화면에 쓰는 글귀. 예) 대화행 / 3분 50초 / 3전역
import { clock } from './tt.js';
export const NOAPI = [17, 18, 19, 20, 23]; // 서울시 API가 다루지 않는 노선: 인천 1·2호선, 의정부, 용인, 김포
const FAR = 30 * 60e3;
const span = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? `${h}시간 ` : '') + (m || !h ? `${m}분` : ''); };
// 한 역 앞이거나 1분 30초 안이면 '곧 도착'
export function when(t, now) {
  if (t.stops === 0 && t.state === '도착') return '도착';
  if (t.plan && t.eta - now > FAR) return clock(t.eta);
  if (t.stops !== null && t.stops <= 1) return '곧 도착';
  if (t.eta === null) return t.state || (t.stops ? '운행 중' : t.msg);
  const s = Math.round((t.eta - now) / 1000);
  return s <= 90 ? '곧 도착' : `${Math.floor(s / 60)}분 ${s % 60}초`;
}
export function where(t, now) {
  if (t.plan && t.eta - now > FAR) return `${span((t.eta - now) / 1000).trim()} 후`;
  if (t.stops === null || t.stops === undefined) return t.plan ? clock(t.eta) : '';
  return t.stops === 0 ? '이번 역' : `${t.stops}전역`;
}
// 노선 하나에서 방향마다 가장 먼저 오는 열차. 떠난 열차는 뺀다
export function rows(trains, line, now) {
  const by = new Map(), rank = t => t.eta ?? now + (t.stops ?? 99) * 120e3;
  for (const t of trains) {
    if (t.line !== line || t.state === '출발' || (t.eta !== null && now - t.eta > 90e3)) continue;
    if (!by.has(t.dir) || rank(t) < rank(by.get(t.dir))) by.set(t.dir, t);
  }
  return [...by.keys()].sort().map(d => by.get(d));
}
export const length = ms => span(Math.round(ms / 60e3) * 60).trim();
