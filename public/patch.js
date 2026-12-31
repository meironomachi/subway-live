// 화면을 통째로 지우고 다시 그리지 않고, 달라진 글자와 속성만 바꾼다. 다시 그리면 스크롤이 밀리고 움직이던 화살표가 처음으로 돌아간다
function morph(a, b) {
  if (a.nodeType !== 1) { if (a.data !== b.data) a.data = b.data; return; }
  for (const { name } of [...a.attributes]) if (!b.hasAttribute(name) && !(a.nodeName === 'CANVAS' && /^(width|height|style)$/.test(name))) a.removeAttribute(name);
  for (const { name, value } of b.attributes) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  kids(a, b);
}
function kids(a, b) {
  const old = [...a.childNodes];
  [...b.childNodes].forEach((n, i) => { const o = old[i]; if (!o) a.append(n); else if (o.nodeName === n.nodeName && o.getAttribute?.('class')?.split(' ')[0] === n.getAttribute?.('class')?.split(' ')[0]) morph(o, n); else o.replaceWith(n); });
  old.slice(b.childNodes.length).forEach(o => o.remove());
}
export function patch(el, html) { const t = document.createElement('template'); t.innerHTML = html; kids(el, document.importNode(t.content, true)); }
