// 1~8호선 역의 로마자 이름(public/en.json). 쓰는 법: node tools/build_en.mjs <meiro.kr/subway 의 signs.json>
import fs from 'node:fs';
const P = new URL('../public/', import.meta.url), D = JSON.parse(fs.readFileSync(new URL('stations.json', P))), S = JSON.parse(fs.readFileSync(process.argv[2])), out = {};
for (const [k, v] of Object.entries(D.stations)) if (v.some(a => a[0] < 4)) { const n = k.split('|')[0], e = (S[k] ?? S[n] ?? []).find(x => x.en); if (e) out[n] = e.en; }
fs.writeFileSync(new URL('en.json', P), JSON.stringify(out)); console.log(Object.keys(out).length);
