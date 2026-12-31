"""특별 연장 운행일의 시각표(엑셀을 읽은 new.json)에서 평소와 다른 열차만 뽑아 public/tt/night.json 을 만든다. 쓰는 법: night.py <new.json> <날짜>
add 는 더할 열차(시각표와 같은 모양), cut 은 뺄 열차[묶음 순번, 출발 시각]"""
import json,sys,os
D=os.path.dirname(os.path.abspath(__file__))+'/../public/tt/';new=json.load(open(sys.argv[1]));out={'date':sys.argv[2],'add':{},'cut':{}}
for l,trains in new.items():
    tt=json.load(open(D+f'{l}.json'));N=tt['n'];old=[(k,p,t0,p['p'][f]) for k,p in enumerate(tt['t']) for t0,f in p['wk']]
    pairs={(a,b):p['w'] for p in tt['t'] for a,b in zip(p['s'],p['s'][1:])};full=int(l)>3;hit=set();add=[];cut=set()
    for t in trains:
        s=[N.index(x[0]) for x in t['st']];at=[x[2] for x in t['st'][:-1]]+[t['st'][-1][1]];w=next((pairs[q] for q in zip(s,s[1:]) if q in pairs),None)
        if w is None: print('방향 모름',l,t['no']);continue
        found=[]
        for k,(pi,p,t0,off) in enumerate(old):
            if p['w']!=w:continue
            d=[];j=0
            for a,b in zip(p['s'],off):
                if a in s[j:]:
                    j=s.index(a,j);d.append(abs(t0+b-at[j]));j+=1
            if len(d)>=min(len(s),len(p['s']))*.6 and len(d)>1 and sorted(d)[len(d)//2]<=90:found.append((k,sorted(d)[len(d)//2]))
        same=[k for k,_ in found if old[k][1]['s'][-1]==s[-1] and abs(len(old[k][1]['s'])-len(s))<3]
        if same: hit.update(same);continue
        hit.update(k for k,_ in found)
        if full and at[-1]<24*3600: continue # 낮의 잔차이는 두고 밤만 본다
        cut.update((old[k][0],old[k][2]) for k,_ in found);add.append((t['no'],{'s':s,'w':w,'p':[[x-at[0] for x in at]],'wk':[[at[0],0]],'hol':[]}))
    if full:
        for k,(pi,p,t0,off) in enumerate(old):
            if k not in hit and t0+off[-1]>=24*3600:cut.add((pi,t0))
    c=lambda x:'%d:%02d'%(x//3600,x//60%60)
    print(int(l)+1,'더함',[(n,N[p['s'][0]]+'→'+N[p['s'][-1]],c(p['wk'][0][0])) for n,p in add],'\n   뺌',[(N[tt['t'][a]['s'][0]]+'→'+N[tt['t'][a]['s'][-1]],c(b)) for a,b in sorted(cut)])
    out['add'][l]=[p for _,p in add];out['cut'][l]=[list(x) for x in sorted(cut)]
json.dump(out,open(D+'night.json','w'),separators=(',',':'))
