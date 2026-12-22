// 초대장: 왼쪽에 적는 이름과 말이 오른쪽 편지에 그대로 놓인다. 링크는 나온 자리에서 한 번만 보인다.
const PE_SENT = [
  { k: 'yeoreum', name: '오여름', mail: 'summer@example.com', s: 'wait', t: '1월 17일까지 열 수 있어요' },
  { k: 'ideun', name: '남이든', mail: 'winter@example.com', s: 'late', t: '12월 9일까지였어요' },
]
const PE_DONE = [
  ['송윤서', '받아들였어요'],
  ['김하늘', '받아들였어요'],
  ['강해솔', '거두었어요'],
]
const peInvOf = (c) => ({
  name: (c.db.peInvName || '').trim(),
  mail: (c.db.peInvMail || '').trim(),
  words: (c.db.peInvWords || '').trim(),
})
const peInvList = (c) =>
  c.time === 'first'
    ? c.db.peInvAdd
      ? [c.db.peInvAdd]
      : []
    : [...(c.db.peInvAdd ? [c.db.peInvAdd] : []), ...PE_SENT].filter(
        (x) => x.k !== c.db.peInvCut && x.k !== c.db.peInvOld,
      )
/* 오늘 만든 초대장은 서른 날 동안 열 수 있다 */
const peInvDay = (c) => {
  const [y, m, d] = { day: [2026, 12, 30], after: [2026, 12, 31], record: [2027, 1, 2], done: [2027, 1, 4] }[
      c.time
    ] || [2026, 12, 22],
    e = new Date(y, m - 1, d + 30)
  return { at: `${m}.${d}`, end: `${e.getMonth() + 1}월 ${e.getDate()}일` }
}
const peInvBook = (c) => {
  const t = mtMeet(c, 1).t,
    nine = `《${esc(t)}》\u2060${mtYeyo(t)}.`
  return c.time === 'first'
    ? c.db.made
      ? `첫 책은 ${nine}`
      : '첫 책은 함께 정해요.'
    : busy8(c) && c.time !== 'after'
      ? `이번 책은 《${BOOK.fish.t}》예요.`
      : c.db.made || c.db.picked
        ? `다음 책은 ${nine}`
        : c.time === 'done' && !c.db.pollEnd
          ? '다음 책은 투표로 고르고 있어요.'
          : '다음 책은 곧 정해요.'
}
const peInvLetter = (c) => {
  const x = peInvOf(c),
    made = c.db.peInv === 'made',
    next = peInvBook(c),
    when = peInvDay(c)
  return letter({
    cls: `pe-invite ${made ? 'made' : ''}`,
    art: 'crowmail',
    c: 'mint',
    to: x.name ? `${esc(x.name)} 님께` : '<span class="pe-blank"></span> 님께',
    from: '<b>김서우</b> 드림',
    body: `${made ? '<span class="pe-mark" aria-hidden="true">읽는사이<br>${when.at}</span>' : ''}<h2 class="state">읽는사이에<br>초대할게요.</h2>${x.words ? `<p class="t3 pe-words">${esc(x.words)}</p>` : ''}<p class="body">매달 한 권을 함께 읽고, 질문 두 개씩 들고 만나요. ${next}</p><div class="pe-open"><span class="btn sm" aria-hidden="true">초대 받아들이기</span><p class="meta">${when.end}까지, ${x.mail ? `${esc(x.mail)} 계정으로` : '초대받은 Google 계정으로'} 열 수 있어요.</p></div>`,
  })
}
const peInvRow = (x) =>
  `<div class="pe-inv"><span class="pe-stamp ${x.s}" aria-hidden="true">${i('letter')}</span><p><span class="t3">${x.name}</span><span class="meta">${x.mail}</span></p><p class="pe-inv-s">${mark(x.s === 'wait' ? 'wait' : 'off', x.s === 'wait' ? '답을 기다려요' : '기한이 지났어요')}<span class="meta">${x.t}</span></p><div class="btns">${x.s === 'wait' ? link('새 링크 만들기', { next: false, act: 'layer', v: `peInvAgain+${x.k}` }) + link('초대 거두기', { next: false, act: 'layer', v: `peInvCut+${x.k}` }) : btn('다시 초대하기', { sm: 1, act: 'layer', v: `peInvAgain+${x.k}` })}</div></div>`
screen('h-invite', {
  role: 'host',
  tab: 'members',
  name: '초대장',
  path: '/app/host/invitations',
  times: ['prep', 'first'],
  states: [
    ['새 초대장', 'prep'],
    [
      '적는 대로 바뀌는 편지',
      'prep',
      'peInvName=정라온,peInvMail=raon@example.com,peInvWords=지난번에 이야기한 그 모임이에요. 이번 책부터 같이 읽어요.',
    ],
    ['초대장이 나왔어요', 'prep', 'peInv=made,peInvName=정라온,peInvMail=raon@example.com'],
    [
      '이미 멤버인 이메일',
      'prep',
      'peInvName=김하늘,peInvMail=member3@example.com,peInvBad=김하늘 님은 이미 정식 멤버예요.',
    ],
    ['만들지 못했을 때', 'prep', 'peInvName=정라온,peInvMail=raon@example.com,peInvFail=1'],
    ['새 링크를 만들기 전에', 'prep', 'layer=peInvAgain+yeoreum'],
    ['초대를 거두기 전에', 'prep', 'layer=peInvCut+yeoreum'],
    ['첫 초대장', 'first'],
    [
      '첫 모임을 연 뒤의 초대장',
      'first',
      'made=1,byhand=1,nt=아주 희미한 빛으로도,na=최은영,peInvName=안도윤,peInvMail=member1@example.com',
    ],
  ],
  view(c) {
    const x = peInvOf(c),
      made = c.db.peInv === 'made',
      list = peInvList(c),
      first = c.time === 'first',
      soon = c.time === 'prep' ? mtMeet(c) : mtNine(c) && !first ? mtMeet(c, 1) : null
    const form = made
      ? `${state(`${u(`${esc(x.name)} 님의`)}<br>초대장이 나왔어요.`)}<p class="lead">${esc(x.name)} 님만 열 수 있는 링크예요. 이 화면을 떠나면 다시 볼 수 없으니 지금 보내 주세요.</p>
        ${c.db.peInvList0 ? alertLine('보낸 초대장 목록을 새로 읽지 못했어요.', '초대장은 만들어졌어요. 링크부터 보내 주세요.') : ''}
        <div class="btns pe-send">${btn(c.db.peCopied ? '한 번 더 복사' : '링크 복사하기', { kind: 'red', act: 'peInvCopy' })}${btn('메일 앱으로 보내기', { icon: 'letter', act: 'toast', v: '메일 앱에 초대장을 옮겨 적었어요' })}</div>
        <p class="pe-copied" role="status">${c.db.peCopied ? mark('done', '복사했어요. 메신저에 붙여 넣어 보내 주세요') : ''}</p>${link('다 보냈어요', { act: 'peInvDone' })}`
      : `${state(x.name ? `${u(`${esc(x.name)} 님을`)}<br>초대할까요?` : first ? `${u('첫 사람을')}<br>초대해 볼까요?` : `${u('누구를')}<br>초대할까요?`)}
        <div class="pe-fields">${field('이름', { val: c.db.peInvName || '', ph: '클럽에서 부를 이름', act: 'peInvName', bad: c.db.peInvNo === 'name' ? '이름을 적어 주세요.' : '' })}${field('Google 이메일', { val: c.db.peInvMail || '', ph: 'name@example.com', act: 'peInvMail', bad: c.db.peInvBad || (c.db.peInvNo === 'mail' ? '이메일을 끝까지 적어 주세요.' : ''), hint: '이 계정으로만 초대장을 열 수 있어요.' })}${field('덧붙일 말', { area: 1, rows: 2, sub: '없어도 돼요', val: c.db.peInvWords || '', ph: '예: 지난번에 이야기한 그 모임이에요.', act: 'peInvWords' })}
        ${!soon ? '' : opt('이번 모임에도 함께', { sq: 1, on: c.db.peInvJoin !== 0, s: `${soon.due}일까지 받아들이면 ${soon.day.replace(/ .요일$/, '')} 모임 명단에 들어가요`, act: 'peInvJoin', v: c.db.peInvJoin === 0 ? 1 : 0 })}</div>`
    const end = made
      ? ''
      : `${c.db.peInvFail ? alertLine('초대장을 만들지 못했어요.', '적은 내용은 그대로 있어요. 연결을 확인해 주세요.') : ''}<div class="btns pe-send">${btn(c.db.peInvFail ? '다시 만들기' : '초대장 만들기', { kind: 'red', act: 'peInvMake' })}<span class="meta">만든 다음 링크를 직접 보내요. 받아들이면 바로 정식 멤버가 돼요.</span></div>`
    return `<div class="in">${back('멤버', 'h-members')}${mailDesk(form, peInvLetter(c), { form: 'pe-compose', w: 560, end })}
      ${list.length || !first ? sec('보낸 초대장', [`<div class="rows">${list.map(peInvRow).join('') || '<p class="body" style="padding:22px 0">기다리는 초대장이 없어요.</p>'}</div>`, first ? '' : `<details class="pe-old"><summary>끝난 초대장${i('more')}</summary><div class="rows">${PE_DONE.map(([n, s]) => row({ t: n, end: s })).join('')}</div></details>`]) : ''}</div>`
  },
})
Object.assign(ACTS, {
  peInvName: (c, v) => {
    c.db.peInvName = v
    c.db.peInvNo = ''
  },
  peInvMail: (c, v) => {
    c.db.peInvMail = v
    c.db.peInvBad = ''
    c.db.peInvNo = ''
  },
  peInvWords: (c, v) => {
    c.db.peInvWords = v
  },
  peInvJoin: (c, v) => {
    c.db.peInvJoin = +v
  },
  peInvMake: (c) => {
    const x = peInvOf(c),
      who = CAST.find((p) => P[p].mail === x.mail)
    c.db.peInvNo = !x.name ? 'name' : !/^\S+@\S+\.\S+$/.test(x.mail) ? 'mail' : ''
    c.db.peInvBad = who ? `${P[who].name} 님은 이미 정식 멤버예요.` : ''
    c.db.peInvFail = 0
    if (c.db.peInvNo || who) {
      setTimeout(() => c.A.el.querySelector('.field.bad input')?.focus())
      return
    }
    c.db.peInv = 'made'
    c.db.peCopied = 0
  },
  peInvCopy: (c) => {
    c.db.peCopied = 1
    c.db.toast = '초대 링크를 복사했어요'
  },
  peInvDone: (c) => {
    const x = peInvOf(c)
    c.db.peInvAdd = { k: 'new', name: esc(x.name), mail: esc(x.mail), s: 'wait', t: '1월 21일까지 열 수 있어요' }
    c.db.peInv = ''
    c.db.peInvName = c.db.peInvMail = c.db.peInvWords = ''
  },
  peInvRe: (c, v) => {
    const x = peInvList(c).find((y) => y.k === v)
    c.db.peInvOld = v
    c.db.peInvName = x.name
    c.db.peInvMail = x.mail
    c.db.peInv = 'made'
    c.db.peCopied = 0
    c.db.layer = null
    ;(c.A.box || document.scrollingElement)?.scrollTo?.(0, 0)
  },
  peInvOff: (c, v) => {
    c.db.peInvCut = v
    c.db.layer = null
    c.db.toast = '초대를 거두었어요'
  },
})
LAYER.peInvAgain = (c, k) => {
  const x = [...PE_SENT, c.db.peInvAdd].find((y) => y?.k === k) || PE_SENT[0]
  return dialog(
    `${x.name} 님에게<br>새 링크를 만들까요?`,
    effects([
      x.s === 'wait'
        ? ['close', '먼저 보낸 링크는 바로 닫혀요', '새 링크를 다시 보내 주세요.']
        : ['letter', '새 링크를 직접 보내 주세요'],
      ['time', '오늘부터 30일 동안 열 수 있어요'],
    ]),
    [btn('그대로 두기', { act: 'close' }), btn('새 링크 만들기', { kind: 'red', act: 'peInvRe', v: k })],
  )
}
LAYER.peInvCut = (c, k) => {
  const x = [...PE_SENT, c.db.peInvAdd].find((y) => y?.k === k) || PE_SENT[0]
  return dialog(
    `${x.name} 님의<br>초대를 거둘까요?`,
    effects([
      ['close', '보낸 링크가 바로 닫혀요'],
      ['', '마음이 바뀌면 다시 초대할 수 있어요'],
    ]),
    [btn('그대로 두기', { act: 'close' }), btn('초대 거두기', { kind: 'red', act: 'peInvOff', v: k })],
  )
}
