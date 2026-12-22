// 이번 모임: 왼쪽은 모임, 오른쪽은 나, 펼침면 아래는 모두의 말. 여섯 시점이 같은 틀을 쓴다.
const RSVP = RSVPL
const MTN = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열']
const MT_REC = '음성만 녹음해요. 원하지 않으면 언제든 말해 주세요.'
/* 이 멤버가 쓴 질문은 한 줄로 이어진 목록이다(최대 다섯). 호스트 화면이 읽는 q, qText도 함께 맞춘다 */
const MT_MORE = [
  { p: 'doyun', at: '31쪽', t: '아버지의 “너는 중요하지 않아”라는 말, 어떻게 들렸나요?' },
  { p: 'doyun', at: '118쪽', t: '질서가 무너졌을 때 가장 먼저 무엇을 하나요?' },
  { p: 'doyun', at: '233쪽', t: '이 책을 누구에게 건네고 싶어요?' },
]
const mtMine = (c) => {
  if (meVis(c) || meOut(c)) return []
  const had = c.db.mineQ?.map((q) => ({ p: c.db.me, ...q }))
  if (meNew(c)) return had || []
  const base = [Q[1], Q2[0]].map((q, k) =>
    k && c.db.qText ? { ...q, t: c.db.qText, at: c.db.qAt ? c.db.qAt + '쪽' : '' } : q,
  )
  if (c.time === 'prep') return had || [...base, ...MT_MORE].slice(0, c.db.q)
  return had ? (had.length < 2 && !c.db.qCut ? [...had, ...base.slice(had.length)] : had) : base
}
const mtKeep = (c, m) => {
  c.db.mineQ = m.map(({ t, at }) => ({ t, at }))
  c.db.q = Math.min(2, m.length)
  c.db.qText = m[1]?.t || ''
  c.db.qAt = (m[1]?.at || '').replace('쪽', '')
  if (c.time !== 'prep') c.db.qCut = 1
}
/* 새 모임이 열리면 같은 자리에서 아홉 번째 책을 읽고 쓴다. 여덟 번째의 글은 모임 기록에 그대로 있다 */
const mtNine = (c) => ['done', 'first'].includes(c.time) && !!c.db.made && !meVis(c) && !meOut(c)
const mtWr = (c) => (mtNine(c) ? (c.db.mine9 || []).map((q) => ({ p: c.db.me, ...q })) : mtMine(c))
const mtWrKeep = (c, m) => {
  if (mtNine(c)) c.db.mine9 = m.map(({ t, at }) => ({ t, at }))
  else mtKeep(c, m)
}
const mtReadNow = (c) => (mtNine(c) ? c.db.read9 || 0 : c.db.read)
const MT_PASS = [
  { at: '72쪽', t: '한 가지 이름으로 다 설명되지 않는 세계가 있다.' },
  { at: '118쪽', t: '질서는 우리가 붙인 말이었다.' },
]
const mtPass = (c) => (mtNine(c) ? c.db.pass9 || [] : [...(c.db.pass || []), ...(meNew(c) ? [] : MT_PASS)])
/* 호스트 화면과 같은 차례를 지키되, 내 질문은 내가 고친 글로 보인다 */
const mtQs = (c) => {
  const m = mtMine(c)
  if (c.db.me !== 'doyun') return [...qs(c), ...m]
  let k = 0
  return [
    ...qs(c).map((q) => (q.p === 'doyun' ? m[k++] || q : q)),
    ...m.slice(qs(c).filter((q) => q.p === 'doyun').length),
  ]
}
const mtOthers = (c) => qs(c).filter((q) => q.p !== c.db.me)

/* 모임의 사실: 호스트가 모임 정보에서 고친 책, 날짜, 장소, 링크를 그대로 따른다 */
const mtMeet = (c, nine) => {
  const x = (nine ? c.db.hs9 : c.db.hs8) || {},
    n = next9(c),
    b = BOOK[nine ? n.b : 'fish'],
    y = x.y || (nine ? 2027 : 2026),
    m = x.m || (nine ? 1 : 12),
    d = x.d || (nine ? n.d : 30),
    clock = (v, t) => (v == null ? t : hsClock(v))
  const from = clock(x.s, (nine && c.db.t1) || '저녁 8시'),
    to = clock(x.e, (nine && c.db.t2) || '밤 10시'),
    on = x.place ? x.place === 'on' : !nine || n.on
  return {
    t: x.book || b.t,
    a: x.by || b.a,
    d,
    due: new Date(y, m - 1, d - 1).getDate(),
    day: `${m}월 ${d}일 ${DAYNAME[new Date(y, m - 1, d).getDay()]}요일`,
    from,
    to,
    on,
    link: !!x.url || (!nine && (!!c.db.link || c.time !== 'prep')),
    code: x.code || '482 913',
    spot: on ? '온라인' : esc(x.spot || '장소를 정하는 중'),
  }
}
const MT_OPENED = '화상 모임을 새 창으로 열었어요'
const mtJoin = (c, kind) => mtMeet(c).on && btn('모임 들어가기', { kind, icon: 'video', act: 'toast', v: MT_OPENED })
const mtBlock = (title, end, body, o = {}) =>
  `<div class="prep ${o.cls || ''}"><h3><b>${title}</b>${end || ''}</h3>${f1(body)}</div>`
const mtOnly = `<span class="only">${i('lock')}나만 봐요</span>`
const mtInfo = (c, o = {}) =>
  `${o.slot ? '<span class="cover blank"></span>' : cover(o.b || 'fish', { w: 236, mw: 112 })}<div class="info"><p class="meta">${o.n || '여덟 번째 모임'}</p><h2 class="t1">${o.t || esc(mtMeet(c, o.b).t)}</h2>${o.slot ? '' : `<p class="meta by-a">${esc(mtMeet(c, o.b).a)}</p>`}<dl class="when">${o.facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></div>`
/* 온다고 한 사람은 선 위에 앉고, 고민 중이면 선 밖에, 답이 없으면 점선으로 */
const mtSeats = (c, o = {}) => {
  const r = rsvps(c),
    ps = meTop(c),
    of = (k) => ps.filter((p) => (r[p] || '') === k),
    f = ps.length > 6 ? 56 : 62
  const side = (k, l, w) =>
    of(k)
      .map((p) => face(p, { f, mf: 42, wait: w, label: `${P[p].name}<small>${l}</small>` }))
      .join('')
  const sat = `<div class="table">${of('go')
    .map((p) =>
      face(p, {
        f,
        mf: 42,
        label: P[p].name + (o.stamp ? (o.stamp(p) ? '<span class="stamp">출석</span>' : '<small>확인 전</small>') : ''),
      }),
    )
    .join('')}</div>`
  return `<div class="seats${ps.length > 6 ? ' many' : ''}">${of('go').length ? sat : ''}${side('maybe', '고민 중')}${side('', '답 없음', 1)}${side('no', o.stamp ? '불참' : '못 와요')}</div>`
}
const mtReadBlock = (c, o = {}) =>
  mtBlock(
    '읽기',
    `<span class="num">${mtReadNow(c)}%</span>`,
    [
      read(mtReadNow(c)),
      `<div class="btns">${link(mtReadNow(c) === 100 ? '읽은 곳 고치기' : o.label || '여기까지 읽었어요', { act: 'layer', v: 'progress', icon: 'bookmark' })}</div>`,
    ],
    { cls: 'reading' },
  )
const mtQBlock = (c, o = {}) => {
  const m = mtWr(c)
  return mtBlock('내 질문', `<span class="num">${m.length > 2 ? `${m.length}개` : `${m.length} / 2`}</span>`, [
    m.map(
      (q) =>
        `<button type="button" class="my-line"${on({ go: 'm-write' })}><span class="say">${esc(q.t)}</span><span class="meta">${q.at}</span></button>`,
    ),
    m.length < 2
      ? `<button type="button" class="my-line blank"${on({ go: 'm-write' })}><span class="say">${m.length ? '두 번째 질문' : '첫 번째 질문'}</span>${i('pen')}</button>${m.length ? '' : `<button type="button" class="my-line blank"${on({ go: 'm-write' })}><span class="say">두 번째 질문</span>${i('pen')}</button>`}`
      : '',
  ])
}
const mtPassBlock = (c, n = 1) => {
  const p = mtPass(c)
  return mtBlock('내 밑줄', mtOnly, [
    p.slice(0, n).map((x) => `<blockquote class="under">${esc(x.t)} <span class="meta">${x.at}</span></blockquote>`),
    `<div class="btns">${link('밑줄 남기기', { act: 'layer', v: 'passage', icon: 'plus' })}${p.length > n ? link(`${MTN[p.length] || p.length} 개 모두 보기`, { go: 'm-lines' }) : ''}</div>`,
  ])
}
/* 다음 책 자리에 놓을 말. 투표하는 동안, 끝난 뒤, 책을 정한 뒤, 모임이 열린 뒤가 이어진다 */
const mtNext = (c) => {
  const t = BOOK[next9(c).b].t,
    is = `아홉 번째 책은 《${esc(t)}》\u2060${mtYeyo(t)}.`,
    x = mtMeet(c, 1)
  return c.db.made
    ? [is, `${x.day} ${x.from}에 만나요`, '이번 모임으로', 'm-now']
    : c.db.picked
      ? [is, '모임이 열리면 참석할 수 있는지 알려 주세요', '투표 결과 보기', 'm-poll']
      : c.db.pollEnd
        ? ['투표가 끝났어요. 곧 책을 정해요.', '김서우 님이 모인 표를 보고 있어요', '투표 결과 보기', 'm-poll']
        : [
            '아홉 번째 책은 투표로 고르고 있어요.',
            `${+(c.db.peEndAt || '1.8').slice(2)}일 밤에 끝나요`,
            c.db.vote ? '투표 보기' : '책 고르기',
            'm-poll',
          ]
}
const mtNextRow = (c) => {
  const [t, s, l, go] = mtNext(c)
  return `<section class="mrh-next">${c.db.made || c.db.picked ? cover(next9(c).b, { w: 74, mw: 60, alt: '' }) : '<span class="mrh-slot"><b>9</b></span>'}<p><span class="t3">${t}</span><span class="meta">${s}</span></p>${link(l, { go })}</section>`
}
/* 투표 마감일은 호스트가 정한 날을 따른다 */
const mtTill = (c) => `${c.time === 'done' ? '' : '1월 '}${+(c.db.peEndAt || '1.8').slice(2)}일 밤까지`
const mtVoteBlock = (c) => {
  const v = c.db.vote
  return mtBlock(
    '다음 책',
    `<span class="num soft">${mtTill(c)}</span>`,
    `<button type="button" class="my-line${v ? ' kept' : ''}"${on({ go: 'm-poll' })}><span class="say">${v ? `${esc(BOOK[v].t)}에 한 표를 줬어요` : '함께 읽을 책을 골라 주세요'}</span>${i('next')}</button>`,
  )
}
const mtLineBlock = (c) =>
  mtBlock(
    '내 한줄평',
    '',
    c.db.line
      ? `<button type="button" class="my-line kept"${on({ go: 'm-line' })}><span class="say">${esc(c.db.line)}</span><span class="meta">고치기</span></button>`
      : `<button type="button" class="my-line blank"${on({ go: 'm-line' })}><span class="say">한 문장으로 남긴다면</span>${i('pen')}</button>`,
  )
const mtReviewBlock = (c) =>
  mtBlock(
    '내 서평',
    '<span class="only">게스트도 읽어요</span>',
    c.db.review
      ? `<button type="button" class="my-line kept"${on({ go: 'm-line' })}><span class="say wordy">${esc(c.db.review.split('\n')[0])}</span><span class="meta">고치기</span></button>`
      : `<button type="button" class="my-line blank"${on({ go: 'm-line' })}><span class="say">조금 더 길게 쓰고 싶다면</span>${i('pen')}</button>`,
  )
const mtFootQ = (c, t) => {
  const o = mtOthers(c)
  return sec(
    `${t} <span class="num soft">${o.length}</span>`,
    `<div class="qgrid">${o.map((q) => slip(q)).join('')}</div>`,
    { end: link('사람별로 모두 읽기', { go: 'm-questions' }) },
  )
}
const mtFootL = (c) => {
  const o = LINES
  return sec(
    `먼저 남긴 한줄평 <span class="num soft">${o.length}</span>`,
    `<div class="qgrid three">${o.map((q) => slip(q)).join('')}</div>`,
    { end: link('한줄평과 서평 모두 보기', { go: 'm-line' }) },
  )
}
const mtMail = (c) =>
  `<section class="came-letter">${letter({ to: `${P[c.db.me].name} 님께`, art: 'crowmail', c: 'clay', body: `<h2 class="t1">여덟 번째 모임의<br>피드백이 도착했어요.</h2><p class="body">나에게 남긴 말도 있어요.</p><div class="btns">${btn('피드백 읽기', { icon: 'letter', go: 'm-feedback' })}</div>` })}<button type="button" class="last-book"${on({ go: 'm-session' })}>${cover('fish', { w: 150, mw: 92, alt: '' })}<span><span class="meta">지난 모임</span><span class="t2">${BOOK.fish.t}</span><span class="link"><span>기록 읽기</span>${i('next')}</span></span></button></section>`
/* 언제, 어디서. 화상 모임 링크가 들어오면 그 자리에서 열 수 있다 */
const mtFacts = (x, wait = '') => [
  ['언제', `${x.day}<br>${x.from}–${x.to.replace(/^\S+ /, '')}`],
  [
    '어디서',
    x.spot +
      (!x.on
        ? ''
        : x.link
          ? link('모임 링크 열기', { icon: 'video', act: 'toast', v: MT_OPENED })
          : wait && `<span class="meta">${wait}</span>`),
  ],
]
const mtBefore = (c) => [
  ['언제', mtMeet(c).day],
  ['질문', `${MTN[mtQs(c).length] || mtQs(c).length} 개`],
]

const MT_NOW = {
  prep: (c) => {
    const x = mtMeet(c),
      n = mtMine(c).length,
      no = c.db.rsvp === 'no',
      ask = c.db.rsvp === ''
    return {
      ...(ask
        ? {
            ...(meNew(c)
              ? {
                  say: `정식 멤버가 되었어요.<br>${u(`${x.d}일에 오실 수 있나요?`)}`,
                  sub: '참석만 먼저 알려 주세요. 책과 질문은 천천히 준비해도 돼요.',
                }
              : { say: `${x.d}일 ${x.from.split(' ')[0]}에<br>${u('오실 수 있나요?')}` }),
            acts: [circle(RSVP, '', 'rsvp'), `<p class="meta">모임이 마감되기 전까지 바꿀 수 있어요</p>`],
            art: 'caller',
          }
        : no
          ? {
              say: `이번에는 못 만나네요.<br>${u('다음에 꼭 봐요.')}`,
              sub: '못 와도 질문과 기록은 모두 읽을 수 있어요.',
              acts: [btn('모두의 질문 읽기', { go: 'm-questions' })],
              art: 'catsleep',
            }
          : n >= 2
            ? {
                say:
                  c.db.rsvp === 'maybe'
                    ? `질문은 다 적었어요.<br>정해지면 ${u('알려 주세요.')}`
                    : `준비가 다 됐어요.<br>${u(`${x.d}일에 만나요.`)}`,
                acts: [btn('모두의 질문 읽기', { go: 'm-questions' })],
              }
            : {
                say: n ? `질문 ${u('하나만 더')}<br>적으면 준비 끝이에요.` : `질문 ${u('두 개')}를<br>적어 볼까요?`,
                acts: [
                  btn('질문 쓰기', { kind: 'red', icon: 'pen', go: 'm-write' }),
                  `<span class="meta">${x.due}일까지 적어 주세요</span>`,
                ],
              }),
      facts: mtFacts(x, '들어가는 단추가 이 화면에 생겨요'),
      come: ask ? ['누가 오나요', '', mtSeats(c)] : ['오시나요?', '', circle(RSVP, c.db.rsvp, 'rsvp') + mtSeats(c)],
      right: [mtReadBlock(c), mtQBlock(c), mtPassBlock(c), c.db.pollOn && mtVoteBlock(c)],
      foot: mtFootQ(c, '먼저 도착한 질문'),
    }
  },
  day: (c, x = mtMeet(c)) => ({
    ...(c.db.rsvp === 'no'
      ? {
          say: `오늘은 못 만나네요.<br>${u('다음에 꼭 봐요.')}`,
          sub: '못 와도 질문과 기록은 모두 읽을 수 있어요.',
          acts: [btn('모두의 질문 읽기', { go: 'm-questions' })],
          art: 'catsleep',
        }
      : c.db.roundOver
        ? {
            say: c.db.line
              ? `오늘의 한 문장을<br>${u('남겼어요.')}`
              : `오늘 나눈 이야기에서<br>${u('한 문장만')} 남겨 볼까요?`,
            acts: [
              c.db.line
                ? btn('남긴 글 보기', { go: 'm-line' })
                : btn('한줄평 쓰기', { kind: 'red', icon: 'pen', go: 'm-line' }),
              mtJoin(c),
            ],
            art: 'girlpen',
          }
        : roundOf(c) === 'live'
          ? {
              say: `지금 질문을<br>${u('나누고 있어요.')}`,
              acts: [btn('지금 질문 크게 보기', { kind: 'red', next: 1, go: 'm-round' }), mtJoin(c)],
              art: x.on ? 'online' : 'couple',
            }
          : {
              say: `오늘 ${x.from}에<br>${u('만나요.')}`,
              acts: x.on
                ? [mtJoin(c, 'red'), `<span class="key">입장 번호 <b class="num">${esc(x.code)}</b></span>`]
                : [btn('모두의 질문 읽기', { go: 'm-questions' })],
              art: x.on ? 'online' : 'couple',
            }),
    note: c.db.rsvp === 'no' ? '' : MT_REC,
    facts: [
      ['언제', `${x.day}<br>${x.to}까지`],
      ['어디서', x.spot],
    ],
    come:
      c.db.rsvp === 'no'
        ? ['오시나요?', '', circle(RSVPL, 'no', 'rsvp') + mtSeats(c)]
        : ['오늘 만나는 사람', link('사정이 생겼어요', { act: 'layer', v: 'rsvp', next: false }), mtSeats(c)],
    right: c.db.roundOver
      ? [mtLineBlock(c), mtQBlock(c), mtPassBlock(c, 2)]
      : [mtQBlock(c), mtPassBlock(c, 2), mtReadBlock(c)],
    foot: mtFootQ(c, '다른 사람의 질문'),
  }),
  after: (c) => ({
    ...(c.db.line
      ? {
          say: `한 문장을<br>${u('남겨 두었어요.')}`,
          acts: [btn(c.db.review ? '남긴 글 보기' : '서평도 써 보기', { go: 'm-line' })],
          art: 'catstack',
        }
      : {
          say: `책을 덮고 남은<br>${u('한 문장')}은 뭐예요?`,
          acts: [btn('한줄평 쓰기', { kind: 'red', icon: 'pen', go: 'm-line' })],
          art: 'girlpen',
        }),
    facts: mtBefore(c),
    come: [
      '함께한 사람',
      `<span class="only">출석은 김서우 님이 확인해요</span>`,
      mtSeats(c, { stamp: (p) => c.db.came[p] }),
    ],
    right: [mtLineBlock(c), mtReviewBlock(c), mtReadBlock(c, { label: '마저 읽었어요' })],
    foot: mtFootL(c),
  }),
  record: (c) => ({
    ...(c.db.line
      ? {
          say: `김서우 님이 기록을<br>${u('정리하고 있어요.')}`,
          sub: '기록과 피드백이 준비되면 여기에서 이어서 읽을 수 있어요.',
          acts: [btn('남긴 글 보기', { go: 'm-line' })],
          art: 'glasses',
        }
      : {
          say: `아직 ${u('한 문장')}<br>남길 수 있어요.`,
          sub: '김서우 님이 기록을 정리하는 동안에도 한줄평과 서평을 쓸 수 있어요.',
          acts: [btn('한줄평 쓰기', { kind: 'red', icon: 'pen', go: 'm-line' })],
          art: 'girlpen',
        }),
    facts: mtBefore(c),
    come: ['함께한 사람', '', mtSeats(c, { stamp: () => 1 })],
    right: [mtLineBlock(c), mtReviewBlock(c), mtReadBlock(c, { label: '마저 읽었어요' })],
    foot: mtFootL(c),
  }),
  done: (c) => {
    const v = c.db.pollEnd ? '' : c.db.vote,
      day = ['언제', '1월 27일 수요일쯤'],
      none = ['어디서', '아직 정하지 않았어요']
    if (c.db.picked) {
      const b = next9(c).b
      return {
        say: `아홉 번째 책은<br>${u(esc(BOOK[b].t))}${mtYeyo(BOOK[b].t)}.`,
        sub: '모임이 열리면 여기에서 질문을 쓸 수 있어요.',
        acts: [btn('투표 결과 보기', { go: 'm-poll' })],
        art: 'crowpen',
        b,
        n: '아홉 번째 모임',
        facts: [day, none],
        right: [
          mtBlock('읽기', '', '<p class="soon">먼저 읽기 시작해도 좋아요.</p>'),
          mtBlock(
            '내 질문',
            '<span class="num">두 개</span>',
            '<p class="soon">읽다가 멈춘 곳을 기억해 두세요. 모임이 열리면 적을 수 있어요.</p>',
          ),
        ],
        foot: mtMail(c),
      }
    }
    return {
      ...(c.db.pollEnd
        ? {
            say: `투표가 끝났어요.<br>${u('곧 책을 정해요.')}`,
            acts: [btn('투표 결과 보기', { go: 'm-poll' })],
            art: 'catsleep',
          }
        : v
          ? {
              say: `${u(mtTill(c))}<br>표를 모아요.`,
              sub: '투표가 끝나면 김서우 님이 읽을 책을 정해요.',
              acts: [btn('다른 책으로 바꾸기', { go: 'm-poll' })],
              art: 'catsleep',
            }
          : {
              say: `아홉 번째 책을<br>${u('고르고 있어요.')}`,
              acts: [
                btn('한 표 주기', { kind: 'red', next: 1, go: 'm-poll' }),
                `<span class="meta">${mtTill(c)}</span>`,
              ],
              art: 'loupe',
            }),
      slot: 1,
      n: '아홉 번째 모임',
      t: '아직 빈자리예요',
      facts: [day, none],
      right: [
        mtBlock(
          '후보로 모인 책',
          '',
          `<div class="cands">${mtPoll(c)
            .map(
              ({ b }) =>
                `<button type="button" class="${v === b ? 'my' : ''}"${on({ go: 'm-poll' })}>${cover(b, { w: 138, mw: 92, alt: '' })}<span class="nm">${BOOK[b].t}</span></button>`,
            )
            .join(
              '',
            )}</div>${v ? '<p class="meta" style="margin-top:14px">동그라미 친 책에 한 표를 줬어요. 누가 골랐는지는 아무에게도 보이지 않아요.</p>' : ''}`,
        ),
      ],
      foot: mtMail(c),
    }
  },
  opened: (c) => {
    const x = mtMeet(c, 1),
      a = c.db.rsvp9,
      w = mtWr(c).length,
      one = c.time === 'first',
      me = c.db.me,
      crew = one ? ['seowoo', me] : meCrew(c),
      r = rsvp9s(c),
      sit = crew.filter((p) => r[p] === 'go').sort((p, q) => (q === me) - (p === me))
    return {
      ...(a === 'no'
        ? {
            say: `이번에는 못 만나네요.<br>${u('다음에 꼭 봐요.')}`,
            acts: [one ? btn('홈으로', { go: 'm-home' }) : btn('지난 기록 읽기', { go: 'm-session' })],
            art: 'catsleep',
          }
        : a && w > 1
          ? {
              say:
                a === 'maybe'
                  ? `질문은 다 적었어요.<br>정해지면 ${u('알려 주세요.')}`
                  : `준비가 다 됐어요.<br>${u(`${x.d}일에 만나요.`)}`,
              acts: [btn('내 질문 보기', { go: 'm-write' })],
            }
          : a
            ? {
                say: w
                  ? `질문 ${u('하나만 더')}<br>적으면 준비 끝이에요.`
                  : `읽다가 멈춘 곳에서<br>${u('질문 두 개')}를 골라요.`,
                acts: [
                  btn('질문 쓰기', { kind: 'red', icon: 'pen', go: 'm-write' }),
                  `<span class="meta">${x.due}일까지 적어 주세요</span>`,
                ],
                art: 'crowpen',
              }
            : {
                say: `${nth9(c)} 모임에<br>${u('오실 수 있나요?')}`,
                acts: [circle(RSVPL, '', 'rsvp9')],
                art: 'caller',
              }),
      b: next9(c).b,
      n: one ? '첫 번째 모임' : '아홉 번째 모임',
      facts: mtFacts(x),
      come: [
        a ? '오시나요?' : '누가 오나요',
        '',
        (a ? circle(RSVPL, a, 'rsvp9') : '') +
          `<div class="seats"><div class="table">${sit.map((p) => face(p, { f: 62, mf: 42 })).join('')}</div>${crew
            .filter((p) => r[p] !== 'go')
            .map((p) =>
              face(p, {
                f: 62,
                mf: 42,
                wait: !(p === me && a),
                label: `${P[p].name}<small>${p === me && a ? { maybe: '고민 중', no: '못 와요' }[a] : '답 없음'}</small>`,
              }),
            )
            .join('')}</div>`,
      ],
      right: [mtReadBlock(c), mtQBlock(c), mtPassBlock(c, 9)],
      foot: one ? '' : mtMail(c),
    }
  },
  idle: (c) => ({
    say: `지금은 열린<br>${u('모임이 없어요.')}`,
    sub: '다음 모임이 열리면 이 자리에 펼쳐져요.',
    acts: [btn('함께 읽은 책 보기', { go: 'm-shelf' })],
    art: 'catsleep',
    slot: 1,
    n: '다음 모임',
    t: '아직 빈자리예요',
    facts: [['언제', '아직 정하지 않았어요']],
    right: [
      mtBlock(
        '그동안 다시 읽을 것',
        '',
        [
          ['지난 모임에서 남은 말', 'm-notes'],
          ['내가 쓴 글', 'm-writings'],
          ['내 밑줄', 'm-lines'],
        ].map(
          ([t, go]) =>
            `<button type="button" class="my-line"${on({ go })}><span class="say">${t}</span>${i('next')}</button>`,
        ),
      ),
    ],
    foot: c.time === 'done' ? mtMail(c) : '',
  }),
  first: () => ({
    say: `첫 책을<br>${u('기다리고 있어요.')}`,
    sub: '김서우 님이 책과 날짜를 정하면 이 자리에 펼쳐져요. 소식은 이메일로도 받을 수 있어요.',
    acts: [btn('이메일로도 받기', { icon: 'letter', go: 'm-notify' })],
    art: 'catsleep',
    slot: 1,
    n: '첫 번째 모임',
    t: '아직 빈자리예요',
    facts: [
      ['언제', '정하는 중'],
      ['어디서', '정하는 중'],
    ],
    right: [
      mtBlock('읽기', '', '<p class="soon">읽은 곳에 책갈피를 꽂아 둬요.</p>'),
      mtBlock('내 질문', '<span class="num">두 개</span>', '<p class="soon">모임에서 함께 이야기할 질문을 적어요.</p>'),
      mtBlock('내 밑줄', mtOnly, '<p class="soon">다시 펼칠 문장을 적어 둬요.</p>'),
    ],
  }),
  out: (c) => ({
    ...(meNew(c)
      ? {
          say: `아홉 번째 모임부터<br>${u('함께해요.')}`,
          sub: '정식 멤버가 되었어요. 이번 모임은 질문을 먼저 읽으며 지켜봐 주세요.',
        }
      : {
          say: `이번 모임은<br>${u('읽기만')} 할 수 있어요.`,
          sub: '아직 참여하는 사람 명단에 없어요. 함께하고 싶으면 김서우 님에게 말해 주세요.',
        }),
    acts: [btn('모두의 질문 읽기', { go: 'm-questions' })],
    art: 'loupe',
    facts: mtFacts({ ...mtMeet(c), link: 0 }),
    come: ['누가 오나요', '', mtSeats(c)],
    right: [
      mtBlock(
        '먼저 도착한 질문',
        `<span class="num">${mtOthers(c).length}</span>`,
        mtOthers(c)
          .slice(0, 5)
          .map((q) => slip(q, { f: 48 })),
        { cls: 'read-in' },
      ),
    ],
  }),
  view: (c) => ({
    say: `둘러보는 동안에도<br>${u('함께 읽을 수 있어요.')}`,
    sub: '김서우 님이 승인하면 참석 의사를 알리고 질문도 쓸 수 있어요.',
    acts: [btn('모두의 질문 읽기', { go: 'm-questions' }), mark('wait', '승인을 기다리고 있어요')],
    art: 'loupe',
    facts: mtFacts({ ...mtMeet(c), link: 0 }),
    come: ['누가 오나요', '', mtSeats(c)],
    right: [
      mtBlock(
        '먼저 도착한 질문',
        `<span class="num">${mtOthers(c).length}</span>`,
        mtOthers(c)
          .slice(0, 5)
          .map((q) => slip(q, { f: 48 })),
        { cls: 'read-in' },
      ),
    ],
  }),
}
const mtLead = (s) =>
  leadIn({
    ...s,
    big: 1,
    art: s.art || 'crowpen',
    cls: s.art === 'online' ? 'tall' : '',
    book: '',
    more: s.note ? `<p class="rec">${s.note}</p>` : '',
  })
screen('m-now', {
  role: 'member',
  tab: 'now',
  name: '이번 모임',
  path: '/app/session/current',
  times: ['prep', 'day', 'after', 'record', 'done', 'first'],
  states: [
    ['8일 전', 'prep'],
    ['아직 답하지 않았을 때', 'prep', 'rsvp='],
    ['막 들어온 멤버', 'prep', 'me=bom,joined=now,rsvp=,q=0,read=0'],
    ['준비를 마쳤을 때', 'prep', 'q=2'],
    ['못 온다고 했을 때', 'prep', 'rsvp=no'],
    ['모임 링크가 들어왔을 때', 'prep', 'link=1'],
    ['모임 날', 'day'],
    ['질문을 나누는 중', 'day', 'rk=2'],
    ['다음 날', 'after'],
    ['기록을 정리하는 동안', 'record'],
    ['다음 책을 고를 때', 'done'],
    ['다음 책이 정해졌을 때', 'done', 'picked=1'],
    ['새 모임이 열렸을 때', 'done', 'made=1'],
    ['새 모임에 온다고 한 뒤', 'done', 'made=1,rsvp9=go'],
    ['다음 책 투표도 열렸을 때', 'prep', 'pollOn=1'],
    ['열린 모임도 투표도 없을 때', 'done', 'idle=1'],
    ['첫 모임 전', 'first'],
    ['첫 모임이 열렸을 때', 'first', 'made=1,byhand=1,nt=아주 희미한 빛으로도,na=최은영'],
    ['명단에 없는 멤버', 'prep', 'out=1'],
    ['다음 모임부터 함께할 때', 'prep', 'me=bom,joined=next,q=0,read=0'],
    ['둘러보기 멤버', 'prep', 'me=bom'],
    ['불러오지 못했을 때', 'prep', 'down=1'],
  ],
  view(c) {
    if (c.db.down)
      return `<div class="in">${onePage('loupe', `이번 모임을<br>${u('불러오지 못했어요.')}`, '인터넷 연결을 확인하고 다시 불러와 주세요. 적어 둔 글은 그대로 있어요.', btn('다시 불러오기', { kind: 'red', act: 'mtUp' }))}</div>`
    const s =
      MT_NOW[c.db.hsGone || c.db.idle ? 'idle' : meVis(c) ? 'view' : meOut(c) ? 'out' : mtNine(c) ? 'opened' : c.time](
        c,
      )
    return `<div class="in">${mtLead(s)}<section class="spread"><div class="page-l">${mtInfo(c, s)}${s.come ? `<div class="come"><h3><b>${s.come[0]}</b>${s.come[1]}</h3>${s.come[2]}</div>` : ''}</div><div class="page-r">${f1(s.right)}</div></section>${s.foot || ''}</div>`
  },
})
ACTS.rsvp = (c, v) => {
  const was = c.db.rsvp
  c.db.rsvp = v
  c.db.layer = null
  if (was !== v && c.id !== 'm-home')
    c.db.toast = { go: '참석한다고 알렸어요', maybe: '아직 모른다고 알렸어요', no: '못 온다고 알렸어요' }[v]
}
ACTS.mtUp = (c) => {
  c.db.down = 0
}
