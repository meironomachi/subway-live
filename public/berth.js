// 역에 닿은 열차를 '도착'으로 잠시 붙들어 둔다. 자료는 10~30초마다 오므로, 그대로 그리면 '도착'이 스치듯 지나가거나 아예 빠진다
export const HOLD = 30e3, COME = 25e3; // 도착을 보이는 가장 짧은 시간. 들어오기 시작해서 멈추기까지 넉넉히 잡은 시간
const key = t => `${t.line}|${t.dir}|${t.no}`, here = t => t.no && t.stops === 0 && !t.parked && (t.state === '진입' || t.state === '도착');
// 새 자료가 올 때마다 부른다. seen: 역에 있는(있던) 열차
export function settle(seen, trains, now) {
  const at = new Set();
  for (const t of trains) if (here(t)) { const k = key(t), m = seen.get(k) ?? { come: now, arr: null }; at.add(k); m.t = t; m.in = true; if (t.state === '도착') m.arr ??= Math.min(now, m.come + COME); seen.set(k, m); }
  for (const [k, m] of seen) if (!at.has(k)) { m.in = false; m.arr ??= Math.min(now, m.come + COME); if (now >= m.arr + HOLD) seen.delete(k); } // 들어오던 열차가 자료에서 사라졌으면 닿은 것이다
}
export function berth(seen, trains, now) {
  const stay = new Map();
  for (const [k, m] of seen) { const arr = m.arr ?? m.come + COME; if (now >= arr && (m.in || now < arr + HOLD)) stay.set(k, { ...m.t, stops: 0, state: '도착', eta: arr }); }
  return stay.size ? [...stay.values(), ...trains.filter(t => !stay.has(key(t)))] : trains;
}
