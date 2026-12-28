// 기차(KTX·일반열차)가 서는 역. 이름만 같은 다른 역(5호선 양평, 7호선 상동, 김포 마산, 경의·중앙선 양원)은 뺐다
const SITE = 'https://train-live.metro-live.workers.dev/#', STOPS = new Set('서울 청량리 왕십리 옥수 수서 용산 영등포 아산 온양온천 신창 안양 수원 오산 서정리 평택지제 평택 성환 천안 광명 의정부 대곡 양평 상봉 부발 덕소 용문 지평 행신 가평 강촌 남춘천 마석 백양리 사릉 청평 춘천 퇴계원 평내호평 동탄'.split(' '));
export const trainLink = k => k === '판교' ? SITE + encodeURIComponent('판교(경기)') : STOPS.has(k) ? SITE + encodeURIComponent(k) : '';
