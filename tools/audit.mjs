// '곧 도착' 불시 점검. 무작위로 고른 역에서 '곧 도착'으로 뜬 열차가 정말 들어오는지 따라가 본다.
// 쓰는 법: node tools/audit.mjs [역 수=20] (역마다 1~4번 조회하므로 하루 한도 1,000회를 생각할 것)
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { board } from '../public/board.js';
import { when, where, NOAPI } from '../public/format.js';
const P = new URL('../public/', import.meta.url), D = JSON.parse(fs.readFileSync(new URL('stations.json', P))), T = new Map();
const tt = l => T.get(l) ?? T.set(l, JSON.parse(fs.readFileSync(new URL(`tt/${l}.json`, P)))).get(l), wait = ms => new Promise(r => setTimeout(r, ms));
const get = k => new Promise(r => execFile('curl', ['-sS', '-m', '15', '-G', 'https://seoul.metro-live.workers.dev/api/arrivals', '--data-urlencode', 'station=' + k], (e, o) => { try { r(JSON.parse(o)); } catch { r({ error: 'bad' }); } }));
const ok = l => l !== 16 && !NOAPI.includes(l), all = Object.keys(D.stations).filter(k => D.stations[k].some(([l]) => ok(l))), picks = [];
while (picks.length < Math.min(Number(process.argv[2]) || 20, all.length)) { const k = all[Math.floor(Math.random() * all.length)]; if (!picks.includes(k)) picks.push(k); }
const same = (a, b) => a.line === b.line && a.dir === b.dir && a.dest === b.dest && a.kind === b.kind, here = t => t.stops === 0 && ['진입', '도착', '출발'].includes(t.state);
const watch = []; let soon = 0, bad = 0, fail = 0;
for (let n = 0; n < 4; n++) {
  if (n) await wait(35e3);
  await Promise.all(picks.map(async k => {
    if (n && !watch.some(w => w.k === k && !w.done)) return;
    const d = await get(k), now = Date.now(); if (!d.trains) { fail++; console.log('조회 실패', k, d.error); return; }
    if (!n) for (const [l] of D.stations[k].filter(x => ok(x[0]))) for (const t of board(tt(l), l, k, d.trains, now, now)) {
      const w = when(t, now); console.log(`${D.lines[l][0]} ${k} ${t.dest}행 ${w} ${where(t, now)}${t.plan ? ' (시간표)' : ''}`);
      if (w !== '곧 도착' || t.plan) continue; soon++;
      if (t.eta !== null && t.eta - now > 61e3 && t.state !== '진입') { bad++; console.log('  !! 1분 넘게 남음', JSON.stringify(t)); }
      watch.push({ k, t, l, at: now, done: here(t) });
    }
    else for (const w of watch.filter(w => w.k === k && !w.done)) { const c = d.trains.filter(t => same(t, w.t)), near = c.find(t => t.stops !== null && t.stops <= 1 && !here(t)); if (c.some(here) || !near) { w.done = true; console.log(`  ${D.lines[w.l][0]} ${k} ${w.t.dest}행: ${Math.round((now - w.at) / 1e3)}초 안에 들어옴`); } else w.last = near; }
  }));
}
for (const w of watch.filter(w => !w.done)) { bad++; console.log(`  !! ${D.lines[w.l][0]} ${w.k} ${w.t.dest}행: 1분 45초가 지나도 들어오지 않음`, JSON.stringify({ 처음: w.t, 지금: w.last })); }
console.log(`역 ${picks.length}곳, 곧 도착 ${soon}대, 어긋남 ${bad}대, 조회 실패 ${fail}번`);
