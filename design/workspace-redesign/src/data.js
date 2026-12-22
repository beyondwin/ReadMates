// 모두 가상의 클럽과 사람이다. 책 제목은 개발용 예시 데이터에서 가져왔다.
const P = {
  seowoo: { name: '김서우', art: 'curly', host: true, since: '2025.11', mail: 'host@example.com' },
  doyun: { name: '안도윤', art: 'crowpen', since: '2025.11', mail: 'member1@example.com' },
  yujin: { name: '최유진', art: 'glasses', since: '2025.11', mail: 'member2@example.com' },
  haneul: { name: '김하늘', art: 'catstack', since: '2026.01', mail: 'member3@example.com' },
  yunseo: { name: '송윤서', art: 'headphones', since: '2026.02', mail: 'member4@example.com' },
  suhyun: { name: '이수현', art: 'loupe', since: '2025.12', mail: 'member5@example.com' },
  bom: { name: '한봄', art: 'r9', mail: 'spring@example.com' },
  yeoreum: { name: '오여름', art: 'r10', mail: 'summer@example.com' },
}
const BOOK = {
  fish: {
    t: '물고기는 존재하지 않는다',
    a: '룰루 밀러',
    img: 8,
    ar: 0.643,
    c: 'forest',
    n: 8,
    d: '12월 30일 (수)',
    short: '12.30',
    art: 'fish',
  },
  goethe: {
    t: '괴테는 모든 것을 말했다',
    a: '스즈키 유이',
    img: 7,
    ar: 0.685,
    c: 'mint',
    n: 7,
    d: '5월 14일 (목)',
    short: '5.14',
  },
  charlie: {
    t: '가난한 찰리의 연감',
    a: '찰리 멍거',
    img: 6,
    ar: 0.693,
    c: 'forest',
    n: 6,
    d: '4월 15일 (수)',
    short: '4.15',
  },
  zidae: { t: '지대넓얕 무한', a: '채사장', img: 5, ar: 0.724, c: 'mustard', n: 5, d: '3월 18일 (수)', short: '3.18' },
  inside: {
    t: '내 안에서 나를 만드는 것들',
    a: '러셀 로버츠',
    img: 4,
    ar: 0.704,
    c: 'mint',
    n: 4,
    d: '2월 25일 (수)',
    short: '2.25',
  },
  winter: {
    t: '우리가 겨울을 지나온 방식',
    a: '문미순',
    img: 3,
    ar: 0.675,
    c: 'brick',
    n: 3,
    d: '1월 21일 (수)',
    short: '1.21',
  },
  good: {
    t: '냉정한 이타주의자',
    a: '윌리엄 맥어스킬',
    img: 2,
    ar: 0.705,
    c: 'plum',
    n: 2,
    d: '12월 17일 (수)',
    short: '12.17',
    y: 2025,
  },
  fact: {
    t: '팩트풀니스',
    a: '한스 로슬링',
    img: 1,
    ar: 0.656,
    c: 'denim',
    n: 1,
    d: '11월 26일 (수)',
    short: '11.26',
    y: 2025,
  },
  voice: { t: '목소리를 드릴게요', a: '정세랑', c: 'mustard', art: 'caller', n: 9 },
  light: { t: '아주 희미한 빛으로도', a: '최은영', c: 'denim', art: 'r5', n: 9 },
  trip: { t: '여행의 이유', a: '김영하', c: 'mint', art: 'crowpen', n: 9 },
}
const Q = [
  {
    p: 'seowoo',
    at: '64쪽',
    t: '지진이 나던 밤, 왜 물고기부터 챙겼을까요?',
    a: '지진이 나던 밤,',
    b: '왜 물고기부터 챙겼을까요?',
  },
  {
    p: 'doyun',
    at: '72쪽',
    t: '이름표를 다시 달 때, 조던은 뭘 지키고 싶었을까요?',
    a: '이름표를 다시 달 때,',
    b: '조던은 뭘 지키고 싶었을까요?',
  },
  {
    p: 'yujin',
    at: '186쪽',
    t: '언제부터 조던을 응원하기가 불편해졌나요?',
    a: '언제부터 조던을',
    b: '응원하기가 불편해졌나요?',
  },
  {
    p: 'haneul',
    at: '208쪽',
    t: '내가 붙여 준 이름 때문에 누군가를 오해한 적 있나요?',
    a: '내가 붙여 준 이름 때문에',
    b: '누군가를 오해한 적 있나요?',
  },
  {
    p: 'yunseo',
    at: '262쪽',
    t: '물고기라는 말이 사라지면 뭐라고 부르고 싶어요?',
    a: '물고기라는 말이 사라지면',
    b: '뭐라고 부르고 싶어요?',
  },
]
/* 모임 날까지 더 들어오는 질문 */
const Q2 = [
  {
    p: 'doyun',
    at: '270쪽',
    t: '이름을 잃은 물고기는 자유로워졌을까요?',
    a: '이름을 잃은 물고기는',
    b: '자유로워졌을까요?',
  },
  {
    p: 'yujin',
    at: '148쪽',
    t: '잘못을 알고도 멈추지 못한 적이 있나요?',
    a: '잘못을 알고도',
    b: '멈추지 못한 적이 있나요?',
  },
  { p: 'seowoo', at: '227쪽', t: '내 삶의 질서는 누가 만든 걸까요?', a: '내 삶의 질서는', b: '누가 만든 걸까요?' },
]
/* 지금 이 화면을 보는 사람. 보통은 안도윤이고, 한봄은 받아들여지기 전(meVis)과 막 들어온 뒤(meNew)가 다르다 */
const meVis = (c) => !!c.db.view || (c.db.me === 'bom' && !c.db.joined)
const meNew = (c) => c.db.me === 'bom' && !!c.db.joined && !c.db.view
/* 이번 모임 명단에 없는 사람: 명단에서 빠졌거나 다음 모임부터 함께하기로 했다 */
const meOut = (c) => !!c.db.out || (meNew(c) && c.db.joined === 'next')
const meCrew = (c) => [...CAST, ...(meNew(c) ? ['bom'] : [])].filter((p) => !(meOut(c) && p === c.db.me))
/* 내가 맨 앞에 오는 차례 */
const meTop = (c) => meCrew(c).sort((a, b) => (b === c.db.me) - (a === c.db.me))
const qs = (c) => (c.time === 'prep' ? [...Q, ...(c.db.q > 1 && !meNew(c) ? [Q2[0]] : [])] : [...Q, ...Q2])
/* 참석 의사: 안도윤의 답은 멤버 화면에서 바꾸면 호스트 화면에도 바뀐다 */
const rsvps = (c) => ({
  seowoo: 'go',
  yujin: 'go',
  haneul: 'go',
  yunseo: c.time === 'prep' ? 'maybe' : 'go',
  suhyun: c.time === 'prep' ? '' : 'no',
  doyun: meNew(c) ? 'go' : c.db.rsvp,
  ...(meNew(c) ? { bom: c.db.rsvp, peBom: c.db.rsvp } : {}),
})
/* 새 모임의 참석 의사. 모임을 연 호스트는 온다고 적어 둔다 */
const rsvp9s = (c) => ({ seowoo: 'go', [c.db.me]: c.db.rsvp9 || '' })
const CAST = ['seowoo', 'doyun', 'yujin', 'haneul', 'yunseo', 'suhyun']
const LINES = [
  { p: 'seowoo', t: '질서를 찾을수록 더 많은 질문이 생겨요.' },
  { p: 'yujin', t: '한 번 더 들여다보게 만드는 책이었어요.' },
  { p: 'haneul', t: '이름을 붙이는 일이 이렇게 무거운 줄 몰랐어요.' },
]
/* 시점: 회차 하나를 호스트와 멤버가 함께 지나간다 */
const TIMES = [
  ['first', '첫 모임 전', '클럽을 막 만들었다'],
  ['prep', '8일 전', '12월 22일 화요일'],
  ['day', '모임 날', '12월 30일 수요일'],
  ['after', '다음 날', '12월 31일 목요일'],
  ['record', '기록 정리', '1월 2일 토요일'],
  ['done', '전달한 뒤', '1월 4일 월요일'],
]
const DAYNAME = ['일', '월', '화', '수', '목', '금', '토']
/* 아홉 번째 모임: 새 모임 화면에서 고른 책과 날짜 */
const next9 = (c) => {
  if (c.db.byhand && typeof BOOK.mine === 'object')
    Object.assign(BOOK.mine, { t: c.db.nt || '책 제목', a: c.db.na || '지은이' })
  const d = c.db.day || 27
  return {
    b: c.db.byhand ? 'mine' : c.db.pick || 'trip',
    d,
    date: `1월 ${d}일 ${DAYNAME[new Date(2027, 0, d).getDay()]}요일`,
    on: (c.db.where || 'on') === 'on',
  }
}
/* 새 모임의 차례. 막 만든 클럽에서는 첫 모임이다 */
const nth9 = (c) => (c.time === 'first' ? '첫' : '아홉 번째')
/* 한 번에 한 모임만 열 수 있다. 여덟 번째를 마감하기 전에는 새 모임을 초안으로만 둔다 */
const busy8 = (c) => ['prep', 'day', 'after'].includes(c.time) && !c.db.closed && !c.db.hsGone
/* 모임 중 질문 진행: rk는 지금 질문의 차례, roundOver는 진행을 마쳤다는 표시 */
const roundOf = (c) => (c.time !== 'day' ? '' : c.db.roundOver ? 'over' : c.db.rk != null ? 'live' : '')
const RSVPL = [
  ['go', '참석'],
  ['maybe', '아직 몰라요'],
  ['no', '불참'],
]
const fresh = () => ({
  time: 'prep',
  me: 'doyun',
  rsvp: 'go',
  read: 62,
  q: 1,
  qi: 0,
  came: { seowoo: 1, doyun: 1, yujin: 1, haneul: 1 },
  layer: null,
  toast: '',
})
