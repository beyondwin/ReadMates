const $ = (s) => document.querySelector(s),
  main = $('main'),
  dialog = $('dialog')
const people = ['유리', '우재', '단비', '정원', '은솔', '하루']
const prompts = [
  ['지진이 나던 밤,', '왜 물고기부터 챙겼을까요?'],
  ['이름표를 다시 달 때,', '조던은 뭘 지키고 싶었을까요?'],
  ['언제부터 조던을', '응원하기가 불편해졌나요?'],
  ['내가 붙여 준 이름 때문에', '누군가를 오해한 적 있나요?'],
  ['물고기라는 말이 사라지면', '뭐라고 부르고 싶어요?'],
  ['친구에게 이 책을 건넬 때', '어디까지 말해 줄 건가요?'],
]
const pages = [64, 72, 186, 208, 262, 287]
const historyBooks = books.slice(1, -1)
const meeting = {
  cadence: '온라인 · 격주 수요일',
  time: '20:00–22:00',
  date: '12월 16일 (수)',
  deadline: '12월 15일 (화) 밤 10시',
  next: '2026-12-30',
}
const notes = [
  '',
  '영혜의 목소리를 직접 들은 건 언제였을까.',
  '편한 길을 두고 집까지 걸어 본 날을 이야기했다.',
  '엄마와 이모 중 누구의 삶이 더 부러웠는지, 끝내 답이 갈렸다.',
  '우리에게 돈이 충분하다는 건 어떤 하루일까.',
  '같은 강 앞에 앉았는데 서로 다른 소리를 들었다.',
  '문장 아래에서 괴테의 이름을 지워 보았다.',
]
const memories = [
  '',
  '세 장의 화자를 차례로 적고, 영혜가 직접 한 말을 따로 표시했다. 처음엔 가족들이 왜 그렇게 행동했는지 이야기하다가, 어느 순간부터 왜 우리는 영혜보다 가족을 더 잘 안다고 느끼는지 묻게 됐다.',
  '한 정거장 먼저 내려 걸었다는 이야기에 누군가 물었다. 비 오는 날에도 그렇게 할 거냐고. 불편을 선택할 수 있는 날과 그럴 여유가 없는 날을 나눠 보기로 했다.',
  '세 사람은 엄마처럼 늘 북적이는 집을 상상했고, 두 사람은 이모처럼 아무도 깨우지 않는 아침을 골랐다. 잠깐 조용해졌다가 누가 물었다. “우리 집이 어땠는지 얘기하고 있는 거죠?”',
  '한 사람은 아침에 알람을 끄고 다시 잘 수 있으면 좋겠다고 했다. 또 한 사람은 가족에게 급한 일이 있을 때 기차표부터 끊을 수 있는 여유를 떠올렸다.',
  '한 사람은 강을 스승으로, 다른 사람은 싯다르타가 자기 목소리를 들을 수 있는 장소로 읽었다. 마지막 장을 다시 펴고 두 해석이 만나는 문장을 골랐다.',
  '출처를 모르는 문장이라도 적어 둘 것인지 물었다. 다들 휴대폰 메모장을 펼쳤다. 문장은 그대로인데 누가 썼는지, 어디서 읽었는지 기억나지 않는 글이 꽤 많았다.',
]
const dates = [meeting.date, '10월 29일', '9월 23일', '8월 19일', '7월 22일', '6월 17일', '5월 14일']
const oldQuestions = [
  '',
  '영혜가 직접 이야기했다면 첫 장은 어떻게 시작했을까요?',
  '수고를 덜고 나서 오히려 아쉬웠던 일은요?',
  '안진진이 이모의 삶을 골랐다고 생각하세요?',
  '돈을 더 벌지 않아도 된다면 아침에 뭘 하고 싶어요?',
  '싯다르타가 강 앞에서야 들을 수 있었던 건 뭘까요?',
  '괴테가 한 말이 아니라면 덜 좋은 문장이 되나요?',
]
const oldLines = [
  '',
  '영혜를 설명하는 말들 사이에서 영혜를 찾았다.',
  '저녁 산책을 다시 시작했다.',
  '엄마가 웃을 때마다 이모의 침묵이 들렸다.',
  '내 시간을 돌려받을 수 있는 만큼이면 좋겠다.',
  '돌아온 곳에서야 처음 들리는 소리가 있다.',
  '좋아하는 문장을 쓴 사람의 이름 없이 읽어 보았다.',
]
const pagesByGroup = {
  '내 클럽': {
    switcher: '클럽 선택',
    night: '밤의 문장 · 멤버',
    waiting: '가입 승인 대기',
    suspended: '활동 정지',
    unjoined: '소속 클럽 없음',
  },
  멤버: {
    home: '모임 질문',
    betweenMeetings: '다음 모임을 기다릴 때',
    current: '이번 모임',
    board: '질문 모아보기',
    write: '질문 쓰기',
    lines: '모두의 한줄평',
    passages: '내 밑줄',
    report: '이번 모임 피드백',
    reviews: '서평',
    archive: '모임 기록',
    detail: '기록 읽기',
    feedback: 'AI 피드백',
    follow: '나의 피드백',
    list: '기록 목록',
    feedbackList: '모임 피드백',
    myQuestions: '내 질문',
    myReviews: '내 서평',
    notes: '클럽 노트',
    me: '내 공간',
    mine: '내 기록',
    inbox: '알림',
    alerts: '알림 설정',
    settings: '계정 설정',
    year: '올해의 독서',
    growth: '대화의 변화',
    poll: '다음 책 투표',
    portrait: '내 초상',
    print: '피드백 인쇄',
  },
  '공개 · 초대': {
    public: '공개 메인',
    wave: '읽는사이 소개',
    forest: '숲의 책장 소개',
    records: '공개 기록',
    living: '기록 서가 미리보기',
    record: '공개 글',
    invite: '초대장',
    login: '로그인',
    pending: '승인 대기',
    guest: '게스트 열람',
    guestCurrent: '게스트 이번 모임',
    guestRecord: '게스트 모임 기록',
    guestSpace: '로그인 전 내 공간',
    guestFeedback: '피드백 열람 안내',
    viewer: '둘러보기 멤버',
    recovery: '계정 복구',
    authError: '로그인 오류',
    dispatch: '공개 원고',
    invalid: '만료된 초대',
  },
  호스트: {
    host: '모임 운영',
    create: '새 모임',
    publish: '공개 원고 검토',
    round: '모임 진행',
    sessions: '회차',
    edit: '모임 편집',
    members: '멤버',
    invitations: '초대',
    send: '공지',
    closing: '마감 검토',
    document: '피드백 문서',
  },
  '플랫폼 관리': {
    admin: '오늘의 운영',
    clubs: '클럽 목록',
    club: '클럽 상세',
    health: '서비스 상태',
    support: '지원 권한',
    analytics: '이용 분석',
    deliveries: '알림 발송',
    jobs: 'AI 작업',
    audit: '감사 기록',
  },
  '질문과 상태': {
    empty: '첫 질문 전',
    many: '일곱 명 · 긴 질문',
    loading: '불러오는 중',
    offline: '연결 오류',
    forbidden: '권한 제한',
    timeout: '저장 실패',
    missing: '없는 화면',
  },
  디자인: { guide: '브랜드와 컴포넌트', index: '시안 목차' },
  '리뉴얼 문서': Object.fromEntries(Object.entries(manual).map(([k, doc]) => [k, doc.title])),
}
const titles = Object.assign({}, ...Object.values(pagesByGroup))
const memberNav = { home: '홈', current: '이번 모임', notes: '노트', archive: '모임 기록', me: '내 공간' }
const init = () => ({
  reflection: '',
  vote: -1,
  candidates: ['목소리를 드릴게요', '아주 희미한 빛으로도', '여행의 이유'],
  face: 14,
  next: null,
  publication: null,
  mine: [],
  rsvp: '',
  progress: 62,
  line: '',
  carried: false,
  passages: [],
  report: '',
  preview: '',
  book: 1,
  questionDraft: null,
  rounds: new Map(),
  review: '',
  unread: true,
  alerts: [true, true, false, true],
  name: '모래',
  place: '온라인',
  room: true,
  active: true,
  accepted: false,
  sent: false,
  closed: false,
})
const sample = init()
const makeNight = () => ({ ...init(), place: '서교동 작은책방', progress: 25, unread: false })
const evening = makeNight()
let night = false
const clubName = () => (night ? '밤의 문장' : '읽는사이')
const bookNow = () => (night ? books.at(-1) : books[0])
const nightPrompts = [
  ['펄롱이 돌아오는 길에,', '제일 먼저 떠올린 건 뭘까요?'],
  ['외면하고 지나친 일도', '선택이라고 할 수 있을까요?'],
  ['작은 친절 하나가', '누구의 겨울을 바꿀까요?'],
  ['내가 그 집 딸이라면', '아버지에게 뭐라고 할까요?'],
  ['펄롱은 언제부터', '다른 길로 가고 있었을까요?'],
  ['끝내 쓰이지 않은 뒷이야기,', '어떤 장면을 넣고 싶나요?'],
]
const nowPeople = () => (night ? ['서리', '봄', '다래', '준', '자두', '들'] : people)
let state = sample
let page,
  number,
  speaker = 2,
  slot = 2,
  scenario = 'home',
  draft = '',
  editIndex = -1,
  savedReturn = 'home',
  failed = false
const name = (i) => (i === 6 ? state.name : nowPeople()[i])
function questions() {
  const qs =
    scenario === 'empty'
      ? []
      : (night ? nightPrompts : prompts).map(([a, b], i) => ({
          i,
          parts: [a, b],
          page: night ? [74, 38, 54, 92, 103, 112][i] : pages[i],
          text: a + ' ' + b,
        }))
  return qs.concat(state.mine.map((q, j) => ({ ...q, i: 6, j })))
}
function scenarioFor(key) {
  if (key === 'many' || key === 'empty') {
    state = init()
    scenario = key
    speaker = 6
    slot = 0
    if (key === 'many') slot = 6
    if (key === 'many')
      state.mine = [
        {
          text: '조던이 잃어버린 물고기들의 이름을 되찾아 주는 장면과 그가 사람에게 등급을 매긴 장면을 다시 읽었어요. 우리가 무언가를 분류할 때 잊지 말아야 할 게 있다면 뭘까요?',
          page: 204,
        },
        { text: '이 책에 다른 제목을 붙인다면요?' },
      ]
  } else if (key === 'home' && scenario !== 'home') {
    state = sample
    scenario = 'home'
    speaker = 2
    slot = 2
  }
}
