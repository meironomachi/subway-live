"""9호선 대합실 전광판의 큰 글자(public/led9.json). 쓰는 법: python3 tools/build_led9.py <Pretendard-Medium.ttf>
Pretendard(OFL 1.1)를 24줄 점으로 찍는다. L은 행선지(24칸), M은 일반열차·급행열차(20칸)."""
import json,os,sys
from PIL import Image,ImageDraw,ImageFont
P=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../public/')
def make(chars,w):
    out={}
    for c in sorted(set(chars)):
        k=8;F=ImageFont.truetype(sys.argv[1],25*k);im=Image.new('L',(24*k,24*k));d=ImageDraw.Draw(im);b=d.textbbox((0,0),c,font=F,anchor='ls');a=F.getlength(c)
        d.text(((24*k-a)/2,21*k),c,255,font=F,anchor='ls');im=im.resize((w,24),Image.BOX);px=im.load()
        out[c]=''.join(f"{sum((1 if px[x,y]>118 else 0)<<(w-1-x) for x in range(w)):0{w//4}x}" for y in range(24))
    return out
names=''.join(json.load(open(P+'tt/8.json'))['n'])+'당역종착'
json.dump({'L':make(names,24),'M':make('일반급행열차',20)},open(P+'led9.json','w'),ensure_ascii=False,separators=(',',':'))
