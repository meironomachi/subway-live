// 서울시 실시간 지하철 도착정보를 대신 불러 주는 서버. 인증키는 비밀 설정(SEOUL_SUBWAY_KEY)에만 둔다.
import DATA from './public/stations.json' with { type: 'json' };

const API = 'http://swopenapi.seoul.go.kr/api/subway';
const CACHE_SEC = 25, NEAR_SEC = 9; // 같은 답을 돌려쓰는 시간. 열차가 가까우면(near=1) 짧게 쓴다
// API의 노선 번호 -> stations.json 의 노선 순번
export const LINE = { 1001: 0, 1002: 1, 1003: 2, 1004: 3, 1005: 4, 1006: 5, 1007: 6, 1008: 7, 1009: 8, 1063: 9, 1067: 10, 1075: 11, 1077: 12, 1065: 13, 1093: 14, 1081: 15, 1032: 16, 1092: 21, 1094: 22 };
// API가 노선도와 다른 이름으로 부르는 역. 앞에서부터 모두 물어보고 합친다.
export const ALIAS = {
  '양평|5': ['양평'], 신촌: ['신촌', '신촌(경의중앙선)'], 이수: ['총신대입구(이수)', '이수'], 자양: ['자양(뚝섬한강공원)', '자양', '뚝섬유원지'],
  천호: ['천호(풍납토성)'], 몽촌토성: ['몽촌토성(평화의문)'], 남한산성입구: ['남한산성입구(성남법원, 검찰청)'], 쌍용: ['쌍용(나사렛대)'], 신길온천: ['능길', '신길온천'], 평택지제: ['지제', '평택지제'], 세종대왕릉: ['세종왕릉', '세종대왕릉'],
  신정: ['신정(은행정)'], 오목교: ['오목교(목동운동장앞)'], 군자: ['군자(능동)'], 아차산: ['아차산(어린이대공원후문)'], 광나루: ['광나루(장신대)'],
  굽은다리: ['굽은다리(강동구민회관앞)'], 새절: ['새절(신사)'], 증산: ['증산(명지대앞)'], 월드컵경기장: ['월드컵경기장(성산)'], 대흥: ['대흥(서강대앞)'],
  안암: ['안암(고대병원앞)'], 월곡: ['월곡(동덕여대)'], 상월곡: ['상월곡(한국과학기술연구원)'], 화랑대: ['화랑대(서울여대입구)'], 응암: ['응암순환(상선)', '응암'],
  공릉: ['공릉(서울산업대입구)', '공릉(서울과학기술대)'], 어린이대공원: ['어린이대공원(세종대)'], 숭실대입구: ['숭실대입구(살피재)'], 상도: ['상도(중앙대앞)'],
};

// 'YYYY-MM-DD HH:MM:SS'(한국 시각) -> ms
export const kst = s => { const t = Date.parse(String(s).replace(' ', 'T').slice(0, 19) + '+09:00'); return Number.isNaN(t) ? null : t; };
const STATE = { 0: '진입', 1: '도착', 2: '출발', 3: '전역 출발', 4: '전역 진입', 5: '전역 도착' };

const NAME = { 뚝섬유원지: '자양', 서울역: '서울', 총신대입구: '이수', 능길: '신길온천', 지제: '평택지제', 세종왕릉: '세종대왕릉', 응암순환: '응암' };
const SAME = new Map(Object.keys(DATA.stations).map(k => k.split('|')[0]).map(n => [n.replace(/\s/g, ''), n])); // '춘의역', '4.19 민주묘지'처럼 조금 다르게 온 이름
const plain = s => { const n = String(s ?? '').replace(/\(.*\)/, '').trim(); return NAME[n] ?? SAME.get(n.replace(/\s/g, '')) ?? SAME.get(n.replace(/\s|역$/g, '')) ?? n; };
// API 한 줄 -> 화면에 쓸 값. 노선도에 없는 노선이거나 10분 넘게 묵은 정보는 버린다.
export function toTrain(r, now) {
  const line = LINE[r.subwayId], at = kst(r.recptnDt);
  if (line === undefined || (at !== null && now - at > 600e3)) return null;
  const [head = '', way = ''] = String(r.trainLineNm ?? '').split(' - ');
  const code = Number(r.arvlCd), msg = String(r.arvlMsg2 ?? '');
  const ord = /^\d{5}/.test(r.ordkey ?? '') ? Number(r.ordkey.slice(2, 5)) : null, n = msg.match(/\[(\d+)\]번째/);
  // '행당 전역출발'처럼 역 이름이 앞에 붙고 띄어쓰기 없이 오기도 한다
  // 8호선은 상태 번호가 늘 1(도착)로 와서 믿을 수 없다. 글귀가 있으면 글귀를 따른다
  const word = msg.replace(/^.+ (전역|전전역) ?(진입|도착|출발)$/, '$1 $2').match(/^(전역|.+) (진입|도착|출발)$/), state = word ? (/^(전)?전역$/.test(word[1]) ? word[1] + ' ' : '') + word[2] : n ? '' : STATE[code] ?? '';
  const stops = n ? Number(n[1]) : word ? ({ 전역: 1, 전전역: 2 })[word[1]] ?? 0 : code <= 2 ? 0 : code <= 5 ? 1 : ord;
  const sec = Number(r.barvlDt);
  const kind = r.btrainSttus && r.btrainSttus !== '일반' ? r.btrainSttus : '';
  // 6호선은 행선지가 '응암순환'으로 온다. 응암에서는 역촌 쪽으로 돈다
  // 드문 행선지는 이름 대신 '-2'로 온다. 그러면 비워 두고 화면에서 시각표로 찾는다(tt.js 의 named)
  const dest = plain([r.bstatnNm, head.replace(/행.*$/, '')].find(s => s && !/^-?\d+$/.test(s.trim()))).replace(/^응암순환$/, '응암');
  return {
    line, dir: r.updnLine ?? '', dest, way: way.replace(/\s*\(.*\)/, '').trim().replace(/^응암순환방면$/, '역촌방면').replace(/^(.+?)(방면)?$/, (_, n, s = '') => plain(n) + s),
    at: plain(r.arvlMsg3 || msg.match(/\((.+)\)$/)?.[1]), // 지금 열차가 있는 역
    // 받은 뒤 흐른 시간을 빼지 않고 도착 예정 시각으로 넘긴다. 초를 주지 않는 노선은 null
    eta: sec > 0 && at !== null ? at + sec * 1000 : null,
    stops, state, msg, kind, last: r.lstcarAt === '1', no: String(r.btrainNo ?? ''),
  };
}

// 서울시 서버가 이따금 끊기므로 한 번 더 물어본다
async function ask(url, get, again = true) {
  try {
    const r = await get(url, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } catch (e) { if (again) return ask(url, get, false); throw e; }
}
export async function arrivals(key, apiKey, now = Date.now(), get = fetch) {
  const names = ALIAS[key] ?? [key], lines = DATA.stations[key].map(l => l[0]);
  const rows = (await Promise.all(names.map(async n => {
    const d = await ask(`${API}/${encodeURIComponent(apiKey)}/json/realtimeStationArrival/0/40/${encodeURIComponent(n)}`, get), code = d.errorMessage?.code ?? d.code;
    if (code === 'INFO-200') return []; // 해당하는 데이터가 없음
    if (code && code !== 'INFO-000') throw new Error(code);
    return d.realtimeArrivalList ?? [];
  }))).flat();
  return rows.map(r => toTrain(r, now)).filter(t => t && lines.includes(t.line));
}

const json = (body, status, cache) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': cache ? `public, max-age=${cache}` : 'no-store' } });

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    if (url.pathname !== '/api/arrivals') return env.ASSETS.fetch(req);
    if (req.method !== 'GET') return json({ error: 'method' }, 405);
    const key = url.searchParams.get('station') ?? '';
    if (!Object.hasOwn(DATA.stations, key)) return json({ error: 'station' }, 404);
    if (!env.SEOUL_SUBWAY_KEY) return json({ error: 'nokey' }, 503);
    // 여러 사람이 같은 역을 봐도 하루 호출 한도를 아끼도록 잠깐 저장해 둔다
    const ck = new Request(`${url.origin}/api/arrivals?station=${encodeURIComponent(key)}`), hit = await caches.default.match(ck);
    const old = hit && url.searchParams.get('near') === '1' && Date.now() - (await hit.clone().json()).now >= NEAR_SEC * 1e3;
    if (hit && !old) { const r = new Response(hit.body, hit); r.headers.set('Cache-Control', 'no-store'); return r; }
    try {
      const body = { now: Date.now(), trains: await arrivals(key, env.SEOUL_SUBWAY_KEY) };
      ctx.waitUntil(caches.default.put(ck, json(body, 200, CACHE_SEC)));
      return json(body, 200);
    } catch (e) {
      console.error('arrivals', key, e.name, /^(HTTP \d+|[A-Z]+-\d+)$/.test(e.message) ? e.message : '');
      return json({ error: e.message === 'ERROR-337' ? 'quota' : 'upstream' }, 502);
    }
  },
};
