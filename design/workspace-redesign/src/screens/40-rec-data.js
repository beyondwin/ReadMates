// 멤버 기록 화면이 함께 쓰는 자료. 사람도 말도 모두 지어낸 것이고, 밑줄도 책에서 옮긴 문장이 아니다.
const REC = {
  fish: {
    came: ['seowoo', 'doyun', 'yujin', 'haneul', 'yunseo'],
    doc: 1,
    read: 100,
    h: `이름을 내려놓으니<br>${u('물고기가 다시 보였어요.')}`,
    b: [
      '질문 여덟 개를 차례로 나눴어요. 지진이 나던 밤에 왜 물고기부터 챙겼는지에서 가장 오래 머물렀어요.',
      '안도윤 님이 이름표를 다시 다는 장면을 꺼내자, 이야기는 저마다 끝까지 지키고 싶은 것으로 번졌어요. 김하늘 님은 회사에서 붙은 별명 이야기를 했고, 최유진 님은 조던을 응원하던 마음을 언제 거두었는지 들려줬어요.',
      '물고기라는 말이 사라지면 뭐라고 부를지는 정하지 못했어요. 그 질문은 다음 모임에서 이어 가기로 했어요.',
    ],
    hl: [
      { p: 'yunseo', t: '이름을 모르면 더 오래 보게 돼요.', big: `이름을 모르면<br>${u('더 오래 보게')} 돼요.` },
      { p: 'doyun', t: '조던은 물고기가 아니라 질서를 지키고 싶었던 것 같아요.' },
      { p: 'yujin', t: '응원하던 마음을 거두는 것도 읽기의 일부였어요.' },
    ],
    q: [...Q, ...Q2],
    l: LINES,
    r: [
      {
        p: 'yujin',
        t: [
          '이 책은 물고기에서 시작해 한 사람이 무너진 뒤에 무엇을 붙잡는지로 끝나요. 저는 조던의 끈기를 부러워하며 읽다가, 그 끈기가 누구를 밀어냈는지 알고 난 뒤로 책장을 천천히 넘겼어요.',
          '응원하던 마음을 거두는 데도 용기가 필요하다는 걸 배웠어요. 다 읽고 나면 어항 앞에 오래 서 있게 될 거예요.',
        ],
      },
    ],
  },
  goethe: {
    came: ['seowoo', 'doyun', 'yujin', 'haneul', 'yunseo', 'suhyun'],
    doc: 1,
    read: 100,
    h: `누가 한 말인지보다<br>${u('왜 적어 두었는지가')}<br>남았어요.`,
    b: [
      '티백 꼬리표에 적힌 한 문장에서 시작했어요. 이수현 님은 누가 한 말인지 끝까지 찾아야 마음이 놓인다고 했고, 최유진 님은 못 찾은 채로 두어도 괜찮다고 했어요.',
      '빌려 온 말과 내 말의 차이를 이야기하다가, 저마다 휴대폰에 적어 둔 문장을 하나씩 꺼내 읽었어요. 여섯 문장 가운데 누가 한 말인지 아는 것은 둘뿐이었어요.',
      '송윤서 님은 가사를 잘못 알고 오래 부른 노래 이야기로 모두를 웃게 했어요.',
    ],
    hl: [
      { p: 'yujin', t: '빌려 온 말도 오래 쓰면 내 말이 돼요.', big: `빌려 온 말도<br>${u('오래 쓰면')} 내 말이 돼요.` },
      { p: 'suhyun', t: '출처를 찾다 보면 그 말을 좋아한 나를 찾게 돼요.' },
      { p: 'doyun', t: '적어 둔 문장을 다시 읽으니 그때의 제가 보였어요.' },
    ],
    q: [
      { p: 'suhyun', at: '18쪽', t: '누가 한 말인지 모르면 불편한가요?' },
      {
        p: 'doyun',
        at: '24쪽',
        t: '티백에 적힌 한 줄이 왜 이렇게 오래 남았을까요?',
        th: '저는 영수증 뒤에 적어 둔 문장이 하나 있어요.',
      },
      { p: 'seowoo', at: '31쪽', t: '누구 말인지 모른 채 좋아하게 된 문장이 있나요?' },
      { p: 'yujin', at: '57쪽', t: '내 말버릇 가운데 남에게서 온 것은 무엇인가요?' },
      { p: 'haneul', at: '92쪽', t: '우리 집에서만 통하는 말이 있나요?' },
      { p: 'yunseo', at: '140쪽', t: '가사를 잘못 알고 오래 부른 노래가 있나요?' },
      { p: 'doyun', at: '163쪽', t: '빌려 쓴 말로도 진심을 전할 수 있을까요?' },
      { p: 'suhyun', at: '205쪽', t: '끝내 찾지 못한 출처가 있나요?' },
    ],
    l: [
      { p: 'doyun', t: '내 말이라고 믿은 것들을 하나씩 다시 보게 됐어요.' },
      { p: 'yujin', t: '다 읽고 나니 따옴표가 다르게 보여요.' },
      { p: 'haneul', t: '차를 마실 때마다 꼬리표를 읽게 됐어요.' },
      { p: 'yunseo', t: '조용한데 자꾸 웃음이 나는 소설이었어요.' },
      { p: 'suhyun', t: '탐정 소설처럼 읽었어요.' },
      { p: 'seowoo', t: '한 문장을 따라 이렇게 멀리 갈 수 있네요.' },
    ],
    r: [
      {
        p: 'suhyun',
        t: [
          '출처를 찾는 이야기인 줄 알았는데, 다 읽고 나니 사람을 찾는 이야기였어요. 말은 여러 입을 거치며 조금씩 닳아요. 그래서 누구나 쥘 수 있게 되는 것 같아요.',
          '저는 이 책을 덮고 오래전에 받은 편지를 다시 꺼내 읽었어요.',
        ],
      },
    ],
  },
  charlie: {
    came: ['seowoo', 'doyun', 'yujin', 'haneul', 'suhyun'],
    doc: 1,
    read: 80,
    h: `모른다고 말하는<br>${u('연습을 해 보기로')} 했어요.`,
    b: [
      '거꾸로 생각하라는 말을 각자의 일에 대어 봤어요. 잘되는 방법보다 망치는 방법을 먼저 적으니 피할 일이 또렷해졌어요.',
      '김하늘 님은 아는 것의 테두리를 그려 두면 마음이 놓인다고 했고, 안도윤 님은 잘 아는 척한 날이 가장 피곤했다고 했어요. 다음 모임까지 한 번씩 “잘 모르겠어요”라고 말해 보기로 했어요.',
    ],
    hl: [
      {
        p: 'haneul',
        t: '아는 것의 테두리를 그려 두면 마음이 놓여요.',
        big: `아는 것의 ${u('테두리를')}<br>그려 두면 마음이 놓여요.`,
      },
      { p: 'doyun', t: '잘 아는 척한 날이 제일 피곤했어요.' },
    ],
    q: [
      { p: 'seowoo', at: '52쪽', t: '가장 최근에 모른다고 말한 건 언제예요?' },
      { p: 'doyun', at: '88쪽', t: '거꾸로 생각해서 풀린 일이 있나요?' },
      { p: 'yujin', at: '131쪽', t: '돈 이야기인데 왜 자꾸 습관 이야기로 읽힐까요?' },
      { p: 'haneul', at: '176쪽', t: '내가 잘 아는 것의 테두리는 어디까지예요?' },
      { p: 'doyun', at: '214쪽', t: '잘 아는 척하다 곤란했던 적이 있나요?' },
      { p: 'suhyun', at: '260쪽', t: '내 결정에 자꾸 끼어드는 버릇은 무엇인가요?' },
    ],
    l: [
      { p: 'doyun', t: '모른다고 말하는 연습부터 해 보려고요.' },
      { p: 'seowoo', t: '두꺼운데 옆에 앉아 듣는 기분이었어요.' },
      { p: 'yujin', t: '밑줄보다 메모를 더 많이 했어요.' },
      { p: 'haneul', t: '잔소리인데 자꾸 고개를 끄덕였어요.' },
      { p: 'suhyun', t: '같은 말을 여러 번 하는 데는 이유가 있었어요.' },
    ],
    r: [
      {
        p: 'doyun',
        t: [
          '이 책에서 오래 붙잡은 건 투자 이야기가 아니라 모르는 것을 모르는 대로 두는 태도였어요. 회의에서 아는 척 고개를 끄덕인 날이 떠올랐어요.',
          '그날 이후로 한 번씩 되묻고 있는데, 생각보다 아무도 놀라지 않더라고요.',
        ],
      },
    ],
  },
  zidae: {
    came: ['seowoo', 'doyun', 'yujin', 'haneul', 'yunseo', 'suhyun'],
    doc: 1,
    read: 100,
    h: `끝이 없다는 말이<br>${u('조금 덜 무서워졌어요.')}`,
    b: [
      '어디까지가 나인지를 두고 가장 오래 이야기했어요. 송윤서 님이 노래를 듣다 보면 자기가 잠깐 없어진다고 하자, 저마다 비슷한 순간을 하나씩 꺼냈어요.',
      '답은 찾지 못했지만 모르는 채로 같이 앉아 있는 시간이 좋았다는 말이 많았어요.',
    ],
    hl: [
      {
        p: 'yunseo',
        t: '노래를 듣다 보면 제가 잠깐 없어져요.',
        big: `노래를 듣다 보면<br>제가 ${u('잠깐 없어져요.')}`,
      },
      { p: 'seowoo', t: '모르는 채로 같이 앉아 있는 것도 공부네요.' },
    ],
    q: [
      { p: 'doyun', at: '45쪽', t: '끝이 없다는 말이 위로가 된 적이 있나요?' },
      { p: 'yujin', at: '78쪽', t: '어디까지가 나라고 말할 수 있을까요?' },
      { p: 'yunseo', at: '120쪽', t: '내가 잠깐 사라진 것 같은 순간이 있었나요?' },
      { p: 'haneul', at: '164쪽', t: '고양이는 자기가 고양이인 걸 알까요?' },
      { p: 'suhyun', at: '233쪽', t: '막힌 곳에서 책을 덮었나요, 그냥 넘겼나요?' },
      { p: 'seowoo', at: '301쪽', t: '이 책을 아이에게 한 문장으로 말한다면요?' },
    ],
    l: [
      { p: 'doyun', t: '밤하늘이 보고 싶어지는 책이었어요.' },
      { p: 'yunseo', t: '다 이해하지 못해도 괜찮았어요.' },
      { p: 'yujin', t: '차례만 세 번 읽었어요.' },
      { p: 'haneul', t: '우리 집 고양이가 부러워졌어요.' },
      { p: 'seowoo', t: '질문이 커질수록 마음은 가벼워졌어요.' },
      { p: 'suhyun', t: '지도 없이 걷는 기분이었어요.' },
    ],
    r: [],
  },
  inside: {
    came: ['seowoo', 'yujin', 'haneul', 'suhyun'],
    doc: 0,
    read: 40,
    h: `아무도 안 볼 때의 나를<br>${u('좋아하고 싶어졌어요.')}`,
    b: [
      '누가 보지 않아도 하게 되는 일을 하나씩 말해 봤어요. 김하늘 님은 고양이 물그릇을 하루에 세 번 간다고 했어요.',
      '칭찬받고 싶은 마음과 부끄럽지 않고 싶은 마음이 어떻게 다른지에서 이야기가 길어졌어요.',
    ],
    hl: [
      {
        p: 'yujin',
        t: '칭찬보다 부끄럽지 않은 하루가 오래가요.',
        big: `칭찬보다 ${u('부끄럽지 않은')}<br>하루가 오래가요.`,
      },
      { p: 'haneul', t: '아무도 안 볼 때의 제가 조금 더 좋아졌으면 해요.' },
    ],
    q: [
      { p: 'seowoo', at: '22쪽', t: '누가 보지 않아도 꼭 하는 일이 있나요?' },
      { p: 'yujin', at: '67쪽', t: '칭찬받고 싶은 마음은 나쁜 걸까요?' },
      { p: 'haneul', at: '103쪽', t: '나를 지켜보는 또 다른 나는 어떤 목소리예요?' },
      { p: 'suhyun', at: '150쪽', t: '사랑받는 사람과 사랑받을 만한 사람은 어떻게 다를까요?' },
    ],
    l: [
      { p: 'seowoo', t: '하루를 마칠 때 떠올릴 문장이 생겼어요.' },
      { p: 'yujin', t: '오래된 책을 지금 말로 들었어요.' },
      { p: 'haneul', t: '물그릇을 갈면서 자꾸 생각나요.' },
      { p: 'suhyun', t: '나에게 던지는 질문이 많은 책이었어요.' },
    ],
    r: [],
  },
  winter: {
    came: ['seowoo', 'doyun', 'yujin', 'haneul', 'suhyun'],
    doc: 0,
    read: 100,
    h: `도와 달라는 말은<br>${u('왜 이렇게 늦게')} 나올까요.`,
    b: [
      '돕는 일과 기대는 일 가운데 어느 쪽이 더 어려운지 이야기했어요. 대부분 기대는 쪽이 어렵다고 했어요.',
      '안도윤 님은 옆집 사람의 이름을 모른다는 걸 이 책을 읽고 알았다고 했고, 이수현 님은 먼저 물어봐 주는 이웃이 되고 싶다고 했어요.',
    ],
    hl: [
      {
        p: 'suhyun',
        t: '먼저 물어봐 주는 사람이 되고 싶어요.',
        big: `${u('먼저 물어봐 주는')}<br>사람이 되고 싶어요.`,
      },
      { p: 'doyun', t: '옆집 사람의 이름을 모른다는 걸 이 책을 읽고 알았어요.' },
    ],
    q: [
      { p: 'seowoo', at: '40쪽', t: '기대는 일과 돕는 일 가운데 무엇이 더 어려워요?' },
      { p: 'doyun', at: '97쪽', t: '옆집에 사는 사람의 이름을 아시나요?' },
      { p: 'yujin', at: '155쪽', t: '옳지 않은데 이해되는 선택이 있었나요?' },
      { p: 'haneul', at: '188쪽', t: '나를 버티게 한 한 끼가 있나요?' },
      { p: 'suhyun', at: '210쪽', t: '누가 나에게 먼저 물어봐 준 적이 있나요?' },
      { p: 'doyun', at: '240쪽', t: '착한 일과 옳은 일이 다르면 어떻게 하나요?' },
    ],
    l: [
      { p: 'doyun', t: '옆집 문을 한 번 더 보게 됐어요.' },
      { p: 'seowoo', t: '추운데 이상하게 따뜻했어요.' },
      { p: 'yujin', t: '선뜻 판단할 수 없어서 좋았어요.' },
      { p: 'haneul', t: '밥을 같이 먹는 장면마다 멈췄어요.' },
      { p: 'suhyun', t: '밤늦게까지 덮지 못했어요.' },
    ],
    r: [
      {
        p: 'doyun',
        t: [
          '겨울을 지나온 방식은 대단한 결심이 아니라 누군가의 문을 한 번 두드리는 일이었어요. 읽는 동안 몇 번이나 전화기를 들었다 놓았어요.',
          '다 읽은 날에는 오래 연락하지 못한 사람에게 먼저 안부를 물었어요.',
        ],
      },
    ],
  },
  good: {
    came: ['seowoo', 'doyun', 'yujin', 'suhyun'],
    gone: 1,
    doc: 0,
    read: 100,
    h: `좋은 마음에도<br>${u('계산이 필요할까요.')}`,
    b: [
      '기부할 곳을 고를 때 무엇을 보는지 이야기했어요. 마음이 가는 곳과 도움이 큰 곳이 다를 때 어디를 고를지 의견이 갈렸어요.',
      '안도윤 님은 작은 도움도 어디에 닿았는지 알면 오래 이어 갈 수 있다고 했어요.',
    ],
    hl: [
      {
        p: 'doyun',
        t: '어디에 닿았는지 알면 오래 할 수 있어요.',
        big: `${u('어디에 닿았는지')}<br>알면 오래 할 수 있어요.`,
      },
      { p: 'suhyun', t: '도왔다는 기분과 도움이 된 일은 달랐어요.' },
    ],
    q: [
      { p: 'doyun', at: '36쪽', t: '좋은 마음만으로 모자랐던 적이 있나요?' },
      { p: 'yujin', at: '72쪽', t: '한 사람과 백 사람 가운데 누구를 먼저 도울까요?' },
      { p: 'suhyun', at: '118쪽', t: '내 도움이 어디에 닿았는지 확인해 본 적 있나요?' },
      { p: 'seowoo', at: '150쪽', t: '돈 말고 내가 잘 나눌 수 있는 것은 무엇인가요?' },
      { p: 'doyun', at: '201쪽', t: '좋은 물건을 골라 사면 정말 도움이 될까요?' },
    ],
    l: [
      { p: 'doyun', t: '착한 일에도 연습이 필요하네요.' },
      { p: 'seowoo', t: '마음이 급할 때 다시 펼칠 책이에요.' },
      { p: 'yujin', t: '숫자로 읽었는데 사람이 남았어요.' },
      { p: 'suhyun', t: '결론보다 따져 보는 순서가 좋았어요.' },
    ],
    r: [],
  },
  fact: {
    came: ['seowoo', 'doyun', 'yujin'],
    gone: 2,
    doc: 0,
    read: 100,
    h: `틀린 문제를 세어 보니<br>${u('마음이 놓였어요.')}`,
    b: [
      '책 앞에 실린 문제를 함께 풀었어요. 가장 많이 맞힌 사람도 절반을 넘지 못해서 다 같이 웃었어요.',
      '세상이 나빠지기만 한다고 믿게 된 까닭을 하나씩 찾아봤어요. 처음 만난 날이라 서로의 하루도 조금씩 알게 됐어요.',
    ],
    hl: [
      {
        p: 'yujin',
        t: '모르는 게 아니라 잘못 알고 있던 거였어요.',
        big: `모르는 게 아니라<br>${u('잘못 알고 있던')} 거였어요.`,
      },
      { p: 'seowoo', t: '첫날인데 벌써 다음 책 이야기를 하고 있네요.' },
    ],
    q: [
      { p: 'doyun', at: '19쪽', t: '내가 가장 크게 틀린 문제는 무엇이었나요?' },
      { p: 'seowoo', at: '48쪽', t: '세상이 나아지고 있다고 느낀 날이 있나요?' },
      { p: 'yujin', at: '110쪽', t: '무서운 소식일수록 왜 더 잘 믿길까요?' },
      { p: 'doyun', at: '186쪽', t: '숫자를 보고 마음이 바뀐 적이 있나요?' },
    ],
    l: [
      { p: 'doyun', t: '숫자를 읽고 조금 느긋해졌어요.' },
      { p: 'seowoo', t: '첫 책으로 고르길 잘했어요.' },
      { p: 'yujin', t: '기사 제목을 천천히 읽게 됐어요.' },
    ],
    r: [],
  },
}
/* 내 밑줄: 안도윤만 보는 문장 */
const RECLINES = [
  ['fish', 72, '한 가지 이름으로 다 설명되지 않는 세계가 있다.'],
  ['fish', 118, '질서는 우리가 붙인 말이었다.'],
  ['goethe', 24, '작은 꼬리표 하나가 저녁 식탁을 조용하게 만들었다.'],
  ['goethe', 88, '아는 말과 아는 척하는 말은 맛이 달랐다.'],
  ['goethe', 163, '빌려 온 말에도 돌려줄 사람이 있다.'],
  ['charlie', 90, '모르는 것을 모르는 자리에 두는 일부터 시작한다.'],
  ['charlie', 214, '틀리지 않으려 애쓰기보다 틀린 것을 빨리 알아차린다.'],
  ['zidae', 46, '끝을 그리려 할수록 바깥이 넓어졌다.'],
  ['winter', 98, '문을 두드리는 소리가 그날은 반가웠다.'],
  ['winter', 201, '국을 데우는 동안 아무도 말을 하지 않았다.'],
  ['good', 37, '돕는 일에도 순서가 있다.'],
  ['fact', 20, '모른다는 것을 아는 데서 숫자가 시작된다.'],
]

/* 말과 날짜 */
const recNum = (n) =>
  [
    '',
    '한',
    '두',
    '세',
    '네',
    '다섯',
    '여섯',
    '일곱',
    '여덟',
    '아홉',
    '열',
    '열한',
    '열두',
    '열세',
    '열네',
    '열다섯',
    '열여섯',
    '열일곱',
    '열여덟',
    '열아홉',
    '스무',
    '스물한',
    '스물두',
    '스물세',
    '스물네',
    '스물다섯',
  ][n] || n
const recOrd = (b) => `${BOOK[b].n === 1 ? '첫' : recNum(BOOK[b].n)} 번째`
const recYear = (b) => BOOK[b].y || 2026
const recDay = (b, y) => `${y ? recYear(b) + '년 ' : ''}${BOOK[b].d.replace(/ \((.)\)/, ' $1요일')}`
const recPlain = (s) => s.replace(/<br>/g, ' ').replace(/<[^>]+>/g, '')
/* 받침에 맞는 조사 */
const recJosa = (w, a, b) => {
  const k = w.charCodeAt(w.length - 1) - 0xac00
  return w + (k >= 0 && k % 28 ? a : b)
}

/* 지금 볼 수 있는 회차: 마감하면 책장에 꽂히고, 기록이 정리되면 요약과 피드백이 붙는다 */
const recBooks = (c) =>
  c.time === 'first'
    ? []
    : [
        ...(c.time === 'record' || c.time === 'done' ? ['fish'] : []),
        'goethe',
        'charlie',
        'zidae',
        'inside',
        'winter',
        'good',
        'fact',
      ]
const recRaw = (c, b) => b === 'fish' && c.time === 'record'
const recDoc = (c, b) => !!REC[b].doc && !recRaw(c, b)
const recViewer = meVis
/* 지난 모임에 온 적이 없는 사람: 남의 글로 읽는다 */
const recSee = (c) => c.db.me !== 'doyun'
const recCame = (b) => REC[b].came.includes('doyun')
const recMineBooks = (c) => (recSee(c) ? [] : recBooks(c).filter(recCame))
/* 호스트가 고쳐 반영한 요약과 하이라이트, 이번 모임 화면에서 쓴 한줄평과 서평, 밑줄이 여기에도 그대로 보인다 */
const recHost = (c, b) =>
  b === 'fish' && !recRaw(c, b) && !c.db.rdirty && c.db.rec?.sum && c.db.rec.hi?.some((x) => x.t.trim())
    ? c.db.rec
    : null
const recSum = (c, b) => {
  const r = recHost(c, b)
  return r ? esc(r.sum).split(/\n+/).filter(Boolean) : REC[b].b
}
const recHl = (c, b) => {
  const r = recHost(c, b)
  return r
    ? r.hi
        .filter((x) => x.t.trim())
        .map((x) => ({ p: x.p, t: esc(x.t), big: REC.fish.hl.find((y) => y.t === x.t)?.big }))
    : REC[b].hl
}
const recNew = (c, b, k) => (b === 'fish' ? c.db[k === 'line' ? 'line' : 'review'] : c.db.recNew?.[`${k}:${b}`])
const recPut = (c, b, k, t) => {
  if (b === 'fish') c.db[k === 'line' ? 'line' : 'review'] = t
  else c.db.recNew = { ...c.db.recNew, [`${k}:${b}`]: t }
}
const recWith = (c, l, n, one) =>
  n == null ? l : [...(n ? [{ p: c.db.me, t: one(esc(n)) }] : []), ...l.filter((x) => x.p !== c.db.me)]
const recAllQ = (c, b) => (b === 'fish' ? mtQs(c).map((q) => (q.p === c.db.me ? { ...q, t: esc(q.t) } : q)) : REC[b].q)
const recQs = (c, b) =>
  b === 'fish' ? mtMine(c).map((q) => ({ ...q, t: esc(q.t) })) : REC[b].q.filter((q) => q.p === c.db.me)
const recLs = (c, b) => {
  const by = (b === 'fish' && c.db.rec?.lines) || {},
    l = REC[b].l.map((x) => (by[x.p] ? { ...x, t: esc(by[x.p]) } : x))
  return recWith(
    c,
    [
      ...l,
      ...Object.keys(by)
        .filter((p) => by[p] && !l.some((x) => x.p === p))
        .map((p) => ({ p, t: esc(by[p]) })),
    ],
    recNew(c, b, 'line'),
    (t) => t,
  )
}
const recRs = (c, b) => recWith(c, REC[b].r, recNew(c, b, 'rev'), (t) => t.split(/\n+/))
const recLine = (c, b) => recLs(c, b).find((l) => l.p === c.db.me)
const recRev = (c, b) => recRs(c, b).find((l) => l.p === c.db.me)
/* 내 밑줄: 처음 있던 것(번호)과 창에서 새로 남긴 것(n번호) */
const recPass = (c) => {
  const d =
    c.db.recPass ||
    (c.db.recPass = (recSee(c) ? [] : RECLINES).map((l, k) => ({ id: String(k), b: l[0], pg: l[1], t: l[2] })))
  return [...(c.db.pass || []).map((x, k) => ({ id: `n${k}`, b: 'fish', pg: parseInt(x.at) || 0, t: x.t })), ...d]
}
const recPassSet = (c, id, x) => {
  const n = id[0] === 'n',
    l = n ? c.db.pass : c.db.recPass,
    k = n ? +id.slice(1) : l.findIndex((z) => z.id === id),
    y = x && (n ? { at: x.pg + '쪽', t: x.t } : { ...l[k], ...x })
  const m = x ? l.map((z, j) => (j === k ? y : z)) : l.filter((_, j) => j !== k)
  c.db[n ? 'pass' : 'recPass'] = m
}

/* 어느 책을 보고 있나: 책을 짚어 들어왔거나 기록 화면끼리 오갈 때만 이어지고, 다른 데서 들어오면 가장 최근 책이다 */
const RECIDS = [
  'm-shelf',
  'm-archive',
  'm-session',
  'm-notes',
  'm-feedback',
  'm-writings',
  'm-lines',
  'm-year',
  'm-change',
  'm-me',
  'm-inbox',
]
const recPrev = (c) => c.A.was.at(-1)
const recSess = (c, ok) => {
  const list = recBooks(c),
    p = recPrev(c),
    s = c.db.sess
  return s && list.includes(s) && (!p || p === c.db.sessFrom || RECIDS.includes(p)) && (!ok || ok(s))
    ? s
    : list.find((b) => !ok || ok(b))
}
const RECFROM = {
  'm-shelf': '모임 기록',
  'm-archive': '찾기',
  'm-session': '지난 모임',
  'm-notes': '노트',
  'm-feedback': '피드백',
  'm-writings': '내가 쓴 글',
  'm-lines': '내 밑줄',
  'm-year': '올해 결산',
  'm-change': '대화의 변화',
  'm-me': '내 공간',
  'm-home': '홈',
  'm-now': '이번 모임',
  'm-inbox': '받은 알림',
  'm-account': '계정 설정',
}
const recBack = (c, def, not = []) => {
  const p = recPrev(c),
    id = p && RECFROM[p] && !not.includes(p) && p !== c.id ? p : def
  return back(RECFROM[id], id)
}
const recTo = (id) => (c, v) => {
  c.db.sess = v
  c.db.sessFrom = c.id
  c.go(id)
}
/* 내 질문에서 들어오면 그 질문으로 바로 간다. 같은 질문이 없으면 다른 질문을 짚지 않는다 */
Object.assign(ACTS, {
  recOpen: (c, v) => {
    c.db.qHit = ''
    recTo('m-session')(c, v)
  },
  recQOpen: (c, v) => {
    const [b, at] = v.split(':')
    c.db.qHit = at
    recTo('m-session')(c, b)
    c.A.el.querySelector('.mrs-hit')?.scrollIntoView({ block: 'center' })
  },
  recNote: (c, v) => {
    c.db.big = 0
    c.db.noteTab = 'all'
    recTo('m-notes')(c, v)
  },
  recFb: (c, v) => {
    c.db.fbWho = ''
    c.db.fe = 'a'
    recTo('m-feedback')(c, v)
  },
  recLinesOf: recTo('m-lines'),
})

/* 먹선 위에 앉은 사람들. 이름은 선 아래에 둔다 */
const recSit = (ps, o = {}) =>
  `<div class="mrc-sit ${o.cls || ''}" style="--n:${ps.length + (o.gone || 0)}">${ps.map((p) => face(p, { f: o.f || 112, mf: o.mf || 50, label: p === 'doyun' && o.me ? `${P[p].name}<small class="me-tag">나</small>` : '' })).join('')}${
    o.gone
      ? Array(o.gone)
          .fill(
            `<span class="face mrc-gone" style="--df:${o.f || 112}px;--mf:${o.mf || 50}px"><span class="pic"></span><span>떠난 멤버</span></span>`,
          )
          .join('')
      : ''
  }</div>`
/* 쪽지: 내가 쓴 것에는 ‘나’를 붙인다. 둘러보기 멤버(v)가 볼 때는 붙이지 않는다 */
const recMe = (p, v) => (p === 'doyun' && !v ? '<small class="me-tag">나</small>' : '')
const recSlip = (q, o = {}) =>
  `<div class="slip ${o.cls || ''}">${av(q.p, o.f)}<p class="who">${P[q.p].name}${recMe(q.p, o.v)}${q.at || o.at ? ` <span>${q.at || o.at}</span>` : ''}</p><p class="say">${o.hit ? o.hit(q.t) : q.t}</p>${q.th ? `<p class="body mrc-th">${o.hit ? o.hit(q.th) : q.th}</p>` : ''}${o.acts ? `<div class="acts btns">${f1(o.acts)}</div>` : ''}</div>`
/* 볼 것이 없거나 열 수 없을 때: 큰 문장 하나, 까닭 하나, 할 일 하나 */
/* 읽은 만큼: 이번 책은 이번 모임 화면의 책갈피를 따른다 */
const recRead = (c, b) => (b === 'fish' ? c.db.read : REC[b].read)
/* 내 글을 한 줄로: 어떤 책에 무엇을 썼는지 */
const recAll = (c) =>
  [...(c.time === 'prep' && mtMine(c).length ? ['fish'] : []), ...recMineBooks(c)].map((b) => ({
    b,
    q: recQs(c, b),
    l: recLine(c, b),
    r: recRev(c, b),
  }))
const recCount = (c) => {
  const a = recAll(c),
    n = (f) => a.reduce((s, x) => s + f(x), 0),
    q = n((x) => x.q.length),
    l = n((x) => +!!x.l),
    r = n((x) => +!!x.r)
  return { q, l, r, all: q + l + r, books: a.length }
}
/* 한 해: 모임 날짜로 나누고, 끝까지 읽은 책만 완독으로 센다 */
const recYearOf = (c, y) => {
  const bs = recMineBooks(c).filter((b) => recYear(b) === y)
  return {
    bs,
    all: bs.filter((b) => recRead(c, b) === 100),
    q: bs.reduce((s, b) => s + recQs(c, b).length, 0),
    l: recPass(c).filter((x) => bs.includes(x.b)),
  }
}
/* 줄 친 종이 위의 문장: 밑줄은 손으로 그은 듯한 먹선 */
const recUnderline = (t, red) => `<span class="mrc-line${red ? ' red' : ''}">${t}</span>`
