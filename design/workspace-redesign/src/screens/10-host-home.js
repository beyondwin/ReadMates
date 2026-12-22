// 모임 운영: 지금 할 일 하나, 사람, 질문. 회차 단계에 따라 문장과 단추가 바뀐다.
/* 이번 모임 명단: 뺀 사람과 쉬는 사람은 앉히지 않고, 이번부터 함께하기로 한 사람은 앉힌다 */
const hoCrew = (c) =>
  [...CAST, ...(c.db.joined === 'now' ? ['peBom'] : [])].filter(
    (p) => ![c.db.peGone, c.db.peRest, c.db.peOut].includes(p),
  )
const groups = (c) => {
  const r = rsvps(c),
    of = (k) => hoCrew(c).filter((p) => (r[p] || '') === k)
  return [
    ['온대요', of('go')],
    ['고민 중', of('maybe')],
    ['답이 없어요', of(''), 1],
    ['못 와요', of('no')],
  ].filter((g) => g[1].length)
}
const names = (ps) => ps.map((p) => P[p].name + ' 님').join(', ')
const NUMK = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열']
/* 사람이 많은 클럽에서는 초상을 줄이고 줄을 바꾼다 */
const people = (g, n = g.reduce((k, x) => k + x[1].length, 0), f = n > 8 ? 80 : n > 6 ? 96 : 112) =>
  `<div class="groups">${g.map(([l, ps, w], x) => `<div class="group"><h3><b>${l}</b> <span class="num">${ps.length}</span></h3>${table(ps, { f, mf: ps.length > 5 ? 42 : ps.length > 4 ? 53 : 66, away: x > 0 || w, wait: w })}</div>`).join('')}</div>`
const meetAt = (b, x, o = {}) =>
  `<aside class="meet">${cover(b, { w: o.w || 212, mw: 104, tilt: 1 })}<div><p class="t3">${o.n || '여덟 번째 모임'}</p><p class="t2" style="margin-top:4px">${esc(x.t)}</p><dl class="when"><div><dt>언제</dt><dd>${x.day}<br>${x.from}–${x.to.replace(/^\S+ /, '')}</dd></div><div><dt>어디서</dt><dd>${x.spot}</dd></div></dl></div></aside>`
const joinRow = (c) =>
  row({
    lead: av('bom', 48, 44),
    t: '한봄 님이 오늘 들어왔어요',
    s: c.db.joined
      ? c.db.joined === 'now'
        ? '이번 모임부터 함께해요'
        : '아홉 번째 모임부터 함께해요'
      : '이번 모임부터 함께할까요?',
    end: c.db.joined
      ? mark('done', '정했어요')
      : `<span class="btns two-way">${btn('이번부터', { sm: 1, act: 'join', v: 'now' })}${btn('다음부터', { sm: 1, act: 'join', v: 'next' })}</span>`,
  })
/* 화상 모임 링크 한 줄: 비어 있으면 넣을 곳으로, 들어 있으면 멤버에게 어떻게 보이는지 */
const linkRow = (x) =>
  !x.on
    ? row({ t: '만나는 곳', s: x.spot, end: '고치기', go: 'h-info' })
    : x.link
      ? row({
          t: '화상 모임 링크를 넣었어요',
          s: '멤버 화면에 들어가기 단추가 보여요',
          end: mark('done', '준비됨'),
          go: 'h-info',
        })
      : row({
          t: '화상 모임 링크가 비어 있어요',
          s: '넣으면 멤버 화면에 들어가기 단추가 생겨요',
          end: mark('warn', '넣기'),
          go: 'h-info',
        })
const putLink = () => btn('화상 모임 링크 넣기', { kind: 'red', icon: 'video', go: 'h-info' })
const openVideo = () => btn('화상 모임 열기', { icon: 'video', act: 'toast', v: '화상 모임을 새 창으로 열었어요' })

/* 회차가 와 있는 곳. 같은 날이라도 마감, 승인, 전달에 따라 달라진다 */
const HH = {
  gone: () => ({
    step: 'open',
    say: `지금은 열린<br>${u('모임이 없어요.')}`,
    sub: '새 모임을 만들거나, 투표를 열어 다음 책부터 함께 고를 수 있어요.',
    art: 'catsleep',
    acts: [
      btn('새 모임 만들기', { kind: 'red', icon: 'plus', go: 'h-new' }),
      link('투표로 책 고르기', { go: 'h-poll' }),
    ],
    body: [],
  }),
  prep: (c) => {
    const x = mtMeet(c),
      v = hsVal(c),
      g = (k) => groups(c).find((y) => y[0] === k)?.[1] || [],
      go = g('온대요'),
      hold = g('고민 중'),
      wait = g('답이 없어요'),
      no = g('못 와요'),
      who = wait.length === 1 ? `${P[wait[0]].name} 님` : `${NUMK[wait.length]} 분`
    const quiet = hoCrew(c).filter((p) => !mtQs(c).some((q) => q.p === p)),
      left = Math.round((new Date(v.y, v.m - 1, v.d - 1) - new Date(2026, 11, 22)) / 864e5)
    return {
      step: 'prep',
      meet: meetAt('fish', x),
      say: !wait.length
        ? `${u(`${NUMK[go.length]} 분이`)}<br>온다고 했어요.`
        : c.db.asked
          ? `${u(who)}의 답을<br>기다리고 있어요.`
          : `${u(who)}의 답만<br>남았어요.`,
      sub: `${NUMK[go.length]} 분이 온다고 했${hold.length ? `고, ${names(hold)}은 아직 고민 중이에요.` : no.length ? `고, ${names(no)}은 이번에 쉬어요.` : '어요.'}`,
      acts:
        wait.length && !c.db.asked
          ? [
              btn(`${who}에게 다시 묻기`, { kind: 'red', icon: 'letter', act: 'hoAsk' }),
              link('모임 정보 고치기', { go: 'h-info' }),
            ]
          : [
              x.on && !x.link ? putLink() : btn('모임 정보 보기', { go: 'h-info' }),
              wait.length ? mark('done', `${who}에게 다시 물었어요`) : '',
            ],
      body: [
        sec('누가 오나요', people(groups(c))),
        `<div class="cols">${sec(
          `들어온 질문 <span class="num soft">${mtQs(c).length}</span>`,
          mtQs(c)
            .filter((q) => hoCrew(c).includes(q.p))
            .slice(0, 3)
            .map((q) => slip(q)),
          { cls: 'rows-in', end: link('모두 읽기', { go: 'm-questions' }) },
        )}${sec(
          '모임 전에 챙길 것',
          rows(
            c.db.busy ? joinRow(c) : '',
            c.db.busy && !c.db.peFixed
              ? row({
                  t: '이메일 한 통이 나가지 않았어요',
                  s: '송윤서 님에게 보낸 다음 책 소식',
                  end: mark('warn', '확인'),
                  go: 'h-sent',
                })
              : '',
            linkRow(x),
            row({
              t: `질문은 ${x.due}일까지 받아요`,
              s: quiet.length ? `아직 안 쓴 사람: ${quiet.map((p) => P[p].name).join(', ')}` : '모두 한 개 이상 썼어요',
              end: mark('wait', `${left}일 남음`),
            }),
            c.db.busy && !c.db.zidaeOk
              ? row({
                  t: '다섯 번째 기록에 고치던 초안이 있어요',
                  s: '멤버에게는 아직 이전 기록이 보여요',
                  end: '이어서 고치기',
                  act: 'hs-fix',
                  v: 'zidae',
                })
              : row({
                  t: '하루 전에 한 번 더 알려요',
                  s:
                    c.db.peEveOn === 0
                      ? '꺼 두어서 이번에는 나가지 않아요'
                      : `${x.due}일에 앱과 이메일로 자동으로 나가요`,
                  end: c.db.peEveOn === 0 ? mark('off', '꺼 둠') : mark('done', '켜짐'),
                  go: 'h-auto',
                }),
          ),
        )}</div>`,
        c.db.pollOn
          ? nextBook('아홉 번째 책을 투표로 고르고 있어요.', btn('투표 보기', { sm: 1, go: 'h-poll' }))
          : nextBook('아홉 번째 책을 아직 정하지 않았어요.', btn('투표 열기', { sm: 1, go: 'h-poll' })),
      ],
    }
  },
  day: (c) => {
    const r = roundOf(c),
      x = mtMeet(c),
      list = mtQs(c),
      now = list[c.db.rk || 0],
      n = HS_CNT[list.length]
    return {
      step: r === 'over' ? 'close' : 'meet',
      meet: meetAt('fish', x),
      say:
        r === 'live'
          ? `지금 ${u('질문을 나누는')}<br>중이에요.`
          : r === 'over'
            ? `오늘 모임,<br>${u('누가 왔나요?')}`
            : `오늘 ${u(x.from)}에<br>만나요.`,
      sub:
        r === 'live'
          ? `${P[now.p].name} 님의 질문을 이야기하고 있어요.`
          : r === 'over'
            ? '기억날 때 출석을 확인해 두세요. 마감은 내일 해도 돼요.'
            : `질문 ${n} 개가 모였어요. 하나씩 넘기면 멤버 화면도 함께 바뀌어요.`,
      acts:
        r === 'live'
          ? [btn('진행 화면으로', { kind: 'red', next: 1, go: 'h-round' }), x.on ? openVideo() : '']
          : r === 'over'
            ? [btn('출석 확인하기', { kind: 'red', next: 1, go: 'h-attend' })]
            : [btn('질문으로 진행하기', { kind: 'red', next: 1, go: 'h-round' }), x.on ? openVideo() : ''],
      body: [
        sec('누가 오나요', people(groups(c)), r === 'over' ? {} : { end: link('출석 확인', { go: 'h-attend' }) }),
        r === 'over'
          ? ''
          : `<div class="cols">${sec(
              r === 'live' ? '다음 질문' : '먼저 나눌 질문',
              list
                .slice(r === 'live' ? +c.db.rk + 1 : 0)
                .slice(0, 3)
                .map((q) => slip(q))
                .join('') || '<p class="body" style="padding:18px 0">마지막 질문이에요.</p>',
              { cls: 'rows-in', end: link('순서 보기', { go: 'h-round' }) },
            )}${sec('챙길 것', rows(linkRow(x), row({ t: '녹음 안내', s: '원하지 않는 사람이 있는지 먼저 물어봐 주세요', end: mark('off', '음성만') })))}</div>`,
      ],
    }
  },
  after: (c) => ({
    step: 'close',
    say: `어제 모임,<br>${u('누가 왔나요?')}`,
    sub: '출석을 확인하고 마감하면 기록을 정리할 차례예요. 마감해도 아무것도 공개되지 않아요.',
    acts: [btn('출석 확인하고 마감', { kind: 'red', next: 1, go: 'h-attend' })],
    body: [sec('온다고 한 사람', people(groups(c)))],
  }),
  closed: (c) => {
    hsStamps(c)
    const came = hoCrew(c).filter((p) => c.db.came[p]),
      away = hoCrew(c).filter((p) => !c.db.came[p]),
      ing = c.db.gen === 'making'
    return {
      step: 'record',
      say: ing ? `기록 초안을<br>${u('쓰고 있어요.')}` : `모임을 마감했어요.<br>${u('이제 기록할 차례')}예요.`,
      sub: ing
        ? '1분쯤 걸려요. 다 쓰면 여기에서 바로 검토할 수 있어요.'
        : '녹음을 글로 옮긴 파일이 있으면 초안부터 받아 볼 수 있어요. 멤버에게는 전달하기 전까지 보이지 않아요.',
      acts: [
        ing
          ? btn('쓰는 중인 초안 보기', { next: 1, go: 'h-record' })
          : btn('기록 쓰기', { kind: 'red', next: 1, go: 'h-record' }),
        link('출석 고치기', { go: 'h-attend' }),
      ],
      body: [
        sec(
          '함께한 사람',
          people(
            [
              ['왔어요', came],
              ['오지 못했어요', away],
            ].filter((g) => g[1].length),
          ),
        ),
      ],
    }
  },
  record: (c) => {
    const l = hsLines(c),
      no = l.filter((x) => !x.t).map((x) => x.p),
      ok = c.db.approved,
      r = hsRec(c)
    return {
      step: ok ? 'send' : 'record',
      say: ok ? `기록이 모두<br>${u('준비됐어요.')}` : `피드백 초안이<br>${u('도착했어요.')}`,
      sub: ok
        ? '누가 읽을지 고르고 전하면 이번 모임이 끝나요.'
        : '다섯 사람의 말과 근거를 읽고, 고칠 곳을 고쳐 주세요.',
      acts: ok
        ? [btn('전달하러 가기', { kind: 'red', next: 1, go: 'h-send' }), link('기록 다시 보기', { go: 'h-record' })]
        : [
            btn('초안 검토하기', { kind: 'red', next: 1, go: 'h-review' }),
            link('요약과 한줄평 쓰기', { go: 'h-record' }),
          ],
      body: [
        sec(
          '이번 기록에 담길 것',
          rows(
            row({
              t: '요약',
              s: '그날 나눈 이야기',
              end: r.sum ? mark('done', '썼어요') : mark('wait', '비어 있어요'),
              go: 'h-record',
            }),
            row({
              t: '하이라이트',
              s: '기억에 남는 말',
              end: r.hi.length ? mark('done', `${HS_CNT[r.hi.length]} 문장`) : mark('wait', '비어 있어요'),
              go: 'h-record',
            }),
            row({
              t: '한줄평',
              s: no.length ? `${names(no)}은 아직이에요` : '온 사람이 모두 썼어요',
              end: mark(no.length ? 'wait' : 'done', `${HS_CNT[l.length - no.length]} 사람`),
              go: 'h-record',
            }),
            row({
              t: '피드백',
              s: '다섯 사람과 모임 전체',
              end: ok ? mark('done', '승인했어요') : mark('now', '검토할 차례'),
              go: 'h-review',
            }),
          ),
        ),
      ],
    }
  },
  done: (c) => {
    const n = next9(c),
      bad = c.db.sbad,
      quiet = c.db.quiet,
      reach = hsReachOf(c, 'fish')
    const [line, acts] = c.db.draft9
      ? [
          '아홉 번째 모임은 아직 초안이에요. 확인하고 열면 멤버에게 보여요.',
          [btn('초안 확인하기', { kind: 'red', next: 1, go: 'h-info' })],
        ]
      : c.db.picked
        ? [
            `아홉 번째 책은 《${esc(BOOK[n.b].t)}》\u2060${mtYeyo(BOOK[n.b].t)}. 날짜를 정하면 모임을 열 수 있어요.`,
            [btn('모임 만들기', { kind: 'red', next: 1, go: 'h-new' }), link('투표 결과 보기', { go: 'h-poll' })],
          ]
        : c.db.pollEnd
          ? [
              '투표가 끝났어요. 모인 표를 보고 아홉 번째 책을 정해 주세요.',
              [btn('책 정하기', { kind: 'red', next: 1, go: 'h-poll' })],
            ]
          : [
              `아홉 번째 책은 ${mtTill(c)} 투표해요.`,
              [
                btn('투표 보기', { kind: 'red', next: 1, go: 'h-poll' }),
                link('바로 책을 정해 모임 열기', { go: 'h-new' }),
              ],
            ]
    const b = {
      all: [
        `기록은 전했는데<br>${u('편지가 멈췄어요.')}`,
        '멤버는 이미 읽을 수 있어요. 편지만 다시 보내면 돼요.',
        '편지가 아직 나가지 않았어요',
        '함께한 다섯 분',
      ],
      stop: [
        `이메일 ${u('한&nbsp;통이')}<br>나가지 않았어요.`,
        '최유진 님에게 보낸 이메일이에요. 앱에는 알렸어요.',
        '이메일 한 통이 나가지 않았어요',
        '최유진 님',
      ],
      lost: [
        `한 통은 ${u('나갔는지')}<br>알 수 없어요.`,
        '송윤서 님에게 보낸 이메일이에요. 두 번 갈 수 있어서 다시 보내지 않아요.',
        '이메일 한 통은 나갔는지 알 수 없어요',
        '송윤서 님',
      ],
    }[bad]
    return {
      step: 'end',
      say: b ? b[0] : `여덟 번째 모임을<br>${u('잘 마쳤어요.')}`,
      sub: b ? b[1] : `${quiet ? '편지 없이 기록만 전했어요.' : '함께한 다섯 분에게 기록을 알렸어요.'} ${line}`,
      acts: b ? [btn('전달 화면에서 확인하기', { kind: 'red', next: 1, go: 'h-send' })] : acts,
      body: [
        sec(
          '기록이 닿은 곳',
          rows(
            b
              ? row({ t: b[2], s: b[3], end: mark('warn', '확인'), go: 'h-send' })
              : quiet
                ? row({
                    t: '편지는 보내지 않았어요',
                    s: '멤버가 앱에 들어오면 새 기록을 볼 수 있어요',
                    end: '편지 보내기',
                    act: 'hs-letter',
                    v: '1',
                  })
                : row({
                    t: '함께한 다섯 분에게 알렸어요',
                    s: '1월 3일 오전 10시, 앱과 이메일',
                    end: mark('done', '모두 나갔어요'),
                    go: 'h-sent',
                  }),
            row({
              t: {
                member: '정식 멤버가 읽을 수 있어요',
                guest: '게스트도 읽을 수 있어요',
                site: '누구나 읽을 수 있어요',
              }[reach],
              s: reach === 'member' ? '게스트와 공개 사이트에는 보이지 않아요' : '피드백은 정식 멤버만 읽어요',
              end: '바꾸기',
              act: 'hs-book',
              v: 'fish',
            }),
          ),
        ),
        b ? nextBook(line, acts[0].replace('btn red', 'btn')) : '',
      ],
    }
  },
  opened: (c) => {
    const n = next9(c),
      x = mtMeet(c, 1),
      solo = c.time === 'first',
      wait = c.db.peInvAdd
    return {
      ...(solo
        ? {
            step: 'prep',
            say: `첫 모임을<br>${u('열었어요.')}`,
            sub: c.db.rsvp9
              ? '안도윤 님이 답을 보냈어요. 함께 읽을 사람을 더 불러도 좋아요.'
              : wait
                ? `${wait.name} 님이 초대를 받아들이면 이 모임이 바로 보여요.`
                : '이제 함께 읽을 사람을 불러 볼까요? 초대를 받아들이면 이 모임이 바로 보여요.',
            acts: [
              btn(wait || c.db.rsvp9 ? '한 사람 더 초대하기' : '첫 사람 초대하기', {
                kind: wait ? '' : 'red',
                icon: 'letter',
                go: 'h-invite',
              }),
              wait ? mark('wait', `${wait.name} 님의 답을 기다려요`) : link('모임 정보 고치기', { go: 'h-info' }),
            ],
          }
        : {
            step: 'prep',
            say: c.db.askedAll ? `멤버의 답을<br>${u('기다리고 있어요.')}` : `아홉 번째 모임을<br>${u('열었어요.')}`,
            sub: c.db.askedAll
              ? '답이 오면 여기에서 바로 볼 수 있어요.'
              : '멤버 홈에는 바로 보여요. 알림은 아직 보내지 않았어요.',
            acts: c.db.askedAll
              ? [
                  x.on && !x.link ? putLink() : btn('모임 정보 보기', { go: 'h-info' }),
                  mark('done', '참석할 수 있는지 물었어요'),
                ]
              : [
                  btn('참석할 수 있는지 묻기', { kind: 'red', icon: 'letter', act: 'hoAsk' }),
                  link('모임 정보 고치기', { go: 'h-info' }),
                ],
          }),
      meet: meetAt(n.b, x, { n: `${solo ? '첫 번째' : '아홉 번째'} 모임` }),
      body: [
        sec(
          '누가 오나요',
          people(
            ((r) =>
              ((of) =>
                [
                  ['온대요', of('go')],
                  ['고민 중', of('maybe')],
                  ['답을 기다려요', of(''), 1],
                  ['못 와요', of('no')],
                ].filter((g) => g[1].length))((k) =>
                (solo ? ['seowoo', ...(c.db.rsvp9 ? ['doyun'] : [])] : CAST).filter((p) => (r[p] || '') === k),
              ))(rsvp9s(c)),
          ),
        ),
        `<div class="cols">${sec(`들어온 질문${c.db.mine9?.length ? ` <span class="num soft">${c.db.mine9.length}</span>` : ''}`, c.db.mine9?.length ? c.db.mine9.map((q) => slip({ p: 'doyun', ...q })) : empty('crowpen', '아직 질문이 없어요.', `${x.due}일까지 받아요. 멤버가 적으면 여기에 차례로 놓여요.`), { cls: c.db.mine9?.length ? 'rows-in' : '' })}${sec('모임 전에 챙길 것', rows(linkRow(x), row({ t: '하루 전에 한 번 더 알려요', s: c.db.peEveOn === 0 ? '꺼 두어서 이번에는 나가지 않아요' : `${x.due}일에 앱과 이메일로 자동으로 나가요`, end: c.db.peEveOn === 0 ? mark('off', '꺼 둠') : mark('done', '켜짐'), go: 'h-auto' })))}</div>`,
      ],
    }
  },
}
const hoAt = (c) =>
  c.time === 'done' || c.time === 'first'
    ? c.db.made
      ? 'opened'
      : c.time
    : c.db.hsGone
      ? 'gone'
      : c.time === 'after' && c.db.closed
        ? 'closed'
        : c.time
const nextBook = (t, a) => `<div class="next-book"><img src="${ART.catstack}" alt=""><p class="t3">${t}</p>${a}</div>`
screen('h-home', {
  role: 'host',
  tab: 'home',
  name: '모임 운영',
  path: '/app/host',
  times: ['prep', 'day', 'after', 'record', 'done', 'first'],
  states: [
    ['8일 전', 'prep'],
    ['다시 물어본 뒤', 'prep', 'asked=1'],
    ['챙길 일이 쌓였을 때', 'prep', 'busy=1'],
    ['모임 날', 'day'],
    ['모임 중', 'day', 'rk=2'],
    ['다음 날', 'after'],
    ['마감한 뒤', 'after', 'allcame=1,closed=1'],
    ['기록 정리', 'record'],
    ['검토를 마친 뒤', 'record', 'approved=1'],
    ['전달한 뒤', 'done'],
    ['편지가 멈췄을 때', 'done', 'sbad=all'],
    ['다음 책을 정한 뒤', 'done', 'picked=1'],
    ['새 모임을 연 뒤', 'done', 'made=1'],
    ['모임을 지운 뒤', 'prep', 'hsGone=1'],
    ['첫 모임 전', 'first'],
    ['첫 모임을 연 뒤', 'first', 'made=1,byhand=1,nt=아주 희미한 빛으로도,na=최은영'],
  ],
  view(c) {
    if (hoAt(c) === 'first')
      return `<div class="in"><section class="first"><div>${state(c.db.draft9 ? `첫 모임은<br>${u('아직 초안')}이에요.` : `첫 모임을<br>${u('열어 볼까요?')}`)}<p class="lead" style="margin-top:18px">${c.db.draft9 ? '책과 날짜를 확인하고 열면 초대를 받아들인 사람에게 보여요.' : '책과 날짜만 정하면 돼요. 아직 비워 둔 것은 나중에 채울 수 있어요.'}</p><div class="btns" style="margin-top:30px">${c.db.draft9 ? btn('초안 확인하기', { kind: 'red', next: 1, go: 'h-info' }) : btn('첫 모임 만들기', { kind: 'red', next: 1, go: 'h-new' })}${link('사람부터 초대하기', { go: 'h-invite' })}</div></div><img src="${ART.ensemble}" alt=""></section></div>`
    const s = HH[hoAt(c)](c)
    if (s.art) return `<div class="in">${onePage(s.art, s.say, s.sub, s.acts)}</div>`
    return `<div class="in">${rail(s.step)}<section class="hero"><div>${state(s.say)}<p class="lead">${s.sub}</p><div class="btns">${f1(s.acts)}</div></div>${s.meet || meetAt('fish', mtMeet(c))}</section>${f1(s.body)}</div>`
  },
})
/* 물어보기 전에 누구에게 어떻게 나가는지 한 번 보여 준다. 창은 모임 공지와 같은 것을 쓰고, 보낸 뒤에는 이 화면에 남아 다음 일을 잇는다 */
ACTS.hoAsk = (c) => {
  const n = c.time === 'done' ? 9 : 8
  if (n === 9 && !c.db.askedAll) c.db.asked = 0
  Object.assign(c.db, { peMeet: n, peKind: 'ask', peAud: '', peCh: 'both', peAgain: 0, layer: ['hoAsk'] })
}
LAYER.hoAsk = (c) => LAYER.peSend(c).replace('data-act="pePost"', 'data-act="hoAsked"')
ACTS.hoAsked = (c) => {
  const x = peNote(c)
  Object.assign(c.db, {
    asked: 1,
    peNew: { k: 'ask', n: x.n, to: x.set, ch: x.ch },
    layer: null,
    toast: `${x.who}에게 ${x.n === 9 ? '' : '다시 '}물었어요`,
  })
  if (x.n === 9) c.db.askedAll = 1
}
ACTS.join = (c, v) => {
  c.db.joined = v
  c.db.toast = v === 'now' ? '한봄 님은 이번 모임부터 함께해요' : '한봄 님은 다음 모임부터 함께해요'
}
