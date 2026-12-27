"""역 이름과 화면 문구에 쓰는 글자만 남긴 글꼴을 public/fonts 에 만든다. 쓰는 법: subset_fonts.py <원본 글꼴 폴더>"""
import json,sys,os
from fontTools import subset
from fontTools.ttLib import TTFont
H=os.path.dirname(os.path.abspath(__file__)); src=sys.argv[1]; out=f'{H}/../public/fonts'; os.makedirs(out,exist_ok=True)
t=''.join(json.load(open(f'{H}/../public/stations.json'))['stations'])+open(f'{H}/../public/index.html').read()+''.join(open(f'{H}/../{f}').read() for f in ('worker.js','public/app.js','public/format.js'))
import glob
t+=''.join(open(f).read() for f in glob.glob(f'{H}/../public/*.js')+[f'{H}/../public/en.json']+glob.glob(f'{H}/../public/tt/*.json'))+'급행특급직통완행일반임시회송막차진입도착출발전역운행중번째분초후'  # 서울시 응답에 오는 말
t=''.join(sorted(set(t)|set(map(chr,range(32,127)))))
for f in ['SeoulNamsan-Medium','SeoulNamsan-ExtraBold','Korail','Korail-600','JihacheolFull','Pretendard-Medium','Pretendard-Bold']:
    o=subset.Options(); o.flavor='woff2'; font=TTFont(f'{src}/{f}.woff2'); miss=[c for c in t if ord(c)>=0xAC00 and ord(c) not in font.getBestCmap()]
    s=subset.Subsetter(o); s.populate(text=t); s.subset(font); subset.save_font(font,f'{out}/{f}.woff2',o); print(f,os.path.getsize(f'{out}/{f}.woff2'),'없는 글자',len(miss),''.join(miss)[:60])

json.dump({os.path.basename(f)[:-6]:''.join(chr(c) for c in sorted(TTFont(f).getBestCmap()) if 0xAC00<=c<=0xD7A3) for f in sorted(glob.glob(out+'/*.woff2'))},open(f'{H}/chars.json','w'),ensure_ascii=False)  # 테스트용
