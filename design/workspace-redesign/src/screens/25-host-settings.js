// 클럽 설정: 회차마다 쓰지 않는 것만 모았다. 오른쪽은 초대받지 않은 사람이 보는 읽는사이.
const PE_AI = [
  ['gpt', 'GPT'],
  ['claude', 'Claude'],
  ['gemini', 'Gemini'],
]
const peCard = (on_, why) =>
  `<div class="mail-see"><p class="meta">${on_ ? 'ReadMates 홈에서 이렇게 보여요' : why || '지금은 홈에 보이지 않아요'}</p></div><article class="pe-home ${on_ ? '' : 'asleep'}"><p class="t2">클럽 둘러보기</p><div class="pe-home-art"><img src="${ART.couple}" alt=""></div><p class="meta">매달 한 번</p><h2 class="t1">읽는사이</h2><p class="body">한 권을 읽고, 서로의 질문으로 만나요.</p></article><p class="meta pe-home-note">${i('lock')}이름과 소개 글은 ReadMates 관리자가 고쳐요.</p>`
screen('h-settings', {
  role: 'host',
  tab: 'home',
  name: '클럽 설정',
  path: '/app/host',
  times: ['prep'],
  states: [
    ['홈에 소개하는 중', 'prep'],
    ['소개하지 않을 때', 'prep', 'peListed=0'],
    ['소개하기 전에', 'prep', 'peListed=0,layer=peListOn'],
    ['소개를 내리기 전에', 'prep', 'layer=peListOff'],
    ['비공개 클럽일 때', 'prep', 'peShut=1'],
    ['AI 초안이 꺼져 있을 때', 'prep', 'peAiOff=1'],
    ['저장하지 못했을 때', 'prep', 'peSetBad=1'],
  ],
  view(c) {
    const y = c.db.peListed !== 0,
      shut = c.db.peShut,
      bad = c.db.peSetBad,
      ai = c.db.peAi || 'gpt',
      eve = c.db.peEveOn !== 0
    const say = shut
      ? `읽는사이는 지금<br>${u('비공개 클럽')}이에요.`
      : y
        ? `ReadMates 홈에서<br>${u('읽는사이를 소개해요.')}`
        : `읽는사이는 지금<br>${u('초대받은 사람만')} 알아요.`
    const lead = shut
      ? '공개 클럽이 되면 홈에 소개할 수 있어요. 공개 여부는 ReadMates 관리자가 바꿔요.'
      : y
        ? '소개는 누구나 볼 수 있지만, 들어오려면 초대장이 필요해요.'
        : '소개를 켜면 누구나 홈에서 읽는사이를 볼 수 있어요.'
    return `<div class="in">${back('모임 운영', 'h-home')}<section class="pe-set"><div class="pe-set-top">${state(say)}<p class="lead">${lead}</p></div>
      <aside class="mail-view">${peCard(y && !shut, shut ? '비공개라 홈에 보이지 않아요' : '')}</aside>
      <div class="pe-set-list">${bad ? alertLine('바꾼 것이 저장됐는지 확인하지 못했어요.', '지금 저장돼 있는 값으로 다시 보여 드려요.', btn('다시 확인', { sm: 1, act: 'peSetFix' })) : ''}
        <div class="row pe-set-row"><span class="grow t3">ReadMates 홈에서 소개하기</span>${shut ? mark('lock', '공개 클럽만 할 수 있어요') : sw(y, { act: 'peListAsk', label: 'ReadMates 홈에서 소개하기' })}</div>
        ${row({ t: '모임 하루 전 알림', s: eve ? '멤버 모두에게 저절로 나가요' : '직접 알려야 해요', end: eve ? '켜 두었어요' : '꺼 두었어요', go: 'h-auto' })}
        ${sec('피드백 초안을 쓸 AI', c.db.peAiOff ? `<p class="body pe-set-ai">지금은 AI 초안 기능이 꺼져 있어서 고를 수 없어요.</p>` : [peCircle('피드백 초안을 쓸 AI', PE_AI, ai, 'peAi'), '<p class="body">다음에 만드는 초안부터 써요. 초안을 만들 때 그 자리에서 바꿀 수도 있어요.</p>'])}
        ${sec('모임을 맡은 사람', `<div class="pe-keeper">${face('seowoo', { f: 132, mf: 104 })}<div><p class="t3">2025년 11월부터 혼자 맡고 있어요.</p><p class="body">호스트를 더하거나 다른 멤버에게 넘기는 일은 ReadMates 관리자가 해요.</p></div></div>`)}
      </div></section></div>`
  },
})
Object.assign(ACTS, {
  peListAsk: (c, v) => {
    if ((c.db.peListed !== 0) !== !!+v) c.db.layer = [+v ? 'peListOn' : 'peListOff']
  },
  peListSet: (c, v) => {
    c.db.peListed = +v
    c.db.layer = null
    c.db.peSetBad = 0
    c.db.toast = +v ? '홈에서 읽는사이를 소개해요' : '홈에서 소개를 내렸어요'
  },
  peAi: (c, v) => {
    c.db.peAi = v
    c.db.peSetBad = 0
    c.db.toast = `다음 초안부터 ${PE_AI.find((x) => x[0] === v)[1]}가 써요`
  },
  peSetFix: (c) => {
    c.db.peSetBad = 0
    c.db.toast = '저장된 설정을 다시 불러왔어요'
  },
})
LAYER.peListOn = () =>
  dialog(
    'ReadMates 홈에서<br>읽는사이를 소개할까요?',
    effects([
      ['people', '누구나 소개를 보고 클럽 페이지를 열 수 있어요'],
      ['', '초대받은 사람만 들어오는 건 그대로예요', '클럽 주소와 기록을 보여 주는 범위도 바뀌지 않아요.'],
    ]),
    [btn('그만두기', { act: 'close' }), btn('소개하기', { kind: 'red', act: 'peListSet', v: 1 })],
  )
LAYER.peListOff = () =>
  dialog(
    'ReadMates 홈에서<br>소개를 내릴까요?',
    effects([
      ['close', '홈의 클럽 목록에서 바로 사라져요'],
      ['', '클럽 주소와 공개한 기록은 그대로예요', '주소를 아는 사람은 계속 볼 수 있어요.'],
    ]),
    [btn('그대로 두기', { act: 'close' }), btn('소개 내리기', { kind: 'red', act: 'peListSet', v: 0 })],
  )
