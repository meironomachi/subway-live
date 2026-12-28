// 열차 그림이 새 자리로 건너뛰지 않고 천천히 미끄러지게 한다. 자리는 이 역까지 남은 역 수
const S = new Map(), still = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
export function glide(key, to, now, speed, more) {
  const s = S.get(key), dt = s ? (now - s.t) / 1e3 : 0;
  // 처음 보거나 오래 안 봤거나 크게 뒤로 가면 바로 그 자리에 둔다. 조금 뒤로 가면 자료의 흔들림이므로 멈춰 있는다
  const d = !s || dt > 60 || dt < 0 || to - s.d > 1.2 || still() ? to : to < s.d ? Math.max(to, s.d - speed * dt) : s.d;
  S.set(key, { d, t: now, more }); if (S.size > 300) S.delete(S.keys().next().value); return d;
}
// 이 역에 와 있다가 목록에서 사라진 열차는 그대로 앞으로 빠져나간다
export function leaving(prefix, seen, now, speed, end) {
  const out = [];
  for (const [k, s] of S) {
    if (!k.startsWith(prefix) || seen.has(k)) continue; const d = s.d - speed * (now - s.t) / 1e3;
    if (s.d > .5 || now - s.t > 60e3 || d <= end || still()) S.delete(k); else { S.set(k, { ...s, d, t: now }); out.push({ d, ...s.more }); }
  }
  return out;
}
export const id = t => t.no || `${t.dest}${t.eta}`;
