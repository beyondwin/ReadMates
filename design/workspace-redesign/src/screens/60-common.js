// 어느 화면에서나 생기는 일: 기다림, 실패, 권한, 다시 로그인. 한 문장으로 상황을 말하고 할 일 하나를 둔다.
const wtPage = (art, say, lead, acts) =>
  `<div class="in"><section class="wt"><div>${state(say)}<p class="lead">${lead}</p><div class="btns">${f1(acts)}</div></div><img src="${ART[art]}" alt=""></section></div>`
const WT = {
  load: () =>
    `<div class="in home wt-load" aria-busy="true"><section class="ask"><h1 class="sr">모임을 불러오는 중</h1><div class="say-row"><span></span><div class="wt-lines"><i style="--w:46%"></i><i style="--w:78%"></i></div><span></span></div><p class="by" role="status">모임을 불러오고 있어요</p></section><div class="bench">${CAST.map(() => '<span class="face wt-seat"><span class="pic"></span><span></span></span>').join('')}</div><section class="band">${'<div class="hb"><i style="--w:62%"></i><i style="--w:44%"></i></div>'.repeat(3)}</section></div>`,
  err: () =>
    wtPage(
      'loupe',
      `이번 모임을<br>${u('불러오지 못했어요.')}`,
      '연결을 확인하고 다시 눌러 주세요. 적어 둔 글은 그대로 있어요.',
      [btn('다시 불러오기', { kind: 'red', act: 'wt', v: 'load' }), link('내 클럽으로', { go: 'm-clubs' })],
    ),
  part: () =>
    `<div class="in">${state(`${u('이수현 님')}의 답만<br>남았어요.`)}${sec(
      '누가 오나요',
      people(
        [
          ['온대요', ['seowoo', 'doyun', 'yujin', 'haneul']],
          ['고민 중', ['yunseo']],
          ['답이 없어요', ['suhyun'], 1],
        ],
        92,
      ),
    )}${sec('들어온 질문', alertLine('질문을 불러오지 못했어요.', '나머지는 그대로 볼 수 있어요.', btn('다시 불러오기', { sm: 1, act: 'wt', v: 'partok' })))}</div>`,
  partok: () =>
    `<div class="in">${state(`${u('이수현 님')}의 답만<br>남았어요.`)}${sec(
      '누가 오나요',
      people(
        [
          ['온대요', ['seowoo', 'doyun', 'yujin', 'haneul']],
          ['고민 중', ['yunseo']],
          ['답이 없어요', ['suhyun'], 1],
        ],
        92,
      ),
    )}${sec(
      '들어온 질문',
      Q.slice(0, 3).map((q) => slip(q)),
      { cls: 'rows-in' },
    )}</div>`,
  login: () =>
    `<div class="in">${alertLine('로그인이 풀렸어요.', '적던 글은 이 화면에 그대로 있어요. 다시 로그인하면 이어서 저장돼요.', btn('다시 로그인', { sm: 1, kind: 'red', act: 'wt', v: 'back' }))}<section class="wt-write"><h1 class="t1">두 번째 질문</h1><p class="lined" tabindex="0">이름을 잃은 물고기는<br>자유로워졌을까요?</p><div class="btns">${link('글 복사하기', { next: false, act: 'toast', v: '글을 복사했어요' })}</div></section></div>`,
  back: (c) =>
    `<div class="in wt-back" role="status"><img src="${ART.crowpen}" alt=""><h1 class="t1">${P[c.db.me].name} 님이 맞는지<br>확인하고 있어요.</h1><p class="body">다른 사람이 볼 수 없게 잠깐 가려 두었어요.</p></div>`,
  backbad: () =>
    `<div class="in wt-back"><img src="${ART.loupe}" alt=""><h1 class="t1">계정을 확인하지<br>못했어요.</h1><p class="body">적던 글은 그대로 있어요. 연결을 확인하고 다시 눌러 주세요.</p><div class="btns">${btn('다시 확인', { kind: 'red', act: 'wt', v: 'back' })}</div></div>`,
  no: () =>
    wtPage(
      'crowmail',
      `피드백은<br>${u('정식 멤버')}만 읽어요.`,
      '김서우 님이 받아들이면 열려요. 그동안 지난 모임의 질문과 요약을 읽어 보세요.',
      [btn('지난 모임 읽기', { kind: 'red', next: 1, go: 'm-shelf' })],
    ),
  gone: () =>
    wtPage('loupe', `찾는 기록이<br>${u('여기에는 없어요.')}`, '주소가 바뀌었거나 다른 클럽의 기록일 수 있어요.', [
      btn('홈으로', { kind: 'red', go: 'm-home' }),
      link('책장에서 찾기', { go: 'm-shelf' }),
    ]),
  stop: () =>
    wtPage(
      'catsleep',
      `읽는사이 활동이<br>${u('잠시 멈췄어요.')}`,
      '자세한 이야기는 김서우 님에게 물어보세요. 내가 쓴 글은 지워지지 않아요.',
      [btn('내 클럽으로', { kind: 'red', go: 'm-clubs' })],
    ),
}
screen('m-wait', {
  role: 'member',
  tab: 'home',
  name: '기다림과 오류',
  path: '모든 화면',
  times: ['prep'],
  plain: (c) => ['back', 'backbad', 'stop'].includes(c.db.wt),
  states: [
    ['불러오는 중', 'prep', 'wt=load'],
    ['불러오지 못함', 'prep', 'wt=err'],
    ['한 구획만 실패', 'prep', 'wt=part'],
    ['로그인이 풀림', 'prep', 'wt=login'],
    ['화면으로 돌아왔을 때', 'prep', 'wt=back'],
    ['계정을 확인하지 못함', 'prep', 'wt=backbad'],
    ['볼 수 없는 화면', 'prep', 'wt=no'],
    ['없는 주소', 'prep', 'wt=gone'],
    ['활동이 멈춘 계정', 'prep', 'wt=stop'],
  ],
  view: (c) => (WT[c.db.wt] || WT.load)(c),
})
ACTS.wt = (c, v) => {
  c.db.wt = v
}
