# 실시간 전철 노선도

일기 앱과 분리된 독립 사이트입니다. 노선도에서 역을 누르면 `대화행 3분 50초 3전역` 형식으로 도착 정보를 보여 줍니다.

## 배포 (Cloudflare Workers, https://seoul.metro-live.workers.dev)

1. 서울 열린데이터광장에서 **실시간 지하철 인증키**를 발급받습니다(일반 인증키와 다릅니다).
2. 이 폴더에서 실행합니다.

       npx wrangler deploy
       npx wrangler secret put SEOUL_SUBWAY_KEY

키 없이 화면만 보려면 주소 뒤에 `?demo` 를 붙입니다. 로컬 실행은 `npx wrangler dev`(키는 `.dev.vars`), 테스트는 `npm test` 입니다.

## 노선도 고치기

`tools/base.svg`(meiro.kr/subway 도식)를 `tools/layout.py` 의 배치로 다시 그립니다. 역 자리나 꺾이는 점을 고친 뒤:

    python3 tools/build_map.py
    python3 tools/subset_fonts.py <원본 글꼴 폴더>   # 새 글자가 생겼을 때만

## 시간표와 길찾기

`public/tt/<노선 순번>.json` 은 공개 시각표를 줄인 것입니다. 실시간 열차가 없는 방향의 다음 열차와 길찾기(`public/route.js`)에 씁니다. 자료가 새로 나오면 원본을 한 폴더에 모아 다시 만듭니다(파일 이름은 스크립트 첫머리에 있습니다).

    python3 -I tools/build_tt.py <원본 폴더>

- 국가철도공단 [전체_도시철도운행정보_20260630](https://data.kric.go.kr/rips/M_01_01/detail.do?id=900): 대부분의 노선. 노선마다 기준일이 달라 우이신설선(2022)·의정부경전철(2023)은 오래된 시각표입니다.
- 인천교통공사 열차운행시각표(공공데이터포털 15051203~15051210): 인천 1호선(2025-04-12), 2호선(2025-06-30)
- 환승 시간, 용인선 역간 시간: [subway-etl](https://github.com/minseok852/subway-etl) (서울교통공사 환승역거리 소요시간 등, 공공누리 제1유형). 자료에 없는 환승은 5분, 신촌(2호선-경의·중앙선)은 10분으로 둡니다.
- 용인에버라인은 시각이 공개되지 않아 길찾기에서만 어림하고, GTX-A는 자료가 없어 길찾기에서 뺍니다.
- 원본에서 한 역의 시각이 잘못 적힌 열차(김포 129, 신림 30)는 같은 구간의 다른 열차에 맞춰 바로잡고, 비어 있는 의정부경전철 종착 시각은 반대 방향 첫 구간 시간으로 채웠습니다.

## 확인이 필요한 것

- `worker.js` 의 `ALIAS`(API가 쓰는 역 이름)와 `LINE`(노선 번호)은 실제 응답으로 아직 대조하지 못했습니다.
- 인천 1·2호선, 의정부·용인경전철, 김포골드라인은 실시간 정보가 없어 시간표로 보여 줍니다.
- 2호선 시각표에는 도는 열차도 성수행으로 적혀 있어, 성수에 닿은 뒤 6분 안에 떠나는 열차와 짝지어지면 내선·외선순환으로 봅니다(추정).
- `public/tt.js` 의 공휴일은 2027년까지만 적혀 있습니다.

## 전광판 보기
모양과 문구는 승강장 사진과, 현지 사진을 보고 만든 [전광판 시뮬레이터](https://r113.sakura.ne.jp/p/hasshahyo/korea-korail-metropolitan/index.html)에 적힌 실물 문구를 참고했다(코드는 가져오지 않음).
코레일이 운영하는 역에서는 도착 정보를 승강장 전광판 모양으로 볼 수 있다(`public/led.js`). 점 글꼴 `public/led.json`은 Neo둥근모(OFL 1.1, npm `@kfonts/neodgm`)를 `tools/build_led.py`로 찍은 것이다. 9호선은 대합실 전광판 모양이고(`public/led9.js`), 큰 글자 `public/led9.json`은 Pretendard를 `tools/build_led9.py`로 찍은 것이다.
서울교통공사 역은 승강장 화면 모양이다(`public/lcd.js`). 1~4호선은 방향마다 한 장, 5~8호선은 두 방향이 한 장이고, 로마자 역명 `public/en.json`은 `tools/build_en.mjs`로 만든다.
우이신설선·신림선·김포골드라인·인천 2호선은 노선마다 다른 승강장 화면이다(`public/lrt.js`). 배치와 색은 [2427junction](https://2427junction.com/koreaseoultop.html)의 현장 사진을 보고 새로 그렸다(사진은 쓰지 않음). 신림선 오른쪽 칸은 실물에서 홍보 영상이 나오는 자리라 도착 안내로 바꿨고, 사진에 없는 부분(번호 없는 열차 그림, 'N분 후')은 어림이다. 신분당선·공항철도·인천 1호선·의정부·용인·GTX-A와 서해선 남쪽 구간은 실물 자료를 찾지 못해 만들지 않았다.
