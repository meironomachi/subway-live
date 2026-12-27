"""전광판 점 글꼴(public/led.json)을 만든다. 쓰는 법: python3 tools/build_led.py <neodgm.ttf 경로>
Neo둥근모(OFL 1.1, npm @kfonts/neodgm)를 16x16 점으로 찍어 글자마다 16줄의 16진수로 적는다."""
import json,os,sys
from PIL import Image,ImageDraw,ImageFont
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/')
S=json.load(open(P+'stations.json'));T=''.join(S['stations'])+''.join(''.join(json.load(open(f'{P}tt/{i}.json'))['n']) for i in range(24) if os.path.exists(f'{P}tt/{i}.json'))
T+='들어오고질서있게승차하여주시기바랍니다오늘의마지막는이번열차가다음에정차하는역은입니다예정량행급특직통완일반당전역을에진입하고있습니다도착출발였운분곧시간표막회송임 0123456789:.()ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-·|'
F=ImageFont.truetype(sys.argv[1],16);out={}
for c in sorted(set(T)):
    w=16 if ord(c)>0x2000 else 8;im=Image.new('1',(w,16));d=ImageDraw.Draw(im);d.fontmode='1';d.text((0,0),c,1,font=F);px=im.load()
    out[c]=''.join(f"{sum((1 if px[x,y] else 0)<<(w-1-x) for x in range(w)):0{w//4}x}" for y in range(16))
json.dump(out,open(P+'led.json','w'),ensure_ascii=False,separators=(',',':'));print(len(out),'자')
