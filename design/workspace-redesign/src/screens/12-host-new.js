// 새 모임: 책, 언제, 어디서. 적는 대로 오른쪽 안내가 바뀐다.
BOOK.mine = { t: '책 제목', a: '지은이', c: 'denim', n: 9 }
screen('h-new', {
  role: 'host',
  tab: 'sessions',
  name: '새 모임',
  path: '/app/host/sessions/new',
  times: ['done', 'prep', 'first'],
  states: [
    ['투표에서 고른 책', 'done'],
    ['직접 적을 때', 'done', 'byhand=1'],
    ['빠진 것이 있을 때', 'done', 'byhand=1,miss=1'],
    ['저장을 확인하지 못했을 때', 'done', 'unsure=1'],
    ['다른 모임이 열려 있을 때', 'prep', 'byhand=1,nt=아주 희미한 빛으로도,na=최은영'],
    ['첫 모임', 'first'],
  ],
  view(c) {
    const one = c.time === 'first',
      wait = busy8(c)
    if ((one || (c.time !== 'done' && !c.db.picked)) && c.db.byhand == null) c.db.byhand = 1
    const n = next9(c),
      b = n.b,
      where = c.db.where || 'on',
      miss = c.db.miss && !c.db.nt
    const pick = c.db.byhand
      ? [
          field('책 제목', {
            val: c.db.nt || '',
            act: 'nt',
            ph: '함께 읽을 책',
            bad: miss ? '책 제목을 적어 주세요.' : '',
          }),
          `<div class="two">${field('지은이', { val: c.db.na || '', act: 'na', bad: c.db.miss && !c.db.na ? '지은이를 적어 주세요.' : '' })}${field('책 소개 주소', { sub: '없어도 돼요', ph: 'https://' })}</div>`,
          c.time === 'done' || c.db.picked
            ? link('투표에서 고른 책으로', { act: 'byhand', v: '' })
            : link('투표로 함께 고르기', { go: 'h-poll' }),
        ]
      : `<div class="chosen">${cover(b, { w: 104, mw: 84, alt: '' })}<div><p class="t2">${BOOK[b].t}</p><p class="meta">${BOOK[b].a}</p><p class="body">${peTop(peCands(c)).includes(b) ? '투표에서 가장 많은 표를 받았어요.' : '투표를 보고 이 책으로 정했어요.'}</p><div class="btns">${link('투표 결과 보기', { go: 'h-poll' })}${link('다른 책 적기', { next: false, act: 'byhand', v: '1' })}</div></div></div>`
    return `<div class="in">${back('회차', 'h-sessions')}<section class="form-spread"><div class="form">${state(wait ? `${u('아홉 번째 모임')}을<br>미리 적어 둬요.` : `${u(`${nth9(c)} 모임`)}을<br>열어요.`)}${wait ? '<p class="lead" style="margin-top:18px">한 번에 한 모임만 열 수 있어요. 여덟 번째 모임을 마감하면 이 초안을 열 수 있어요.</p>' : ''}
      ${sec('무엇을 읽나요', pick)}
      ${sec('언제 만나요', `<div class="when-pick">${cal(2027, 1, n.d, { min: 9, act: 'day' })}<div>${field('시작', { pick: c.db.t1 || '저녁 8시', act: 'layer', v: 'clock+t1' })}${field('끝', { pick: c.db.t2 || '밤 10시', act: 'layer', v: 'clock+t2' })}<p class="hint" style="margin-top:22px">${n.d === 27 && !c.db.t1 && !one ? '지난 모임과 같은 수요일 저녁으로 넣어 두었어요. ' : ''}질문은 하루 전인 ${n.d - 1}일까지 받아요.</p></div></div>`)}
      ${sec('어디서 만나요', [`<div class="where" role="radiogroup" aria-label="장소">${opt('온라인', { on: where === 'on', s: '멤버 화면에 들어가기 단추가 생겨요', act: 'where', v: 'on' })}${opt('한곳에 모여서', { on: where === 'off', s: '주소와 찾아오는 길을 적어요', act: 'where', v: 'off' })}</div>`, where === 'on' ? field('화상 모임 링크', { sub: '나중에 넣어도 돼요', ph: 'https://' }) : field('장소', { val: '', ph: '예: 연남동 작은 책방 2층' })])}
      ${c.db.unsure ? alertLine('모임이 만들어졌는지 확인하지 못했어요.', '두 번 만들지 않도록 회차 목록을 먼저 봐 주세요.', btn('회차 목록 보기', { sm: 1, go: 'h-sessions' })) : ''}
      <div class="btns save-bar">${wait ? btn('초안으로 저장', { kind: 'red', act: 'draft9' }) : btn('모임 열기', { kind: 'red', act: 'open9', off: c.db.unsure }) + btn('초안으로 두기', { act: 'draft9', off: c.db.unsure })}<span class="meta">${wait ? '초안은 호스트만 볼 수 있어요.' : one ? '초대를 받아들인 사람에게 바로 보여요.' : '열면 멤버 여섯 명에게 바로 보여요. 알림은 따로 보내요.'}</span></div></div>
      <aside class="peek"><p class="meta">${wait ? '열면 멤버에게 이렇게 보여요' : '멤버에게 이렇게 보여요'}</p><div class="ticket">${cover(b, { w: 190, mw: 130 })}<p class="t2">${nth9(c)} 책은<br>《${esc(BOOK[b].t)}》\u2060${mtYeyo(BOOK[b].t)}.</p><dl class="when"><div><dt>언제</dt><dd>${n.date}<br>${c.db.t1 || c.db.t2 ? `${c.db.t1 || '저녁 8시'}부터 ${c.db.t2 || '밤 10시'}까지` : '저녁 8시–10시'}</dd></div><div><dt>어디서</dt><dd>${where === 'on' ? '온라인' : '장소를 정하는 중'}</dd></div><div><dt>질문</dt><dd>${n.d - 1}일까지</dd></div></dl><div inert>${circle(RSVPL, '', 'noop')}</div></div></aside></section></div>`
  },
})
const ready9 = (c) => {
  if (!c.db.byhand || (c.db.nt && c.db.na)) return true
  c.db.miss = 1
  setTimeout(() => c.A.el.querySelector('.field.bad input')?.focus())
  return false
}
LAYER.clock = (c, k) => {
  const start = k === 't1',
    cur = c.db[k] || (start ? '저녁 8시' : '밤 10시')
  return dialog(
    start ? '몇 시에 시작하나요?' : '몇 시에 끝나나요?',
    `<div class="clocks" role="radiogroup">${(start ? ['오전 10시', '오후 2시', '오후 4시', '저녁 6시', '저녁 7시', '저녁 7시 반', '저녁 8시', '저녁 8시 반', '밤 9시'] : ['낮 12시', '오후 4시', '저녁 6시', '저녁 8시', '밤 9시', '밤 9시 반', '밤 10시', '밤 10시 반', '밤 11시']).map((t) => opt(t, { on: t === cur, act: 'pickTime', v: `${k}+${t}` })).join('')}</div>`,
  )
}
Object.assign(ACTS, {
  pickTime: (c, v) => {
    const [k, t] = v.split('+')
    c.db[k] = t
    c.db.layer = null
  },
  day: (c, v) => {
    c.db.day = +v
  },
  where: (c, v) => {
    c.db.where = v
  },
  noop: () => {},
  nt: (c, v) => {
    c.db.nt = v
  },
  na: (c, v) => {
    c.db.na = v
  },
  byhand: (c, v) => {
    c.db.byhand = v ? 1 : 0
    c.db.miss = 0
  },
  open9: (c) => {
    if (!ready9(c)) return
    c.db.made = 1
    if (c.time !== 'first') c.db.time = 'done'
    c.db.nextToast = `${nth9(c)} 모임을 열었어요`
    c.go('h-home')
  },
  draft9: (c) => {
    if (!ready9(c)) return
    c.db.draft9 = 1
    c.db.nextToast = '초안으로 저장했어요'
    c.go('h-sessions')
  },
})
