// 모임 정보: 사실 하나가 한 줄이다. 비어 있는 것이 맨 위로 오고, 줄을 누르면 그 자리에서 고친다.

/* 회차 상세 화면들이 함께 쓰는 조각 (13–19) */
/* 1–99를 세는 말: 한, 열두, 스무, 마흔한 */
const HS_CNT = Array.from({ length: 100 }, (_, n) =>
  n === 20
    ? '스무'
    : ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'][Math.floor(n / 10)] +
      ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉'][n % 10],
)
/* 몇 번째: 첫 번째만 다르게 부른다 */
const HS_NTH = Object.assign([...HS_CNT], { 1: '첫' })
/* 네 사람부터는 두 사람만 부르고 나머지는 센다 */
const hsFew = (ps) => (ps.length > 3 ? `${names(ps.slice(0, 2))} 외 ${HS_CNT[ps.length - 2]} 분` : names(ps))
const hsNow = (c) =>
  c.time === 'after'
    ? c.db.closed
      ? 'record'
      : 'close'
    : c.time === 'record'
      ? c.db.sent
        ? 'end'
        : c.db.approved
          ? 'send'
          : 'record'
      : { prep: 'prep', day: 'meet', done: 'end' }[c.time] || 'open'
const hsRail = (c, here, now = hsNow(c)) => rail(now, here)
const hsDay = (y, m, d) => `${m}월 ${d}일 ${DAYNAME[new Date(y, m - 1, d).getDay()]}요일`
const hsClock = (n) => {
  const t = Math.floor(n / 2)
  return `${t < 6 ? '새벽' : t < 12 ? '오전' : t < 13 ? '낮' : t < 18 ? '오후' : t < 21 ? '저녁' : '밤'} ${t % 12 || 12}시${n % 2 ? ' 반' : ''}`
}
const hsClockN = (t, d) => {
  const n = Array.from({ length: 48 }, (_, k) => k).find((k) => hsClock(k) === t)
  return n ?? d
}
const hsKo = (ps) => ps.map((p) => P[p].name).join(', ')

/* 고칠 수 있는 값. 8회차는 열린 모임이고, 9회차는 새 모임 화면에서 만든 초안이거나 막 연 모임이다 */
const hsNine = (c) => c.db.infoOf === 9 || (['done', 'first'].includes(c.time) && !!(c.db.made || c.db.draft9))
const hsVal = (c) => {
  if (!hsNine(c))
    return (c.db.hs8 ||= {
      n: 8,
      book: BOOK.fish.t,
      by: BOOK.fish.a,
      y: 2026,
      m: 12,
      d: 30,
      s: 40,
      e: 44,
      place: 'on',
      spot: '',
      url: c.db.link || c.time !== 'prep' ? 'https://meet.example.com/readers' : '',
      code: '',
      scope: 'guest',
    })
  const n = next9(c)
  return (c.db.hs9 ||= {
    n: c.time === 'first' ? 1 : 9,
    book: BOOK[n.b].t,
    by: BOOK[n.b].a,
    y: 2027,
    m: 1,
    d: n.d,
    s: hsClockN(c.db.t1, 40),
    e: hsClockN(c.db.t2, 44),
    place: n.on ? 'on' : 'off',
    spot: '',
    url: '',
    code: '',
    scope: c.db.made ? 'guest' : 'host',
  })
}
const hsStep = (label, n, k) =>
  `<div class="field"><span>${label}</span><div class="hs-step"><button type="button" aria-label="${label} 30분 앞으로"${on({ act: 'hs-time', v: `${k}-1` })}>${i('prev')}</button><b>${hsClock(n)}</b><button type="button" aria-label="${label} 30분 뒤로"${on({ act: 'hs-time', v: `${k}1` })}>${i('next')}</button></div></div>`
const hsCal = (t, from = t.n !== 8 ? 1 : 12) =>
  cal(t.y, t.m, t.d, { act: 'hs-date', min: t.y === 2026 ? 23 : t.m === 1 && t.n !== 8 ? 5 : 0 })
    .replace(
      'aria-label="이전 달"',
      t.m === from ? 'aria-label="이전 달" disabled' : 'aria-label="이전 달" data-act="hs-month" data-v="-1"',
    )
    .replace('aria-label="다음 달"', 'aria-label="다음 달" data-act="hs-month" data-v="1"')

const hsFacts = (c, past) => {
  if (c.db.ifail) c.db.hsTemp ||= { ...hsVal(c), url: 'https://meet.example.com/readers' }
  const x = hsVal(c),
    t = c.db.hsTemp || x,
    bad = c.db.hsBad,
    draft = hsNine(c) && !c.db.made,
    first = new Date(x.y, x.m - 1, x.d - 1)
  return [
    {
      k: 'book',
      l: '책',
      v: esc(x.book),
      s: esc(x.by),
      save: '책 저장',
      edit: () =>
        `${field('책 제목', { val: t.book, act: 'hs-type', v: 'book', bad: !t.book && '제목을 적어 주세요.' })}${field('지은이', { val: t.by, act: 'hs-type', v: 'by', bad: !t.by && '지은이를 적어 주세요.' })}${field('책 소개 주소', { sub: '없어도 돼요', ph: 'https://', val: t.about, act: 'hs-type', v: 'about' })}`,
    },
    {
      k: 'when',
      l: '언제',
      v: `${hsDay(x.y, x.m, x.d)}<br>${hsClock(x.s)}부터 ${hsClock(x.e).replace(/^\S+ /, '')}까지`,
      s: past ? '' : `질문은 ${first.getDate()}일까지 받아요. 날짜를 바꾸면 함께 바뀌어요.`,
      save: '날짜와 시간 저장',
      edit: () =>
        `<div class="hs-when">${hsCal(t)}<div>${hsStep('시작', t.s, 's')}${hsStep('끝', t.e, 'e')}<p class="hint">질문은 ${new Date(t.y, t.m - 1, t.d - 1).getDate()}일까지 받아요.</p></div></div>`,
    },
    {
      k: 'where',
      l: '어디서',
      v: x.place === 'on' ? '온라인' : esc(x.spot || '장소를 정하는 중'),
      save: '장소 저장',
      edit: () =>
        `<div class="hs-two">${opt('온라인', { on: t.place === 'on', act: 'hs-place', v: 'on' })}${opt('한곳에 모여서', { on: t.place === 'off', act: 'hs-place', v: 'off' })}</div>${t.place === 'off' ? field('장소', { ph: '예: 연남동 작은 책방 2층', val: t.spot, act: 'hs-type', v: 'spot' }) : ''}`,
    },
    {
      k: 'link',
      l: '화상 모임',
      v: x.url ? '링크를 넣어 두었어요' : '링크가 비어 있어요',
      s: x.url ? esc(x.url) : '',
      gap: !x.url,
      hide: x.place !== 'on' || past,
      save: '링크 저장',
      go: '링크 넣기',
      edit: () =>
        `${field('링크 주소', { ph: 'https://', val: t.url, act: 'hs-type', v: 'url', bad: bad && '주소가 https로 시작해야 해요.' })}${field('입장 번호', { sub: '없어도 돼요', val: t.code, act: 'hs-type', v: 'code' })}`,
    },
    {
      k: 'who',
      l: '누가 보나요',
      v: x.scope === 'host' ? '아직 호스트만' : x.scope === 'guest' ? '정식 멤버와 게스트' : '정식 멤버만',
      s:
        x.scope === 'host'
          ? c.time === 'first'
            ? '열면 초대를 받아들인 사람에게 보여요.'
            : '열면 정식 멤버 여섯 명에게 보여요.'
          : x.scope === 'guest'
            ? '게스트에게 장소와 링크는 보이지 않아요.'
            : '',
      save: '이렇게 저장',
      hide: past,
      edit: () =>
        `${opt(draft ? '아직 호스트만' : '정식 멤버만', { on: t.scope !== 'guest', s: draft ? '모임을 열 때까지 아무에게도 보이지 않아요' : '게스트에게 숨기면 하루 전 알림도 나가지 않아요', act: 'hs-scope', v: draft ? 'host' : 'member' })}${opt(draft ? '멤버와 게스트에게 미리 보여 주기' : '게스트도 함께', { on: t.scope === 'guest', s: '책과 날짜만 보여요. 장소와 링크는 보이지 않아요', act: 'hs-scope', v: 'guest' })}`,
    },
  ]
    .filter((f) => !f.hide)
    .sort((a, b) => !!b.gap - !!a.gap)
}
const hsFact = (c, f, busy) => {
  const open = c.db.sEdit === undefined ? f.gap && !busy : c.db.sEdit === f.k
  if (open)
    return `<section class="hs-fact open ${f.gap ? 'gap' : ''}"><h2>${f.l}</h2><div class="hs-edit">${c.db.ifail ? alertLine('저장하지 못했어요.', '적은 내용은 이 화면에 그대로 있어요.', btn('다시 저장', { sm: 1, act: 'hs-save', v: f.k })) : ''}${f.edit()}<div class="btns">${btn(f.save, { kind: busy ? 'ink' : 'red', act: 'hs-save', v: f.k })}${c.db.sEdit === undefined ? '' : link('그만두기', { next: false, act: 'hs-edit', v: '' })}</div></div></section>`
  return `<section class="hs-fact ${f.gap ? 'gap' : ''}"><h2>${f.l}</h2><div><p class="t2">${f.v}</p>${f.s ? `<p class="meta">${f.s}</p>` : ''}</div>${c.db.justSaved === f.k ? saved('방금 저장했어요') : link(f.gap ? f.go : '고치기', { icon: 'pen', act: 'hs-edit', v: f.k })}</section>`
}

screen('h-info', {
  role: 'host',
  tab: 'sessions',
  name: '모임 정보',
  path: '/app/host/sessions/:id/edit?section=basic',
  times: ['prep', 'day', 'record', 'done'],
  states: [
    ['링크가 비었어요', 'prep'],
    ['모두 채웠어요', 'prep', 'link=1'],
    ['날짜 고치는 중', 'prep', 'link=1,sEdit=when'],
    ['저장하지 못했어요', 'prep', 'ifail=1'],
    ['날짜를 바꾼 뒤', 'prep', 'link=1,layer=hsMoved'],
    ['지우기 전', 'prep', 'layer=hsDelete'],
    ['지운 뒤', 'prep', 'hsGone=1'],
    ['마감한 회차', 'record'],
    ['다음 모임 초안', 'done', 'draft9=1'],
    ['열기 전 확인', 'done', 'draft9=1,layer=hsOpen'],
    ['연 다음', 'done', 'made=1'],
    ['다른 모임이 열려 있어요', 'prep', 'infoOf=9,draft9=1'],
  ],
  view(c) {
    if (c.db.infoKey && c.A.was.length !== c.db.infoKey) c.db.infoOf = c.db.infoKey = 0
    if (c.db.hsGone)
      return `<div class="in">${onePage('catsleep', `여덟 번째 모임을<br>${u('지웠어요.')}`, '지난 모임과 멤버는 그대로예요.', btn('새 모임 만들기', { kind: 'red', icon: 'plus', go: 'h-new' }))}</div>`
    const x = hsVal(c),
      nine = hsNine(c),
      draft = nine && !c.db.made,
      past = !nine && ['record', 'done'].includes(c.time),
      gap = !draft && !past && x.place === 'on' && !x.url,
      wait = draft && busy8(c),
      n = HS_NTH[x.n]
    const [say, sub, acts] = draft
      ? [
          `${n} 번째 모임은<br>${u('아직 초안')}이에요.`,
          wait
            ? '한 번에 한 모임만 열 수 있어요. 여덟 번째 모임을 마감하면 열 수 있어요.'
            : '책과 날짜를 확인했으면 열어 주세요.',
          [btn('모임 열기', wait ? { off: 1 } : { kind: 'red', next: 1, act: 'layer', v: 'hsOpen' })],
        ]
      : past
        ? [`12월 30일에<br>${u('함께 읽었어요.')}`, '마감한 뒤에도 책과 날짜는 고칠 수 있어요.', []]
        : gap
          ? [
              `${u('화상 모임 링크')}가<br>비어 있어요.`,
              '넣어 두면 멤버 화면에 들어가기 단추가 생겨요. 메일로는 보내지 않아요.',
              [],
            ]
          : [
              `모임 정보를<br>${u('모두 채웠어요.')}`,
              x.place === 'on' ? '멤버 화면에 들어가기 단추가 생겼어요.' : '멤버 화면에서 장소를 볼 수 있어요.',
              [btn('멤버 화면으로 보기', { go: 'm-now' })],
            ]
    return `<div class="in">${nine ? hsRail(c, 'open', draft ? 'open' : 'prep') : hsRail(c, 'open')}<section class="hs-info"><div class="hs-info-top">${state(say)}<p class="lead">${sub}</p>${acts.length ? `<div class="btns">${f1(acts)}</div>` : ''}</div>
      <div class="hs-info-book">${cover(nine ? next9(c).b : 'fish', { w: 372, mw: 98, tilt: 1 })}</div>
      <div class="hs-facts">${hsFacts(c, past)
        .map((f) => hsFact(c, f, draft))
        .join('')}</div>
      ${nine ? '' : `<div class="hs-info-end rows">${row({ t: '변경 기록', s: '날짜, 출석, 기록을 누가 언제 바꿨는지 봐요', go: 'h-history' })}${past ? row({ t: '이 모임은 지울 수 없어요', s: '마감한 모임에는 멤버가 쓴 글이 남아 있어요', end: mark('lock', '마감함') }) : row({ t: '모임 지우기', s: '멤버의 답과 질문도 함께 지워져요', act: 'layer', v: 'hsDelete' })}</div>`}</section></div>`
  },
})
ACTS['hs-edit'] = (c, v) => {
  c.db.sEdit = v
  c.db.hsBad = 0
  c.db.justSaved = ''
  c.db.hsTemp = v ? { ...hsVal(c) } : null
}
ACTS['hs-type'] = (c, v, el) => {
  ;(c.db.hsTemp ||= { ...hsVal(c) })[el.dataset.v] = v
  c.db.hsBad = 0
}
ACTS['hs-date'] = (c, v) => {
  ;(c.db.hsTemp ||= { ...hsVal(c) }).d = +v
}
ACTS['hs-month'] = (c, v) => {
  const t = (c.db.hsTemp ||= { ...hsVal(c) }),
    d = new Date(t.y, t.m - 1 + +v, 1)
  if (d < new Date(2026, 11, 1)) return
  t.y = d.getFullYear()
  t.m = d.getMonth() + 1
  t.d = Math.min(t.d, new Date(t.y, t.m, 0).getDate())
}
ACTS['hs-time'] = (c, v) => {
  const t = (c.db.hsTemp ||= { ...hsVal(c) }),
    k = v[0],
    n = +v.slice(1)
  t[k] += n
  if (k === 's') t.s = Math.min(t.s, 45)
  if (t.e <= t.s) t[k === 's' ? 'e' : 's'] = k === 's' ? t.s + 2 : t.e - 2
  t.e = Math.min(t.e, 47)
}
ACTS['hs-place'] = (c, v) => {
  ;(c.db.hsTemp ||= { ...hsVal(c) }).place = v
}
ACTS['hs-scope'] = (c, v) => {
  ;(c.db.hsTemp ||= { ...hsVal(c) }).scope = v
}
ACTS['hs-save'] = (c, k) => {
  const x = hsVal(c),
    t = c.db.hsTemp || x,
    moved = k === 'when' && (t.d !== x.d || t.m !== x.m || t.s !== x.s)
  if (k === 'link' && !/^https:\/\/\S+/.test(t.url || '')) {
    c.db.hsBad = 1
    return
  }
  if (k === 'book' && !(t.book && t.by)) return
  Object.assign(x, t)
  c.db.hsTemp = null
  c.db.ifail = 0
  c.db.sEdit = ''
  c.db.justSaved = k
  if (k === 'link') {
    if (x.n === 8) c.db.link = 1
    c.db.toast = '링크를 저장했어요'
  }
  if (x.n !== 8 && x.m === 1) c.db.day = x.d
  if (moved && c.time !== 'first' && !(x.n === 9 && !c.db.made)) c.db.layer = ['hsMoved']
}
ACTS['hs-open'] = (c) => {
  c.db.made = 1
  hsVal(c).scope = 'guest'
  c.db.layer = null
  if (c.time !== 'first') c.db.time = 'done'
  c.db.infoOf = 0
  c.db.nextToast = `${nth9(c)} 모임을 열었어요`
  c.go('h-home')
}
/* 공지 화면을 알맞은 편지가 골라진 채로 연다 */
ACTS['hs-notice'] = (c, k) => {
  c.db.peKind = k
  c.db.peMeet = k === 'eve' && hsNine(c) ? 9 : 8
  c.go('h-notice')
}
ACTS['hs-delete'] = (c) => {
  c.db.hsGone = 1
  c.db.layer = null
}
LAYER.hsMoved = (c) => {
  const x = hsVal(c)
  return dialog(
    `${hsDay(x.y, x.m, x.d)}로<br>옮겼어요.`,
    `<p class="body">멤버에게 저절로 알려지지 않아요. 온다고 한 분들의 답도 그대로 남아 있으니, 새 날짜를 알리고 다시 물어보는 게 좋아요.</p>`,
    [
      link('나중에 할게요', { next: false, act: 'close' }),
      btn('새 날짜 알리기', { kind: 'red', icon: 'letter', act: 'hs-notice', v: 'eve' }),
    ],
  )
}
LAYER.hsDelete = (c) =>
  dialog(
    '여덟 번째 모임을 지울까요?',
    effects([
      [
        'close',
        `${HS_CNT[Object.values(rsvps(c)).filter(Boolean).length]} 분의 참석 의사와 질문 ${HS_CNT[qs(c).length]} 개가 지워져요.`,
      ],
      ['lock', '되돌릴 수 없어요.'],
      ['', '멤버와 지난 모임은 그대로예요.'],
    ]),
    [btn('그만두기', { act: 'close' }), btn('모임 지우기', { kind: 'red', act: 'hs-delete' })],
  )
LAYER.hsOpen = (c) =>
  dialog(
    `${nth9(c)} 모임을 열까요?`,
    effects([
      [
        'pen',
        c.time === 'first'
          ? '초대를 받아들인 사람에게 이번 모임으로 보여요.'
          : '정식 멤버 여섯 명의 화면에 이번 모임으로 보여요.',
      ],
      ['pen', '참석 의사와 질문을 받기 시작해요.'],
      ['lock', '다시 초안으로 되돌릴 수 없어요.'],
      ['', '알림은 나가지 않아요. 연 다음 따로 보내요.'],
    ]),
    [btn('조금 더 볼게요', { act: 'close' }), btn('모임 열기', { kind: 'red', act: 'hs-open' })],
  )
