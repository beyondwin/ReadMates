// 사람·소통 화면(20–29)이 함께 쓰는 사람과 사실. 모두 가상이다.
Object.assign(P, {
  peBom: { name: '한봄', art: 'r9', mail: 'spring@example.com' },
  peJian: { name: '윤지안', art: 'r3', since: '2026.01', mail: 'member6@example.com', rest: 1 },
  peHarin: { name: '문하린', art: 'r5', since: '2025.11', mail: 'member7@example.com', left: 1 },
  peDoha: { name: '서도하', art: 'r8', since: '2025.11', mail: 'member8@example.com', left: 1 },
  peRaon: { name: '정라온', art: 'r11', since: '2026.03', mail: 'member9@example.com' },
  peSol: { name: '강해솔', art: 'r4', since: '2026.03', mail: 'member10@example.com' },
  peNarae: { name: '임나래', art: 'r7', since: '2026.04', mail: 'member11@example.com' },
  peRoa: { name: '백로아', art: 'r12', since: '2026.04', mail: 'member12@example.com' },
  peDaon: { name: '하다온', art: 'r6', since: '2026.05', mail: 'member13@example.com' },
})
const PE_BOOKS = ['fact', 'good', 'winter', 'inside', 'zidae', 'charlie', 'goethe']
/* 누가 몇 번째 모임에 왔나. 회차 장부의 참석 인원과 맞는다 */
const PE_CAME = {
  seowoo: [1, 2, 3, 4, 5, 6, 7],
  doyun: [1, 2, 3, 4, 5, 6, 7],
  yujin: [1, 2, 3, 4, 5, 6, 7],
  suhyun: [2, 3, 5, 7],
  haneul: [5, 6, 7],
  yunseo: [5, 6, 7],
  peJian: [3, 4],
  peHarin: [1, 2],
  peDoha: [1],
  peBom: [],
}
const PE_FROM = { suhyun: 2, haneul: 4, yunseo: 5, peJian: 3 }
const PE_N = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두']
const peSince = (p) => {
  const [y, m] = P[p].since.split('.')
  return `${y}년 ${+m}월부터`
}
const peNames = (ps, tail = ' 님') => ps.map((p) => P[p].name).join(', ') + tail
/* 호스트 화면에서 지금 함께 읽는 사람 */
const peCrew = (c) =>
  c.time === 'first'
    ? ['seowoo']
    : [
        ...CAST,
        ...(c.db.joined ? ['peBom'] : []),
        ...(c.db.peBack ? ['peJian'] : []),
        ...(c.db.peMany ? ['peRaon', 'peSol', 'peNarae', 'peRoa', 'peDaon'] : []),
      ].filter((p) => p !== c.db.peGone && p !== c.db.peRest)
