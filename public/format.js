// 화면에 쓰는 글귀. 예) 대화행 / 3분 50초 / 3전역
import { clock } from './tt.js';
export const NOAPI = [17, 18, 19, 20, 23]; // 서울시 API가 다루지 않는 노선: 인천 1·2호선, 의정부, 용인, 김포
const FAR = 30 * 60e3;
const span = s => { const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return (h ? `${h}시간 ` : '') + (m || !h ? `${m}분` : ''); };
const far = (t, now) => t.eta !== null && t.eta - now > FAR; // 한참 뒤에 오는 열차는 시각으로 보인다
// 1분 이하로 남으면 '곧 도착'. 남은 시간을 모르는 열차만 한 역 앞일 때 '곧 도착'으로 본다. 역에 서서 첫차 시각을 기다리는 열차는 남은 시간을 보인다
export function when(t, now) {
  if (far(t, now)) return clock(t.eta);
  const near = !t.parked && (t.eta === null || t.eta - now <= 5 * 60e3);
  if (near && t.stops === 0 && (t.state === '도착' || t.state === '진입')) return t.state === '도착' ? '도착' : '곧 도착';
  if (t.eta === null) return near && t.stops !== null && t.stops <= 1 ? '곧 도착' : t.state || (t.stops ? '운행 중' : t.msg);
  const s = Math.round((t.eta - now) / 1000);
  if (t.est && (s > 60 || t.parked)) return `약 ${Math.max(Math.round(s / 60), 1)}분`; // 시각표로 셈한 값은 초까지 적지 않는다
  return s <= 60 ? '곧 도착' : `${Math.floor(s / 60)}분 ${s % 60}초`;
}
// 곧 닿을 열차인지. 이런 열차가 있을 때만 자료를 자주 받는다. 이미 도착했거나 떠난 열차는 자주 볼 까닭이 없다
export function close(t, now) {
  if (t.plan || t.parked || t.state === '도착' || t.state === '출발') return false;
  if (t.eta !== null && now - t.eta > 40e3) return false;
  // 들어오는 열차에 80초가 남았다고 오기도 하므로, 남은 시간보다 상태를 먼저 믿는다
  return t.stops === 0 && t.state === '진입' || t.stops === 1 && t.state === '전역 출발' || t.eta !== null && t.eta - now <= 50e3;
}
export function where(t, now) {
  if (far(t, now)) return `${span((t.eta - now) / 1000).trim()} 후`;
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
