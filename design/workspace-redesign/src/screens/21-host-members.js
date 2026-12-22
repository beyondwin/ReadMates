// 멤버: 함께 읽는 사람이 먹선 위에 앉아 있다. 기다리는 사람의 편지가 있으면 그것부터.
const peSeat = (p) =>
  `<button type="button" class="pe-seat"${on({ act: 'peOpen', v: p })}><span class="pe-pic"><img src="${ART[P[p].art]}" alt=""></span><span class="t3">${P[p].name}</span><span class="meta">${P[p].host ? '호스트' : P[p].since ? peSince(p) : '오늘부터'}</span></button>`
const peSeats = (ps) => {
  const n = ps.length < 8 ? Math.max(ps.length, 6) : 6
  return `<div class="pe-seats" style="--n:${n}">${ps.map(peSeat).join('')}${'<span class="pe-seat pe-fill"></span>'.repeat((n - (ps.length % n)) % n)}</div>`
}
/* 말에 동그라미: 둘 중 하나를 고를 때 */
const peCircle = (label, list, cur, act) =>
  `<div class="circle" role="group" aria-label="${label}">${list.map(([k, l]) => `<button type="button" aria-pressed="${k === cur}"${on({ act, v: k })}>${l}</button>`).join('')}</div>`

const peAsk = (c) => {
  const next = c.db.peWhen === 'next'
  return letter({
    to: '김서우 님께',
    art: P.peBom.art,
    c: 'mustard',
    cls: 'pe-ask',
    from: '<b>한봄</b> 드림',
    body: `<h2 class="t1">함께 읽고<br>싶어요.</h2><p class="body">12월 20일부터 둘러보고 있어요.<br>${P.peBom.mail}</p>
    <div class="pe-reply"><h3 class="t3">언제부터 함께할까요?</h3>${peCircle(
      '함께 시작할 모임',
      [
        ['now', '이번 모임부터'],
        ['next', '다음 모임부터'],
      ],
      next ? 'next' : 'now',
      'peWhen',
    )}<p class="meta">${next ? '12월 30일 모임은 읽기만 하고, 아홉 번째 모임부터 명단에 들어가요.' : '12월 30일 모임 명단에 들어가요. 한봄 님도 참석 의사를 알리고 질문을 쓸 수 있어요.'}</p></div>
    <div class="btns">${btn('한봄 님 받아들이기', { kind: 'red', act: 'peAccept' })}${link('받지 않기', { next: false, act: 'layer', v: 'peDecline' })}</div>`,
  })
}
const peAside = (c) =>
  `<div class="pe-aside">${[
    sec(
      '답을 기다리는 초대장',
      rows(
        row({
          lead: `<span class="pe-stamp" aria-hidden="true">${i('letter')}</span>`,
          t: '오여름',
          s: '1월 17일까지 열 수 있어요',
          go: 'h-invite',
        }),
      ),
    ),
    sec(
      '쉬는 중',
      rows(
        c.db.peRest
          ? row({
              lead: av(c.db.peRest, 56),
              t: P[c.db.peRest].name,
              s: '방금부터 쉬고 있어요',
              act: 'peOpen',
              v: c.db.peRest,
            })
          : '',
        c.db.peBack
          ? ''
          : row({
              lead: av('peJian', 56),
              t: '윤지안',
              s: '글은 남아 있고, 알림은 쉬어요',
              act: 'peOpen',
              v: 'peJian',
            }),
        c.db.peBack && !c.db.peRest ? '<p class="body" style="padding:18px 0">쉬는 사람이 없어요.</p>' : '',
      ),
    ),
    sec(
      '나간 사람',
      rows(
        ['peHarin', 'peDoha', ...(c.db.peGone ? [c.db.peGone] : [])].map((p) =>
          row({ lead: '<span class="pe-gone" aria-hidden="true"></span>', t: P[p].name, act: 'peOpen', v: p }),
        ),
      ),
    ),
  ].join('')}</div>`

screen('h-members', {
  role: 'host',
  tab: 'members',
  name: '멤버',
  path: '/app/host/members',
  times: ['prep', 'first'],
  states: [
    ['기다리는 사람이 있어요', 'prep'],
    ['모두 확인했어요', 'prep', 'joined=now'],
    ['받지 않기 전에', 'prep', 'layer=peDecline'],
    ['그사이 상태가 바뀌었어요', 'prep', 'joined=now,pe409=1'],
    ['열두 명일 때', 'prep', 'joined=now,peMany=1'],
    ['아직 혼자일 때', 'first'],
  ],
  view(c) {
    const ps = peCrew(c),
      late = c.db.pe409,
      wait = !c.db.joined && !c.db.peNo
    if (c.time === 'first')
      return `<div class="in"><section class="head-line">${state(`아직 혼자예요.<br>${u('첫 사람을')} 불러 볼까요?`)}${btn('초대장 보내기', { kind: 'red', icon: 'letter', go: 'h-invite' })}</section><div class="pe-seats pe-solo" style="--n:6">${peSeat('seowoo')}${'<span class="pe-seat pe-empty" aria-hidden="true"><span class="pe-pic"><i></i></span></span>'.repeat(5)}</div></div>`
    return `<div class="in">${
      wait
        ? `<section class="pe-gate"><div>${state(`${u('한봄 님이')}<br>답을 기다려요.`)}<p class="lead">받아들이면 정식 멤버가 되어 참석을 알리고, 질문과 서평을 쓸 수 있어요.</p></div>${peAsk(c)}</section>`
        : `<section class="head-line">${state(`${u(`${PE_N[ps.length]} 명이`)}<br>함께 읽어요.`)}${btn('초대장 보내기', { kind: late ? '' : 'red', icon: 'letter', go: 'h-invite' })}</section>${late ? alertLine('한봄 님은 이미 정식 멤버예요.', '누르는 사이에 상태가 바뀌어 새로 불러왔어요. 아무것도 두 번 바뀌지 않았어요.', btn('확인했어요', { sm: 1, act: 'peSeen' })) : ''}`
    }
    ${wait ? sec('함께 읽는 사람', peSeats(ps), { cls: 'pe-line', end: link('초대장 보내기', { go: 'h-invite' }) }) : peSeats(ps)}
    ${peAside(c)}</div>`
  },
})
ACTS.peOpen = (c, v) => {
  c.db.peWho = v
  c.db.peEdit = 0
  c.go('h-member')
}
ACTS.peWhen = (c, v) => {
  c.db.peWhen = v
}
ACTS.peAccept = (c) => {
  c.db.joined = c.db.peWhen || 'now'
  c.db.layer = null
  c.db.toast = '한봄 님이 정식 멤버가 되었어요'
}
ACTS.peRefuse = (c) => {
  c.db.peNo = 1
  c.db.layer = null
  c.db.toast = '한봄 님의 둘러보기를 마쳤어요'
}
ACTS.peSeen = (c) => {
  c.db.pe409 = 0
}
/* 무엇이 바뀌고 무엇이 남는지: 그림표, 한 문장, 덧붙임 */
LAYER.peDecline = () =>
  dialog(
    '한봄 님을 받지 않을까요?',
    effects([
      ['lock', '둘러보기가 바로 끝나요', '클럽 안의 질문과 기록을 더 읽을 수 없어요.'],
      ['', '초대장을 보내면 다시 올 수 있어요'],
    ]),
    [btn('더 생각할게요', { act: 'close' }), btn('받지 않기', { kind: 'red', act: 'peRefuse' })],
  )

/* 한 사람: 초상과 그 사람이 함께한 책이 같은 선 위에 선다. 좁은 화면에서는 최근 책이 앞에 온다 */
const peSlot = (b) =>
  `<span class="spine slot" style="--h:${340 + ((BOOK[b].t.length * 23) % 70)}px" role="img" aria-label="${BOOK[b].n}번째 ${BOOK[b].t}, 못 왔어요"><b>${BOOK[b].n}</b><span class="ti">못 왔어요</span></span>`
const peStand = (c, p, k) => {
  const came = PE_CAME[p] || [],
    from = PE_FROM[p] || came[0] || 9,
    till = k === 'here' ? 7 : came.at(-1) || 0
  const past = PE_BOOKS.filter((b) => BOOK[b].n >= from && BOOK[b].n <= till),
    put = (n, x) => `<span class="pe-b" style="--o:${-n}">${x}</span>`
  return `<div class="pe-stand ${past.length > 6 ? 'full' : ''}"><span class="pe-self">${k === 'gone' ? '<i></i>' : `<img src="${ART[P[p].art]}" alt="">`}</span><div class="shelf scroll">${past.map((b) => put(BOOK[b].n, came.includes(BOOK[b].n) ? spine(b, { go: 'h-closing' }) : peSlot(b))).join('')}${k === 'here' ? put(8, cover('fish', { w: 226, mw: 118 })) : ''}${k === 'rest' ? `<span class="sit"><img src="${ART.catsleep}" alt="" style="width:230px"></span>` : ''}</div></div>`
}
const peNameRow = (c, nm, s = '멤버 홈과 모임 기록에 이 이름으로 보여요') => {
  const v = c.db.peName ?? nm
  return !c.db.peEdit
    ? row({ t: '이름 고치기', s, act: 'peEdit', v: '1' })
    : `<div class="pe-name">${field('클럽에서 쓰는 이름', { val: v, act: 'peName', sub: `${v.length} / 20`, bad: c.db.peDup, hint: s })}<div class="btns">${btn('이름 저장', { kind: 'ink', sm: 1, act: 'peSave' })}${link('그만두기', { next: false, act: 'peEdit', v: '' })}</div></div>`
}
const PE_SAY = {
  go: '이번 모임에 온대요.',
  maybe: '이번 모임은 고민 중이에요.',
  no: '이번 모임은 못 온대요.',
  '': '이번 모임에는 아직 답이 없어요.',
}
screen('h-member', {
  role: 'host',
  tab: 'members',
  name: '멤버 한 사람',
  path: '/app/host/members',
  times: ['prep'],
  states: [
    ['이수현', 'prep'],
    ['이름을 고치는 중', 'prep', 'peEdit=1'],
    ['이미 있는 이름', 'prep', 'peEdit=1,peName=최유진,peDup=최유진 님이 이미 쓰고 있어요.'],
    ['이번 모임에서 빼기 전에', 'prep', 'layer=peOut'],
    ['쉬게 하기 전에', 'prep', 'layer=pePause'],
    ['내보내기 전에', 'prep', 'layer=peBye'],
    ['쉬는 중인 사람', 'prep', 'peWho=peJian'],
    ['호스트 본인', 'prep', 'peWho=seowoo'],
    ['나간 사람', 'prep', 'peWho=peHarin'],
  ],
  view(c) {
    const p = c.db.peWho || 'suhyun',
      x = P[p],
      nm = c.db[`peNm_${p}`] || x.name,
      self = p === 'seowoo',
      gone = x.left || c.db.peGone === p,
      rest = !gone && ((x.rest && !c.db.peBack) || c.db.peRest === p),
      out = c.db.peOut === p,
      here = !gone && !rest
    const came = (PE_CAME[p] || []).length,
      all = PE_BOOKS.filter((b) => BOOK[b].n >= (PE_FROM[p] || (PE_CAME[p] || [])[0] || 9)).length
    const say = gone
      ? `${nm} 님은<br>${u('클럽을 나갔어요.')}`
      : rest
        ? `${nm} 님은<br>${u('잠시 쉬고 있어요.')}`
        : !came
          ? `${nm} 님과는<br>${u('이제 시작이에요.')}`
          : `${self ? '' : `${nm} 님과<br>`}${u(came === all ? `${PE_N[came]} 번 모두` : `${PE_N[came]} 번`)}${self ? '<br>' : ' '}함께 읽었어요.`
    const sub = gone
      ? '쓴 글은 ‘탈퇴한 멤버’ 이름으로 남아 있어요. 다시 함께하려면 새 초대장이 필요해요.'
      : rest
        ? '남긴 글은 그대로예요. 다시 부르면 바로 정식 멤버로 돌아와요.'
        : `${x.since ? peSince(p) : '오늘부터'} ${self ? '이 클럽을 맡고 있어요.' : '정식 멤버예요.'}`
    const now = here && !self ? (out ? '이번 모임 명단에서 빠져 있어요.' : PE_SAY[rsvps(c)[p] ?? '']) : ''
    return `<div class="in">${back('멤버', 'h-members')}<section class="pe-one"><div class="pe-head"><div>${state(say)}<p class="lead">${sub}</p></div>
      ${rest ? btn('다시 부르기', { kind: 'red', act: 'layer', v: 'peReturn' }) : gone ? btn('초대장 보내기', { icon: 'letter', go: 'h-invite' }) : ''}</div>
      ${peStand(c, p, gone ? 'gone' : rest ? 'rest' : 'here')}
      <div class="pe-under"><p class="body">${x.mail}</p>${now ? `<p class="t3">${now}${rsvps(c)[p] === '' && !out ? ` ${c.db.asked ? mark('done', '오늘 물었어요') : link('다시 묻기', { go: 'h-notice' })}` : ''}</p>` : ''}</div></section>
    ${
      self
        ? sec(
            '내 자리',
            rows(
              peNameRow(c, nm),
              row({
                t: '호스트를 넘기거나 함께 맡기',
                s: '스스로 쉬거나 나갈 수는 없어요. 누가 이어받을지 먼저 정해야 해요',
                go: 'h-settings',
              }),
            ),
          )
        : gone
          ? sec('남은 일', rows(peNameRow(c, nm, '호스트에게만 이 이름으로 보여요')))
          : sec(
              '호스트가 할 수 있는 일',
              rows(
                peNameRow(c, nm),
                rest
                  ? ''
                  : out
                    ? row({
                        t: '이번 모임에 다시 넣기',
                        s: '12월 30일 모임 명단에 들어가고 참석 의사를 알릴 수 있어요',
                        act: 'peInto',
                        v: p,
                      })
                    : row({
                        t: '이번 모임에서 빼기',
                        s: '12월 30일 명단에서만 빠져요. 아홉 번째 모임에는 다시 들어가요',
                        act: 'layer',
                        v: 'peOut',
                      }),
                rest
                  ? ''
                  : row({
                      t: '잠시 쉬게 하기',
                      s: '읽을 수는 있지만 참석을 알리거나 글을 쓸 수 없어요. 언제든 다시 부를 수 있어요',
                      act: 'layer',
                      v: 'pePause',
                    }),
                row({
                  t: '클럽에서 내보내기',
                  s: '쓴 글은 남지만, 쓰다 만 질문과 밑줄은 지워지고 되돌릴 수 없어요',
                  act: 'layer',
                  v: 'peBye',
                }),
              ),
            )
    }</div>`
  },
})
const peMe = (c) => c.db.peWho || 'suhyun',
  peNm = (c) => `${c.db[`peNm_${peMe(c)}`] || P[peMe(c)].name} 님`
/* 이번 모임 명단을 어떻게 할지 함께 묻는다 */
const peList = (c) =>
  `<div class="pe-also" role="radiogroup" aria-label="이번 모임 명단"><h3 class="t3">이번 모임 명단에서는요?</h3>${opt('지금 함께 빼기', { on: c.db.peAlso !== 'keep', act: 'peAlso', v: 'cut' })}${opt('이름은 남겨 두기', { on: c.db.peAlso === 'keep', s: '모임이 끝날 때까지 명단에만 보여요', act: 'peAlso', v: 'keep' })}</div>`
LAYER.peOut = (c) =>
  dialog(
    `${peNm(c)}을<br>이번 모임에서 뺄까요?`,
    effects([
      ['calendar', '12월 30일 모임 명단에서 빠져요', '올린 질문도 모임 질문에서 보이지 않아요.'],
      ['close', '쓰다 만 질문은 지워져요', '되돌릴 수 없어요.'],
      ['', '아홉 번째 모임에는 다시 들어가요'],
    ]),
    [btn('그대로 두기', { act: 'close' }), btn('이번 모임에서 빼기', { kind: 'red', act: 'peCut' })],
  )
LAYER.pePause = (c) =>
  dialog(
    `${peNm(c)}을<br>잠시 쉬게 할까요?`,
    [
      effects([
        ['lock', '지금부터 참석을 알리거나 글을 쓸 수 없어요', '읽는 것은 그대로예요.'],
        ['bell', '모임 소식과 이메일이 가지 않아요'],
        ['', '언제든 다시 부를 수 있어요'],
      ]),
      peList(c),
    ],
    [btn('그대로 두기', { act: 'close' }), btn('쉬게 하기', { kind: 'red', act: 'peRestNow' })],
  )
LAYER.peBye = (c) =>
  dialog(
    `${peNm(c)}을<br>클럽에서 내보낼까요?`,
    [
      effects([
        ['close', '쓰다 만 질문과 밑줄은 지워져요', '되돌릴 수 없어요.'],
        ['letter', '다시 오려면 새 초대장이 필요해요'],
        ['', '쓴 질문과 서평은 클럽에 남아요', '이름은 ‘탈퇴한 멤버’로 바뀌어요.'],
      ]),
      peList(c),
    ],
    [btn('계속 함께하기', { act: 'close' }), btn('클럽에서 내보내기', { kind: 'red', act: 'peByeNow' })],
  )
LAYER.peReturn = (c) =>
  dialog(
    `${peNm(c)}을 다시 부를까요?`,
    [
      effects([
        ['people', '바로 정식 멤버로 돌아와요', '참석을 알리고 글을 쓸 수 있어요.'],
        ['', '알림은 따로 가지 않아요', '직접 소식을 전해 주세요.'],
      ]),
      opt('이번 모임 명단에도 넣기', {
        sq: 1,
        on: c.db.peAdd !== 0,
        s: '12월 30일 저녁 8시',
        act: 'peAdd',
        v: c.db.peAdd === 0 ? 1 : 0,
      }),
    ],
    [btn('나중에', { act: 'close' }), btn('다시 부르기', { kind: 'red', act: 'peBackNow' })],
  )
ACTS.peEdit = (c, v) => {
  c.db.peEdit = v ? 1 : 0
  c.db.peDup = ''
  c.db.peName = undefined
}
ACTS.peName = (c, v) => {
  c.db.peName = v
  c.db.peDup = ''
}
ACTS.peSave = (c) => {
  const me = peMe(c),
    v = (c.db.peName ?? P[me].name).trim()
  c.db.peDup = !v
    ? '이름을 적어 주세요.'
    : v.length > 20
      ? '스무 글자까지 쓸 수 있어요.'
      : ['호스트', '관리자', '운영자', '탈퇴한 멤버'].includes(v)
        ? '이 말은 이름으로 쓸 수 없어요.'
        : CAST.some((p) => p !== me && P[p].name === v)
          ? `${esc(v)} 님이 이미 쓰고 있어요.`
          : ''
  if (!c.db.peDup) {
    c.db[`peNm_${me}`] = esc(v)
    c.db.peEdit = 0
    c.db.toast = '이름을 저장했어요'
  }
}
ACTS.peAlso = (c, v) => {
  c.db.peAlso = v
}
ACTS.peAdd = (c, v) => {
  c.db.peAdd = +v
}
ACTS.peCut = (c) => {
  c.db.peOut = peMe(c)
  c.db.layer = null
  c.db.toast = '이번 모임 명단에서 뺐어요'
}
ACTS.peInto = (c) => {
  c.db.peOut = ''
  c.db.toast = '이번 모임 명단에 다시 넣었어요'
}
ACTS.peRestNow = (c) => {
  c.db.peRest = peMe(c)
  if (peMe(c) === 'peJian') c.db.peBack = 0
  c.db.layer = null
  c.db.toast = `${peNm(c)}이 잠시 쉬어요`
}
ACTS.peByeNow = (c) => {
  c.db.peGone = peMe(c)
  c.db.layer = null
  c.db.toast = `${peNm(c)}을 내보냈어요`
}
ACTS.peBackNow = (c) => {
  if (peMe(c) === 'peJian') c.db.peBack = 1
  c.db.peRest = ''
  c.db.layer = null
  c.db.toast = `${peNm(c)}이 돌아왔어요`
}
