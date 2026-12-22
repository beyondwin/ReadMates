// 회차: 표지와 큰 번호로 찾는 장부. 지금, 다음, 지난 순서.
const LEDGER = [
  ['goethe', '여섯 명 모두', '공개 사이트'],
  ['charlie', '다섯 명', '공개 사이트'],
  ['zidae', '여섯 명 모두', '정식 멤버', '고치던 초안이 있어요'],
  ['inside', '네 명', '공개 사이트'],
  ['winter', '다섯 명', '공개 사이트'],
  ['good', '다섯 명', '정식 멤버'],
  ['fact', '다섯 명', '공개 사이트'],
]
/* 아직 손볼 것이 남은 지난 회차 */
const ledNeed = (c, l) => l[3] && !c.db[`${l[0]}Ok`],
  ledTodo = (c) => LEDGER.filter((l) => ledNeed(c, l)).length
/* 지금 회차의 한 문장. 마감, 승인, 전달에 따라 모임 운영과 같은 곳을 가리킨다 */
const SAY = {
  prep: (c) => {
    const go = groups(c).find((g) => g[0] === '온대요')?.[1].length || 0
    return [
      '여덟 번째 모임을',
      '준비하고 있어요.',
      '준비 중',
      `${NUMK[go]} 분이 온대요. 질문은 ${HS_CNT[mtQs(c).length]} 개 들어왔어요.`,
      '이어서 준비하기',
      'h-home',
    ]
  },
  day: (c) => [
    '여덟 번째 모임이',
    '오늘이에요.',
    `오늘 ${mtMeet(c).from}`,
    `${NUMK[groups(c)[0][1].length]} 분이 온대요. 질문은 ${HS_CNT[mtQs(c).length]} 개 들어왔어요.`,
    '질문으로 진행하기',
    'h-round',
  ],
  after: () => [
    '여덟 번째 모임을',
    '마감할 차례예요.',
    '마감 전',
    '누가 왔는지 아직 적지 않았어요.',
    '출석 확인하고 마감',
    'h-attend',
  ],
  closed: () => [
    '여덟 번째 기록을',
    '쓸 차례예요.',
    '마감함',
    '요약과 하이라이트가 아직 비어 있어요.',
    '기록 쓰기',
    'h-record',
  ],
  record: (c) =>
    c.db.approved
      ? [
          '여덟 번째 기록을',
          '전할 차례예요.',
          '전할 준비가 됐어요',
          '누가 읽을지 고르고 전하면 이번 모임이 끝나요.',
          '전달하러 가기',
          'h-send',
        ]
      : [
          '여덟 번째 기록을',
          '정리하고 있어요.',
          '기록 정리 중',
          '피드백 초안을 검토하면 전달할 수 있어요.',
          '초안 검토하기',
          'h-review',
        ],
  done: (c) =>
    c.db.sbad
      ? [
          '여덟 번째 기록은',
          '편지만 남았어요.',
          '편지 확인',
          '기록은 전했지만 나가지 않은 편지가 있어요.',
          '전달 화면 보기',
          'h-send',
        ]
      : [
          '여덟 번 만났고,',
          ledTodo(c) ? `${HS_CNT[ledTodo(c)]} 회차만 손보면 돼요.` : '모두 정리했어요.',
          '전달함',
          c.db.quiet ? '편지 없이 기록만 전했어요.' : '함께한 다섯 분에게 기록을 알렸어요.',
          '기록 보기',
          'h-closing',
        ],
  opened: (c) => [
    `${nth9(c)} 모임을`,
    '준비하고 있어요.',
    '준비 중',
    c.time === 'first'
      ? '아직 혼자예요. 함께 읽을 사람을 불러 보세요.'
      : c.db.askedAll
        ? '멤버의 답을 기다리고 있어요.'
        : '참석할 수 있는지 아직 묻지 않았어요.',
    '이어서 준비하기',
    'h-home',
  ],
  gone: () => ['열린 모임이', '없어요.', '', '', '', ''],
  draft: () => ['첫 모임은', '아직 초안이에요.', '', '', '', ''],
}
const nextLed = (c) => {
  const n = next9(c),
    wrap = (go, cv, t, s, day, who, no = 9, act = '') =>
      `<button type="button" class="led"${on(act ? { act } : { go })}><b class="n">${no}</b>${cv}<span class="ti"><span class="t3">${t}</span><span class="meta">${s}</span></span><span class="day">${day}</span><span></span><span class="who">${who}</span>${i('next')}</button>`,
    blank = '<span class="cover blank" style="--dw:56px"></span>'
  if (c.db.made)
    return wrap(
      'h-poll',
      blank,
      '책을 아직 정하지 않았어요',
      '투표를 열어 함께 고를 수 있어요',
      '',
      '투표 열기',
      c.time === 'first' ? 2 : 10,
    )
  if (c.db.draft9)
    return wrap(
      '',
      cover(n.b, { w: 56, alt: '' }),
      BOOK[n.b].t,
      BOOK[n.b].a,
      n.date.replace(/ (.)요일/, ' ($1)'),
      mark('off', '초안, 나만 보여요'),
      c.time === 'first' ? 1 : 9,
      'hs-draft',
    )
  if (c.db.picked)
    return wrap(
      'h-new',
      cover(n.b, { w: 56, alt: '' }),
      BOOK[n.b].t,
      `${BOOK[n.b].a}. 날짜를 정하면 모임을 열 수 있어요`,
      '',
      '모임 만들기',
    )
  if (c.db.pollEnd)
    return wrap('h-poll', blank, '투표가 끝났어요', '모인 표를 보고 책을 정할 차례예요', '', mark('now', '책 정하기'))
  return c.time === 'done' || c.db.pollOn
    ? wrap(
        'h-poll',
        blank,
        '투표하는 중이에요',
        `후보 ${HS_CNT[peCands(c).length]} 권, 1월 ${+(c.db.peEndAt || '1.8').slice(2)}일 밤에 끝나요`,
        '',
        mark('now', '투표 중'),
      )
    : wrap('h-poll', blank, '책을 아직 정하지 않았어요', '투표를 열어 함께 고를 수 있어요', '', '투표 열기')
}
screen('h-sessions', {
  role: 'host',
  tab: 'sessions',
  name: '회차',
  path: '/app/host/sessions',
  times: ['prep', 'day', 'after', 'record', 'done', 'first'],
  states: [
    ['8일 전', 'prep'],
    ['다음 날', 'after'],
    ['검토를 마친 뒤', 'record', 'approved=1'],
    ['전달한 뒤', 'done'],
    ['책을 찾을 때', 'done', 'find=1,findq=의'],
    ['찾는 책이 없을 때', 'done', 'find=1,findq=데미안'],
    ['책을 정한 뒤', 'done', 'picked=1'],
    ['초안을 둔 뒤', 'done', 'draft9=1'],
    ['새 모임을 연 뒤', 'done', 'made=1'],
    ['첫 모임 전', 'first'],
  ],
  view(c) {
    if (hoAt(c) === 'first' && !c.db.draft9)
      return `<div class="in">${onePage('catsleep', `첫 모임을<br>${u('기다리고 있어요.')}`, '모임을 만들면 읽은 책이 여기에 한 권씩 쌓여요.', [btn('첫 모임 만들기', { kind: 'red', next: 1, go: 'h-new' }), link('투표로 책 고르기', { go: 'h-poll' })])}</div>`
    const one = c.time === 'first',
      m = c.db.made,
      n = next9(c),
      led = one ? [] : m ? [['fish', '다섯 명', '정식 멤버'], ...LEDGER] : LEDGER
    const at = one && !m ? 'draft' : hoAt(c),
      s = (SAY[at] || SAY.prep)(c),
      x = mtMeet(c, m),
      bad = at === 'done' && c.db.sbad,
      q = String(c.db.findq || '').replace(/\s/g, ''),
      need = (l) => ledNeed(c, l),
      todo = led.filter(need).length
    const list = led.filter(
      (l) => (!q || (BOOK[l[0]].t + BOOK[l[0]].a).replace(/\s/g, '').includes(q)) && (!c.db.todo || need(l)),
    )
    const item = (l) => {
      const [b, came] = l,
        w = need(l) && l[3]
      return `<button type="button" class="led"${on({ act: w ? 'hs-fix' : 'hs-book', v: b })}><b class="n">${BOOK[b].n}</b>${cover(b, { w: 56, alt: '' })}<span class="ti"><span class="t3">${BOOK[b].t}</span><span class="meta">${BOOK[b].a}</span></span><span class="day">${BOOK[b].d}</span><span class="came">${came} 참석</span><span class="who">${w ? mark('warn', w) : `${HS_REACH[hsReachOf(c, b)].t}까지 공개`}</span>${i('next')}</button>`
    }
    const end = c.db.find
      ? `<span class="finder"><label>${i('search')}<input aria-label="책 이름이나 지은이" placeholder="책 이름이나 지은이" value="${esc(c.db.findq || '')}"${on({ act: 'findq' })}></label><button type="button" aria-label="찾기 닫기"${on({ act: 'find', v: '' })}>${i('close')}</button></span>`
      : `<span class="btns">${todo ? link(c.db.todo ? '지난 모임 모두 보기' : `손볼 회차 ${todo}`, { next: false, act: 'todo' }) : ''}${link('책 찾기', { icon: 'search', act: 'find', v: '1' })}</span>`
    const y26 = list.filter(([b]) => !BOOK[b].y),
      y25 = list.filter(([b]) => BOOK[b].y)
    return `<div class="in"><section class="head-line">${state(`${s[0]}<br>${u(s[1])}`)}${btn('새 모임 만들기', { kind: (at === 'done' && !bad) || at === 'gone' ? 'red' : '', icon: 'plus', go: 'h-new' })}</section>
    ${at === 'gone' || at === 'draft' ? '' : sec('지금', `<div class="now-s"><b class="big-n">${one ? 1 : m ? 9 : 8}</b>${cover(m ? n.b : 'fish', { w: 148, mw: 92 })}<div><h3 class="t1">${esc(x.t)}</h3><p class="meta">${esc(x.a)}</p><p class="t3" style="margin-top:18px">${x.day} ${x.from}</p><p class="body">${s[3]}</p></div><div class="now-act">${mark(at !== 'done' ? 'now' : bad ? 'warn' : 'done', s[2])}${btn(s[4], { kind: at === 'done' && !bad ? '' : 'red', ...(s[5] === 'h-closing' ? { act: 'hs-book', v: 'fish' } : { go: s[5] }) })}</div></div>`)}
    ${sec('다음', `<div class="rows">${nextLed(c)}</div>`)}
    ${one ? '' : sec(c.db.todo ? `손볼 회차 <span class="num soft">${todo}</span>` : `지난 모임${q && !list.length ? '' : ` <span class="num soft">${list.length}</span>`}`, list.length ? [y26.length ? `<div class="rows">${y26.map(item).join('')}</div>` : '', y25.length ? `<h3 class="led-year">2025년</h3><div class="rows">${y25.map(item).join('')}</div>` : ''] : empty('loupe', `‘${esc(c.db.findq)}’은 아직 함께 읽지 않았어요.`, '책 이름이나 지은이를 다시 확인해 주세요.', link('모두 보기', { act: 'find', v: '' })), { end })}</div>`
  },
})
/* 초안을 짚어 들어오면 모임 정보가 그 초안을 연다. 다른 길로 들어오면 열려 있는 모임을 연다 */
ACTS['hs-draft'] = (c) => {
  c.db.infoOf = 9
  c.db.infoKey = c.A.was.length + 1
  c.go('h-info')
}
ACTS.find = (c, v) => {
  c.db.find = v ? 1 : 0
  if (!v) c.db.findq = ''
}
ACTS.findq = (c, v) => {
  c.db.findq = v
}
ACTS.todo = (c) => {
  c.db.todo = !c.db.todo
}
