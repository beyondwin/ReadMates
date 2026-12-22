// 편지 책상: 보내기, 자동 알림, 보낸 편지. 왼쪽이 바뀌어도 오른쪽에는 언제나 받는 사람이 보는 편지가 있다.
const PE_KIND = {
  ask: { t: '참석할 수 있는지 묻기', art: 'caller', c: 'mustard', cta: '참석 여부 알리기' },
  eve: { t: '모임 날짜 다시 알리기', art: 'online', c: 'mustard', cta: '준비 확인하기' },
  next: { t: '다음 책 알리기', art: 'crowpen', c: 'mint', cta: '책 보기' },
  feed: { t: '피드백이 올라왔다고 알리기', art: 'crowmail', c: 'clay', cta: '피드백 읽기' },
  fix: { t: '고친 기록 알리기', art: 'girlpen', c: 'mint', cta: '모임 기록 읽기' },
  review: { t: '서평이 올라왔어요', art: 'girlpen', c: 'mint', cta: '서평 읽기' },
  draft: { t: '피드백 초안이 다 됐어요', art: 'loupe', c: 'clay', cta: '초안 검토하기' },
}
const PE_NTH = ['', '첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉']
/* 회차마다 책, 날, 시각, 질문 마감. 모임 정보에서 날짜를 고치거나 투표로 책을 정하면 편지에도 그대로 옮겨진다 */
const peMeetOf = (c, n) => {
  if (n === 9) {
    const x = mtMeet(c, 1)
    return [next9(c).b, x.day, x.from, `${x.due}일`]
  }
  const x = n === 8 && c.db.hs8
  return x
    ? ['fish', hsDay(x.y, x.m, x.d), hsClock(x.s), `${new Date(x.y, x.m - 1, x.d - 1).getDate()}일`]
    : { 8: ['fish', '12월 30일 수요일', '저녁 8시', '29일'], 7: ['goethe', '5월 14일 목요일', '저녁 8시', ''] }[n]
}
const peShort = (d) => d.replace(/ .요일/, '')
/* 편지에 적히는 말. 문안은 정해져 있고 회차와 책만 바뀐다 */
const peWords = (k, n, [b, day, at, ask] = []) =>
  ({
    ask: [
      `${PE_NTH[n]} 번째 모임에<br>함께하시나요?`,
      '참석할 수 있는지 알려 주세요. 답해 주시면 모임을 준비하는 데 도움이 돼요.',
    ],
    eve: [
      `${peShort(day)} ${at}에<br>만나요.`,
      `《${esc(BOOK[b].t)}》${peJosa(BOOK[b].t, '을', '를')} 함께 이야기해요. 질문은 ${ask}까지 받아요.`,
    ],
    next: [
      `${PE_NTH[n]} 번째 책은<br>《${esc(BOOK[b].t)}》\u2060${peJosa(BOOK[b].t, '이에요', '예요')}.`,
      `${day} ${at}에 만나요. 모임이 열리면 참석할 수 있는지 알려 주세요.`,
    ],
    feed: [`${PE_NTH[n]} 번째 모임의<br>피드백이 올라왔어요.`, '그날 나눈 이야기를 한 사람씩 정리했어요.'],
    fix: [`${PE_NTH[n]} 번째 모임의<br>기록을 고쳤어요.`, '요약과 하이라이트가 바뀌었어요. 다시 읽어 보세요.'],
    day: [`내일 ${at}에<br>만나요.`, '질문과 읽은 분량, 참석 여부를 한 번 더 확인해 주세요.'],
    review: [
      `${PE_NTH[n]} 번째 모임에<br>새 서평이 올라왔어요.`,
      `《${esc(BOOK[b].t)}》${peJosa(BOOK[b].t, '을', '를')} 읽고 쓴 글이에요.`,
    ],
    draft: ['피드백 초안이<br>다 됐어요.', '다섯 사람의 말과 근거를 확인해 주세요.'],
  })[k]
const PE_WORDS_ART = { day: PE_KIND.eve }
/* 받는 사람 눈으로: 이메일은 편지로, 앱은 받은 알림 한 줄로 */
const pePost = (c, k, n, to, app) => {
  const w = peWords(k, n, peMeetOf(c, n)),
    x = PE_WORDS_ART[k] || PE_KIND[k]
  return app
    ? `<article class="pe-app"><header><span class="t3">받은 알림</span><span class="meta">방금</span></header><div class="pe-app-row"><span class="pe-tiny" style="background:var(--c-${x.c})"><img src="${ART[x.art]}" alt=""></span><div><h2 class="t2">${w[0]}</h2><p class="body">${w[1]}</p><p class="pe-cta">${x.cta}${i('next')}</p></div></div></article>`
    : letter({
        cls: 'pe-mail',
        to: `${to} 님께`,
        art: x.art,
        c: x.c,
        from: '<b>읽는사이</b>에서',
        body: `<h2 class="t1">${w[0]}</h2><p class="body">${w[1]}</p><p class="pe-cta-b"><span class="btn sm" aria-hidden="true">${x.cta}</span></p>`,
      })
}
const peSeg = (label, list, cur, act) =>
  `<span class="switch" role="group" aria-label="${label}">${list.map(([k, l]) => `<button type="button" aria-pressed="${k === cur}"${on({ act, v: k })}>${l}</button>`).join('')}</span>`
/* 고르기, 받는 사람이 볼 편지, 보내기 순서. 좁은 폭에서도 읽어 본 다음에 누른다 */
const peDesk = (c, cur, title, lead, left, right, o = {}) => {
  const l = [].concat(left).flat(),
    send = String(l.at(-1)).includes('pe-send') ? l.pop() : ''
  return `<div class="in">${back('모임 운영', 'h-home')}<div class="pe-top">${state(title)}${lead ? `<p class="lead">${lead}</p>` : ''}${o.acts ? `<div class="btns">${f1(o.acts)}</div>` : ''}</div>${peTabs(cur)}${mailDesk(l, right, { form: 'pe-left', end: send })}</div>`
}

/* 이메일은 저마다 켜 둔 사람에게만 나간다. 안도윤의 설정은 멤버 화면의 알림 설정을 따른다 */
const PE_SET = { ask: 'eve', eve: 'eve', day: 'eve', next: 'next', feed: 'record', fix: 'record' }
const peMails = (c, k, to) =>
  to.filter((p) =>
    p === 'doyun' ? (c.db.mailAll ?? 1) && (c.db.mails?.[PE_SET[k]] ?? 1) : !(p === 'haneul' && PE_SET[k] === 'eve'),
  ).length
/* 멤버에게 보이는 아홉 번째 모임: 열었거나, 열기 전에 미리 보여 주는 초안 */
const peNine = (c) => (c.db.made ? 'open' : c.db.draft9 && (c.db.hs9?.scope === 'guest' || c.db.peShow9) ? 'draft' : '')
/* 지금 고른 편지: 어느 모임, 무엇, 누구, 어디로 */
const peWhich = (c) => {
  const nine = peNine(c),
    m = c.db.peMeet,
    here = c.db.peMeetT === `${c.time}+${m}`,
    late = c.time === 'done' && nine && !['feed', 'fix'].includes(c.db.peKind) // 지난 때에 고른 모임이 남아 있으면 따르지 않는다
  return (m === 9 ? nine : m === 8 ? here || !late : here) ? m : nine && !['prep', 'day'].includes(c.time) ? 9 : 8
}
const peNote = (c) => {
  const nine = peNine(c),
    n = peWhich(c),
    past = n < 8,
    t = n === 9 ? nine : past || c.time === 'done' ? 'done' : ['after', 'record'].includes(c.time) ? c.time : 'open'
  const crew = peCrew(c),
    r = rsvps(c),
    wait =
      n === 9
        ? nine === 'open'
          ? crew.filter((p) => !rsvp9s(c)[p])
          : []
        : t === 'open'
          ? crew.filter((p) => r[p] === '')
          : [],
    came = past ? CAST : ['seowoo', 'doyun', 'yujin', 'haneul', 'yunseo']
  const gone = { after: '이미 만난 모임이에요', record: '이미 만난 모임이에요', done: '이미 만난 모임이에요' }[t]
  const why = {
    ask:
      gone ||
      (t === 'draft'
        ? '모임을 열면 물어볼 수 있어요'
        : c.db.peEve && n === 8
          ? '내일이 모임이라 하루 전 알림이 오늘 나가요'
          : wait.length
            ? ''
            : '모두 답했어요'),
    eve: gone || '',
    next:
      t === 'draft'
        ? ''
        : t === 'open'
          ? '이미 연 모임이에요. 참석할 수 있는지 물어보세요'
          : '다음 모임 초안을 멤버에게 보여 주면 보낼 수 있어요',
    feed:
      t === 'done' || (t === 'record' && c.db.approved)
        ? ''
        : t === 'record'
          ? '피드백을 검토하면 보낼 수 있어요'
          : '마감하고 피드백을 등록하면 보낼 수 있어요',
    fix: t === 'done' ? '' : '아직 고친 기록이 없어요',
  }
  const order = ['ask', 'eve', 'next', 'feed', 'fix'],
    h8 = c.db.hs8,
    moved = n === 8 && h8 && (h8.d !== 30 || h8.m !== 12 || h8.s !== 40)
  const want = c.db.peKind || (t === 'draft' ? 'next' : t === 'open' ? (moved ? 'eve' : 'ask') : 'feed'),
    k = !why[want] ? want : order.find((x) => !why[x]) || ''
  const base = k === 'feed' || k === 'fix' ? 'came' : 'all',
    aud = c.db.peAud || base,
    lock = k === 'ask',
    list = crew.filter((p) => p !== c.db.peOut && !(p === 'peBom' && c.db.joined === 'next'))
  const set = !k
    ? []
    : lock
      ? wait
      : aud === 'pick'
        ? (c.db.peTo || '').split(' ').filter(Boolean)
        : aud === 'came'
          ? came
          : aud === 'crew'
            ? list
            : crew
  const before =
    k === 'ask' && (n === 9 ? c.db.askedAll : c.db.asked)
      ? '오늘 이미 물었어요'
      : k === 'feed' && past
        ? '5월 17일에 이미 알렸어요'
        : k === 'feed' && c.time === 'done' && !c.db.quiet && c.db.sbad !== 'all'
          ? '1월 3일에 이미 알렸어요'
          : ''
  return {
    n,
    t,
    day: peMeetOf(c, n)[1],
    k,
    why,
    order,
    aud: lock ? 'wait' : aud,
    base,
    lock,
    set,
    crew,
    came,
    wait,
    ch: c.db.peCh || 'both',
    before,
    who: peTo(set),
  }
}
/* 받는 사람은 선 위에 앉고, 뺀 사람의 자리는 빈다 */
const peChoose = (ps, set, lock) => {
  const n = Math.max(6, Math.min(ps.length, 7)),
    few = Math.min(ps.length, 3)
  return `<div class="pe-choose ${lock && ps.length < 4 ? 'lock' : ''}" style="--n:${n};--few:${few < 3 ? 3 : ps.length > 6 ? 4 : 3}">${ps
    .map((p) => {
      const y = set.includes(p),
        t = lock ? 'span' : 'button'
      return `<${t}${lock ? '' : ` type="button" aria-pressed="${y}"${on({ act: 'peTo', v: p })}`} class="pe-one-of ${y ? '' : 'off'}"><span><img src="${ART[P[p].art]}" alt=""></span>${P[p].name}</${t}>`
    })
    .join('')}${ps.length < n ? `<span class="pe-rest" style="grid-column:span ${n - ps.length}"></span>` : ''}</div>`
}
/* 미리 보기는 호스트가 아닌 받는 사람의 눈으로 */
const peReader = (ps) => ps.find((p) => p !== 'seowoo') || ps[0]
const peTo = (ps) => (ps.length === 1 ? `${P[ps[0]].name} 님` : ps.length ? `${PE_N[ps.length]} 분` : '아무도')
const PE_ASKS = {
  ask: (x) => `${u(`${x.who}에게`)}<br>${x.before ? '한 번 더 물어볼까요?' : '참석할지 물어볼까요?'}`,
  eve: (x) => `${u(`${peShort(x.day)} 모임을`)}<br>다시 알릴까요?`,
  next: (x) => `${u(`${PE_NTH[x.n]} 번째 책을`)}<br>알릴까요?`,
  feed: (x) => (x.before ? `${u('피드백을')}<br>한 번 더 알릴까요?` : `${u('피드백이 올라왔다고')}<br>알릴까요?`),
  fix: () => `${u('고친 기록을')}<br>알릴까요?`,
}
const peTabs = (cur) =>
  tabs(
    [
      ['notice', '보내기', { go: 'h-notice' }],
      ['auto', '자동 알림', { go: 'h-auto' }],
      ['sent', '보낸 편지', { go: 'h-sent' }],
    ],
    cur,
  )
/* 아직 아무 편지도 없는 새 클럽 */
const peBare = (cur, title, lead, act = btn('첫 모임 만들기', { kind: 'red', next: 1, go: 'h-new' })) =>
  `<div class="in">${back('모임 운영', 'h-home')}<div class="pe-top">${state(title)}</div>${peTabs(cur)}<section class="first pe-none"><div><p class="lead">${lead}</p><div class="btns" style="margin-top:26px">${act}</div></div><img src="${ART.crowmail}" alt=""></section></div>`
screen('h-notice', {
  role: 'host',
  tab: 'home',
  name: '모임 공지',
  path: '/app/host/notifications',
  times: ['prep', 'day', 'after', 'record', 'done', 'first'],
  states: [
    ['답이 없는 사람에게', 'prep'],
    ['모두에게', 'prep', 'peKind=eve'],
    ['직접 고른 사람에게', 'prep', 'peKind=eve,peAud=pick,peTo=yunseo suhyun'],
    ['보내기 전에', 'prep', 'peKind=eve,layer=peSend'],
    ['이미 보낸 편지일 때', 'prep', 'asked=1,layer=peSend'],
    ['받는 사람이 바뀌었을 때', 'prep', 'peKind=eve,joined=now,peStale=1,layer=peSend'],
    ['먼저 보낸 편지가 나가는 중', 'prep', 'asked=1,peHold=1'],
    ['내일이 모임일 때', 'prep', 'peEve=1'],
    ['기록을 전달한 뒤', 'done'],
    ['새 모임을 연 뒤', 'done', 'made=1'],
    ['열기 전에 다음 책부터', 'done', 'draft9=1,peShow9=1'],
    ['다른 모임 고르기', 'done', 'layer=peMeets'],
    ['보낼 편지가 없을 때', 'after'],
    ['첫 모임 전', 'first'],
  ],
  view(c) {
    if (c.time === 'first')
      return c.db.made
        ? peBare(
            'notice',
            `아직 받을<br>${u('사람이 없어요.')}`,
            '초대를 받아들인 사람이 생기면 여기에서 모임을 알릴 수 있어요.',
            btn('첫 사람 초대하기', { kind: 'red', icon: 'letter', go: 'h-invite' }),
          )
        : peBare('notice', `아직 알릴<br>${u('모임이 없어요.')}`, '첫 모임을 열면 책과 날짜를 여기에서 알릴 수 있어요.')
    const x = peNote(c),
      b = peMeetOf(c, x.n)[0],
      see = x.ch === 'app' ? 'app' : x.ch === 'mail' ? 'mail' : c.db.peSee || 'mail',
      first = peReader(x.set),
      opts =
        x.base === 'came'
          ? [
              ['came', '모임에 온 사람'],
              ['all', '멤버 모두'],
            ]
          : x.t === 'draft'
            ? [['all', '멤버 모두']]
            : [
                ['all', '멤버 모두'],
                ['crew', x.n === 9 ? '아홉 번째 명단' : '이번 모임 명단'],
              ]
    const what = [
      `<div class="pe-about">${cover(b, { w: 64, alt: '' })}<p><span class="t3">${PE_NTH[x.n]} 번째 모임</span><span class="meta">${BOOK[b].t}</span></p>${link('다른 모임', { next: false, act: 'layer', v: 'peMeets' })}</div>`,
      sec(
        '무엇을 알릴까요',
        `<div class="pe-kinds" role="radiogroup" aria-label="보낼 편지">${x.order.map((k) => (x.why[k] ? `<p class="pe-no"><span class="t3">${PE_KIND[k].t}</span><span class="meta">${x.why[k]}</span></p>` : `<button type="button" role="radio" aria-checked="${k === x.k}" class="opt"${on({ act: 'peKind', v: k })}><span class="box"></span><span class="t3">${PE_KIND[k].t}</span></button>`)).join('')}</div>`,
      ),
    ]
    if (!x.k)
      return peDesk(
        c,
        'notice',
        `지금은 보낼<br>${u('편지가 없어요.')}`,
        c.time === 'after'
          ? '모임을 마감하고 피드백을 등록하면 알릴 수 있어요.'
          : '피드백을 검토해 등록하면 알릴 수 있어요.',
        what,
        `<div class="pe-still"><img src="${ART.catsleep}" alt=""></div>`,
        {
          acts:
            c.time === 'after'
              ? [btn('출석 확인하고 마감', { kind: 'red', next: 1, go: 'h-attend' })]
              : [btn('피드백 검토하기', { kind: 'red', next: 1, go: 'h-review' })],
        },
      )
    const left = [
      ...what,
      sec('누가 받나요', [
        x.lock || (opts.length < 2 && x.aud !== 'pick') ? '' : peCircle('받는 사람', opts, x.aud, 'peAud'),
        peChoose(x.lock ? x.set : x.crew, x.set, x.lock),
        `<p class="body">${x.lock ? (x.n === 9 ? '새 모임이라 모두 아직 답하지 않았어요.' : '아직 답하지 않은 사람에게만 가요.') : !x.set.length ? '받을 사람을 한 명 이상 골라 주세요.' : x.aud === 'came' ? '출석 도장이 찍힌 사람이에요.' : x.aud === 'pick' ? `직접 고른 ${PE_N[x.set.length]} 분이에요.` : '얼굴을 눌러 빼거나 넣을 수 있어요.'}</p>`,
      ]),
      sec(
        '어디로 보낼까요',
        peCircle(
          '보낼 곳',
          [
            ['both', '앱과 이메일'],
            ['app', '앱에만'],
            ['mail', '이메일로만'],
          ],
          x.ch,
          'peCh',
        ),
      ),
      c.db.peHold
        ? alertLine(
            '먼저 보낸 편지가 아직 나가는 중이에요.',
            '같은 편지가 두 번 가지 않도록 다 나갈 때까지 기다려요. 길어도 5분이에요.',
            btn('다시 확인', { sm: 1, act: 'peHold' }),
          )
        : '',
      `<div class="btns pe-send">${btn(x.set.length ? `${x.who}에게 보내기` : '보내기', { kind: 'red', act: 'layer', v: 'peSend', off: c.db.peHold || !x.set.length })}<span class="meta">받을 사람을 한 번 더 확인하고 보내요.</span></div>`,
    ]
    const right = [
      `<div class="mail-see"><p class="meta">${first ? `${P[first].name} 님에게 이렇게 보여요` : '이렇게 보여요'}</p>${
        x.ch === 'both'
          ? peSeg(
              '미리 보기',
              [
                ['mail', '이메일'],
                ['app', '앱'],
              ],
              see,
              'peSee',
            )
          : ''
      }</div>`,
      pePost(c, x.k, x.n, first ? P[first].name : '받는 분', see === 'app'),
    ]
    return peDesk(c, 'notice', PE_ASKS[x.k](x), '', left, right)
  },
})
Object.assign(ACTS, {
  peKind: (c, v) => {
    c.db.peKind = v
    c.db.peAud = ''
  },
  peAud: (c, v) => {
    c.db.peAud = v
  },
  peCh: (c, v) => {
    c.db.peCh = v
  },
  peSee: (c, v) => {
    c.db.peSee = v
  },
  peTo: (c, v) => {
    const x = peNote(c),
      s = new Set(x.set)
    s.has(v) ? s.delete(v) : s.add(v)
    c.db.peTo = x.crew.filter((p) => s.has(p)).join(' ')
    c.db.peAud = 'pick'
  },
  peHold: (c) => {
    c.db.peHold = 0
    c.db.toast = '모두 나갔어요. 다시 보낼 수 있어요'
  },
  peAgain: (c, v) => {
    c.db.peAgain = +v
  },
  peMeet: (c, v) => {
    c.db.peMeet = +v
    c.db.peMeetT = `${c.time}+${v}`
    c.db.peKind = ''
    c.db.peAud = ''
    c.db.layer = null
  },
  pePost: (c) => {
    const x = peNote(c)
    if (x.k === 'ask') c.db[x.n === 9 ? 'askedAll' : 'asked'] = 1
    c.db.peNew = { k: x.k, n: x.n, to: x.set, ch: x.ch }
    c.db.peAgain = 0
    c.db.peStale = 0
    c.db.nextToast = `${x.who}에게 알렸어요`
    c.go('h-sent')
  },
})
LAYER.peSend = (c) => {
  const x = peNote(c),
    mail = peMails(c, x.k, x.set),
    off = x.set.length - mail,
    ask = x.k === 'ask'
  return dialog(
    `${x.who}에게 ${ask ? '물어볼까요?' : '보낼까요?'}`,
    [
      c.db.peStale
        ? alertLine(
            '받는 사람이 그사이 바뀌었어요.',
            '한봄 님이 정식 멤버가 되었어요. 명단을 새로 불러왔으니 한 번 더 봐 주세요.',
          )
        : '',
      `<div class="pe-crowd ${x.set.length < 4 ? 'few' : ''}" style="--n:${Math.max(x.set.length, 3)};--few:${x.set.length > 6 ? 4 : Math.max(x.set.length, 3)}">${x.set.map((p) => `<span class="pe-one-of"><span><img src="${ART[P[p].art]}" alt=""></span>${P[p].name}</span>`).join('')}</div>`,
      effects([
        [
          'letter',
          `“${peWords(x.k, x.n, peMeetOf(c, x.n))[0].replace('<br>', ' ')}”`,
          x.ch === 'app'
            ? '앱의 받은 알림에 놓여요.'
            : !mail
              ? x.ch === 'both'
                ? '앱에만 알려요. 이메일은 받지 않는 분이에요.'
                : '이메일을 받지 않는 분이라 나가는 편지가 없어요.'
              : x.set.length === 1
                ? x.ch === 'both'
                  ? '앱에 알리고, 이메일도 한 통 나가요.'
                  : '이메일 한 통이 나가요.'
                : `${x.ch === 'both' ? '앱에는 모두, 이메일은' : '이메일'} ${PE_N[mail]} 통이 나가요.${off ? ` ${PE_N[off]} 분은 이메일을 받지 않아요.` : ''}`,
        ],
        ['time', '지금 바로 나가요', '보낸 뒤에는 거둘 수 없어요.'],
      ]),
      x.before
        ? opt(`${x.before.replace('이미', '이미 한 번')}. 다시 보낼게요`, {
            sq: 1,
            on: c.db.peAgain,
            act: 'peAgain',
            v: c.db.peAgain ? 0 : 1,
          })
        : '',
    ],
    [
      btn('더 살펴볼게요', { act: 'close' }),
      btn('보내기', { kind: 'red', icon: 'letter', act: 'pePost', off: x.before && !c.db.peAgain }),
    ],
  )
}
LAYER.peMeets = (c) => {
  const cur = peNote(c).n,
    list = [...(peNine(c) ? [9] : []), 8, 7]
  return dialog(
    '어느 모임 이야기인가요?',
    `<div class="pe-pick">${list.map((n) => `<button type="button" aria-pressed="${n === cur}"${on({ act: 'peMeet', v: n })}>${cover(peMeetOf(c, n)[0], { w: 112, mw: 92, alt: '' })}<span class="t3">${PE_NTH[n]} 번째</span><span class="meta">${peShort(peMeetOf(c, n)[1])}</span></button>`).join('')}</div>`,
  )
}

/* 자동 알림: 회차 하나가 지나가는 동안 무엇이 저절로 나가고 무엇을 직접 보내나 */
const PE_AUTO = [
  ['open', '모임을 열 때', '저절로 나가는 편지는 없어요', 'ask'],
  ['day', '모임 하루 전', '멤버 모두에게, 앱과 이메일로', 'day'],
  ['draft', '피드백 초안이 다 되면', '초안을 맡긴 호스트에게만, 앱으로', 'draft'],
  ['send', '기록을 전달할 때', '저절로 나가는 편지는 없어요', 'feed'],
  ['review', '누군가 서평을 올리면', '쓴 사람을 뺀 멤버 모두에게, 앱으로', 'review'],
]
screen('h-auto', {
  role: 'host',
  tab: 'home',
  name: '자동 알림',
  path: '/app/host/notifications',
  times: ['prep', 'done', 'first'],
  states: [
    ['켜 두었을 때', 'prep'],
    ['꺼 두었을 때', 'prep', 'peEveOn=0'],
    ['설정을 읽지 못했을 때', 'prep', 'peAutoBad=read'],
    ['저장하지 못했을 때', 'prep', 'peAutoBad=save'],
    ['게스트에게 숨긴 모임일 때', 'prep', 'peHide=1'],
    ['첫 모임 전', 'first'],
  ],
  view(c) {
    const eveDay = c.time === 'prep' ? peMeetOf(c, 8)[3] : c.db.made ? peMeetOf(c, 9)[3] : '',
      whom = c.time === 'first' ? '멤버 모두에게' : `멤버 ${PE_N[peCrew(c).length]} 명 모두에게`
    const y = c.db.peEveOn !== 0,
      hid =
        y &&
        (c.db.peHide ||
          (c.time === 'prep' && c.db.hs8?.scope === 'member') ||
          (c.db.made && c.db.hs9?.scope === 'member')),
      bad = c.db.peAutoBad,
      cur = PE_AUTO.find((a) => a[0] === (c.db.peStop || 'day')),
      hand = ['open', 'send'].includes(cur[0]),
      appOnly = cur[0] === 'draft',
      n = 8
    const lost = bad === 'read',
      side = (a) =>
        a[0] === 'day'
          ? lost
            ? mark('off', '아직 몰라요')
            : sw(y, { act: 'peEveOn', label: '모임 하루 전 알림' })
          : ['open', 'send'].includes(a[0])
            ? a[0] === 'open'
              ? hid
                ? mark('off', '직접 보내요')
                : link('직접 알리기', { go: 'h-notice' })
              : c.time === 'first'
                ? mark('off', '직접 보내요')
                : link('전달 화면으로', { go: 'h-send' })
            : mark('lock', '늘 나가요')
    const left = [
      bad === 'save'
        ? alertLine(
            '바꾼 것을 저장하지 못했어요.',
            '지금은 켜져 있는 그대로예요.',
            btn('다시 끄기', { sm: 1, act: 'peAutoFix' }),
          )
        : '',
      `<ol class="pe-way">${PE_AUTO.map((a) => `<li class="${['open', 'send'].includes(a[0]) ? 'hand' : ''} ${a[0] === 'day' && !y ? 'mute' : ''} ${a === cur ? 'on' : ''}"><span class="pe-post" style="background:var(--c-${(PE_WORDS_ART[a[3]] || PE_KIND[a[3]]).c})" aria-hidden="true"><img src="${ART[(PE_WORDS_ART[a[3]] || PE_KIND[a[3]]).art]}" alt=""></span><button type="button" class="pe-stop" aria-pressed="${a === cur}"${on({ act: 'peStop', v: a[0] })}><span class="t3">${a[1]}</span><span class="meta">${a[0] === 'day' && !y ? '이 알림은 쉬고 있어요' : a[2]}</span></button><span class="pe-side">${side(a)}</span></li>`).join('')}</ol>`,
    ]
    const off = cur[0] === 'day' && (!y || hid)
    return peDesk(
      c,
      'auto',
      lost
        ? `하루 전 알림을<br>${u('확인하지 못했어요.')}`
        : hid
          ? `이번 모임에는<br>${u('나가지 않아요.')}`
          : y
            ? `모임 ${u('하루 전에')}<br>한 번 더 알려요.`
            : `하루 전 알림을<br>${u('꺼 두었어요.')}`,
      lost
        ? '켜져 있는지 읽지 못했어요. 다시 불러오면 켜고 끌 수 있어요.'
        : hid
          ? '켜져 있지만, 게스트에게 숨긴 모임이라 하루 전 알림도 쉬어요.'
          : y
            ? `${eveDay ? `${eveDay}에 ` : ''}${whom} 나가요. 이메일은 저마다 켜 둔 사람만 받아요.`
            : `모임 날짜는 직접 알려야 해요. ${eveDay ? `${eveDay}이 되기 전에 켜면 이번 모임부터 나가요.` : '켜면 다음 모임부터 나가요.'}`,
      left,
      [
        `<div class="mail-see"><p class="meta">${off ? (hid ? '이번에는 나가지 않아요' : '꺼 두어서 나가지 않아요') : hand ? '직접 보내면 이렇게 보여요' : '이렇게 보여요'}</p>${
          appOnly
            ? ''
            : peSeg(
                '미리 보기',
                [
                  ['mail', '이메일'],
                  ['app', '앱'],
                ],
                c.db.peSee || 'mail',
                'peSee',
              )
        }</div>`,
        `<div class="${off ? 'asleep' : ''}">${pePost(c, cur[3], cur[0] === 'open' ? 8 : n, cur[0] === 'draft' ? '김서우' : '안도윤', appOnly || c.db.peSee === 'app')}</div>`,
      ],
      lost
        ? { acts: [btn('다시 불러오기', { kind: 'red', act: 'peAutoFix' })] }
        : hid
          ? {
              acts: [
                btn('직접 알리기', { icon: 'letter', act: 'peByHand' }),
                link('게스트에게 보이기', { go: 'h-info' }),
              ],
            }
          : {},
    )
  },
})
Object.assign(ACTS, {
  peByHand: (c) => {
    c.db.peKind = 'eve'
    c.go('h-notice')
  },
  peEveOn: (c, v) => {
    c.db.peEveOn = +v
    c.db.peStop = 'day'
    c.db.peAutoBad = ''
  },
  peStop: (c, v) => {
    c.db.peStop = v
  },
  peAutoFix: (c) => {
    if (c.db.peAutoBad === 'save') {
      c.db.peEveOn = 0
      c.db.toast = '하루 전 알림을 껐어요'
    }
    c.db.peAutoBad = ''
  },
})

/* 보낸 편지: 날짜 순서로 쌓이고, 나가지 않은 것이 있으면 그것부터 말한다 */
const PE_FIVE = ['seowoo', 'doyun', 'yujin', 'haneul', 'yunseo']
const PE_OUT = {
  prep: [
    ['a1', '12월 15일 화요일', '저녁 7시', 'eve', 8, CAST],
    ['a2', '12월 1일 화요일', '저녁 8시 반', 'next', 8, CAST],
    ['a4', '5월 17일 일요일', '오전 11시', 'feed', 7, CAST],
    ['a3', '5월 13일 수요일', '', 'day', 7, CAST],
  ],
  done: [
    ['b1', '1월 3일 일요일', '오전 10시', 'feed', 8, PE_FIVE],
    ['b2', '12월 29일 화요일', '', 'day', 8, CAST],
    ['b3', '12월 22일 화요일', '저녁 7시', 'ask', 8, ['suhyun']],
    ['a1', '12월 15일 화요일', '저녁 7시', 'eve', 8, CAST],
  ],
}
PE_OUT.day = PE_OUT.after = PE_OUT.record = [...PE_OUT.done.slice(1), PE_OUT.prep[1]]
const peOuts = (c) => {
  const x = c.db.peNew,
    late = c.time === 'done' && !c.db.quiet ? c.db.sbad : ''
  return [
    ...(x ? [['new', '오늘', '방금', x.k, x.n, x.to, x.ch]] : []),
    ...(PE_OUT[c.time] || []).filter((y) => !(y[0] === 'b1' && c.db.quiet)),
  ].map(([id, day, at, k, n, to, ch = 'both']) => ({
    id,
    day,
    at,
    k,
    n,
    to,
    ch,
    bad: id === 'b1' ? late || '' : id !== 'a2' ? '' : c.db.busy && !c.db.peFixed ? 'stop' : c.db.peOdd || '',
    p: id === 'b1' && late === 'stop' ? 'yujin' : 'yunseo',
  }))
}
const peKo = (n) => ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열', '열한', '열두'][n]
screen('h-sent', {
  role: 'host',
  tab: 'home',
  name: '보낸 편지',
  path: '/app/host/notifications',
  times: ['prep', 'done', 'first'],
  states: [
    ['모두 나갔어요', 'prep'],
    ['한 통이 나가지 않았어요', 'prep', 'busy=1'],
    ['다시 보내기 전에', 'prep', 'busy=1,layer=peFix'],
    ['다시 보내는 중', 'prep', 'peOdd=retry'],
    ['나갔는지 알 수 없어요', 'prep', 'peOdd=lost'],
    ['기록을 전달한 뒤', 'done'],
    ['편지가 멈췄어요', 'done', 'sbad=all'],
    ['아직 보낸 편지가 없어요', 'first'],
  ],
  view(c) {
    const list = peOuts(c),
      what = { next: '다음 책 소식', feed: '피드백 소식' }
    if (!list.length)
      return peBare(
        'sent',
        `아직 보낸 편지가<br>${u('없어요.')}`,
        '첫 모임을 열고 멤버에게 알리면 여기에 날짜순으로 쌓여요.',
      )
    const bad = list.find((x) => x.bad),
      cur = list.find((x) => x.id === c.db.peCur) || bad || list[0],
      who = bad ? P[bad.p].name : ''
    const say = (x) =>
      ({
        stop: mark('warn', '한 통이 나가지 않았어요'),
        retry: mark('wait', '한 통을 다시 보내는 중'),
        lost: mark('warn', '한 통은 알 수 없어요'),
        all: mark('warn', '아직 나가지 않았어요'),
      })[x.bad] || mark('done', '모두 나갔어요')
    const title = !bad
      ? c.db.peNew
        ? `${peTo(c.db.peNew.to)}에게<br>${u('방금 알렸어요.')}`
        : `보낸 편지가<br>${u('모두 나갔어요.')}`
      : {
          stop: `이메일 ${u('한 통이')}<br>나가지 않았어요.`,
          retry: `이메일 ${u('한 통을')}<br>다시 보내고 있어요.`,
          lost: `이메일 ${u('한 통은')}<br>나갔는지 알 수 없어요.`,
          all: `편지 ${u(`${peKo(bad.to.length)} 통이`)}<br>아직 나가지 않았어요.`,
        }[bad.bad]
    const lead = !bad
      ? ''
      : {
          stop: `${who} 님에게 보낸 ${what[bad.k]}이에요.`,
          retry: `${who} 님의 메일함이 답하지 않아 저절로 다시 보내요. 다음 시도는 저녁 8시 10분이에요.`,
          lost: `${who} 님에게 두 번 갈 수 있어서 다시 보내지 않아요. 직접 물어보는 게 좋아요.`,
          all: '멤버는 이미 기록을 읽을 수 있어요. 편지만 다시 보내면 돼요.',
        }[bad.bad]
    const left = list
      .map((x) => {
        const k = PE_WORDS_ART[x.k] || PE_KIND[x.k]
        return `<button type="button" class="pe-sent ${x === cur ? 'on' : ''}" aria-pressed="${x === cur}"${on({ act: 'peCur', v: x.id })}><span class="pe-post" style="background:var(--c-${k.c})" aria-hidden="true"><img src="${ART[k.art]}" alt=""></span><span class="grow"><span class="t3">${peWords(x.k, x.n, peMeetOf(c, x.n))[0].replace('<br>', ' ')}</span><span class="meta">${x.day}${x.at ? ` ${x.at}` : ''}, ${x.k === 'day' ? '저절로 나갔어요' : `${peTo(x.to)}에게`}</span></span>${say(x)}</button>`
      })
      .join('')
    const n = peMails(c, cur.k, cur.to),
      off = cur.to.length - n,
      nm = P[cur.p].name
    const got =
      cur.bad === 'all'
        ? `${peTo(cur.to)}이 받을 편지예요.`
        : cur.bad
          ? `앱에는 ${peTo(cur.to)} 모두에게 알렸어요.`
          : cur.ch === 'app'
            ? `앱에 ${peTo(cur.to)}에게 알렸어요.`
            : cur.ch === 'mail'
              ? `이메일 ${peKo(n)} 통이 나갔어요.`
              : off
                ? `앱에는 모두 알렸고, 이메일은 ${peKo(n)} 통이 나갔어요. ${PE_N[off]} 분은 이메일을 받지 않아요.`
                : `앱과 이메일로 ${peTo(cur.to)}에게 알렸어요.`
    return peDesk(
      c,
      'sent',
      title,
      lead,
      `<div class="pe-sents">${left}</div>`,
      [
        `<div class="mail-see"><p class="meta">이렇게 보냈어요</p></div>`,
        pePost(c, cur.k, cur.n, cur.bad && cur.bad !== 'all' ? nm : P[peReader(cur.to)].name, 0),
        `<div class="pe-got">${table(cur.to, { f: 58, mf: cur.to.length > 5 ? 42 : 50, on: cur.bad && cur.bad !== 'all' ? cur.p : '' })}<p class="body">${got}</p></div>`,
      ],
      {
        acts: ['stop', 'all'].includes(bad?.bad)
          ? [
              btn(`${bad.bad === 'all' ? peTo(bad.to) : `${who} 님`}에게 다시 보내기`, {
                kind: 'red',
                icon: 'letter',
                act: 'layer',
                v: 'peFix',
              }),
            ]
          : '',
      },
    )
  },
})
const peBad = (c) => peOuts(c).find((x) => x.bad) || peOuts(c)[0]
Object.assign(ACTS, {
  peCur: (c, v) => {
    c.db.peCur = v
  },
  peFixNow: (c) => {
    const x = peBad(c),
      to = x.bad === 'all' ? peTo(x.to) : `${P[x.p].name} 님`
    if (x.id === 'b1') c.db.sbad = ''
    else c.db.peFixed = 1
    c.db.layer = null
    c.db.toast = `${to}에게 다시 보냈어요`
  },
})
LAYER.peFix = (c) => {
  const x = peBad(c),
    all = x.bad === 'all'
  return dialog(
    all ? `${peTo(x.to)}에게<br>편지를 다시 보낼까요?` : `${P[x.p].name} 님에게<br>이메일을 다시 보낼까요?`,
    effects(
      all
        ? [['letter', '아직 나가지 않은 편지라 두 번 가지 않아요', '앱과 이메일로 함께 나가요.']]
        : [
            ['letter', '같은 편지가 한 통 나가요', '앱 알림은 다시 가지 않아요.'],
            ['person', '메일 주소가 맞는지 먼저 봐 주세요', P[x.p].mail],
          ],
    ),
    [btn('나중에', { act: 'close' }), btn('다시 보내기', { kind: 'red', act: 'peFixNow' })],
  )
}
