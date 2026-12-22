// 질문으로 진행하기: 책의 천 색이 화면을 덮고 질문 하나만 남는다.
// 자리는 공통 값 c.db.rk(0부터), 마침은 c.db.roundOver. 멤버 화면(m-round)이 같은 값을 따라온다.
const HS_ORD = [
  '첫 번째',
  '두 번째',
  '세 번째',
  '네 번째',
  '다섯 번째',
  '여섯 번째',
  '일곱 번째',
  '여덟 번째',
  '아홉 번째',
  '열 번째',
]
/* 질문이 바뀔 때마다 새 요소가 되어야 넘어가는 움직임이 재생된다 */
const hsAsk = (q, k) =>
  `<h1 class="hs-ask ${[...q.t].length > 50 ? 'wordy' : ''}"><${k % 2 ? 'span' : 'b'}>${q.b && q.t === `${q.a} ${q.b}` ? `${esc(q.a)}<br>${esc(q.b)}` : esc(q.t)}</${k % 2 ? 'span' : 'b'}></h1>`
const hsDisc = (p, f, m) =>
  `<span class="disc" style="--f:${f}px;${m ? `--dm:${m}px` : ''}"><img src="${ART[P[p].art]}" alt=""></span>`
/* 멤버가 고친 질문까지 들어 있는 목록이라 두 화면의 문장이 늘 같다 */
const hsOpenQ = (c) =>
  mtQs(c)
    .map((q, k) => k)
    .filter((k) => !c.db.rdone?.[k] && !c.db.rlater?.[k])

screen('h-round', {
  role: 'host',
  tab: 'sessions',
  name: '질문으로 진행하기',
  path: '/app/host/sessions/:id/round',
  times: ['day', 'prep', 'after'],
  states: [
    ['진행 중', 'day', 'rk=2'],
    ['시작 전', 'day'],
    ['마지막 질문', 'day', 'rk=7'],
    ['모두 나눴어요', 'day', 'roundOver=1'],
    ['남기고 마치기', 'day', 'rk=5,layer=hsRoundEnd'],
    ['순서가 바뀌었어요', 'day', 'rk=2,rmoved=1'],
    ['연결이 끊겼어요', 'day', 'rk=2,rlost=1'],
    ['질문이 없어요', 'day', 'rnone=1'],
    ['참여하지 않는 호스트', 'day', 'rout=1'],
    ['모임 날이 되기 전', 'prep'],
    ['모임이 끝난 뒤', 'after'],
  ],
  view(c) {
    const list = c.db.rnone ? [] : mtQs(c),
      at = roundOf(c),
      live = at === 'live',
      end = at === 'over',
      k = live ? +c.db.rk : null,
      b = BOOK.fish
    if (live && !c.db.rdone) c.db.rdone = Object.fromEntries(Array.from({ length: k }, (_, x) => [x, 1]))
    if (end && !c.db.rdone) c.db.rdone = Object.fromEntries(list.map((_, x) => [x, 1]))
    const done = c.db.rdone || {},
      later = c.db.rlater || {},
      put = list.filter((_, x) => !done[x]),
      rest = live ? hsOpenQ(c).filter((x) => x !== k) : []
    const stage = (body) =>
      `<div class="stage hs-stage" style="background:var(--c-${b.c});color:${LIGHT[b.c] ? 'var(--paper)' : 'var(--ink)'}"><div class="in">${body}</div></div>`
    const bar = `<div class="hs-stage-bar">${link('모임 운영', { icon: 'prev', go: 'h-home' })}${live && !c.db.rlost && !c.db.rout ? link('진행 마치기', { next: false, act: rest.length ? 'layer' : 'hs-round-end', v: rest.length ? 'hsRoundEnd' : '' }) : ''}</div>`
    const plain = (say, sub, acts, art) =>
      stage(
        `${bar}<div class="hs-stage-one"><div>${state(say)}<p class="lead">${sub}</p><div class="btns">${f1(acts)}</div></div><img src="${ART[art]}" alt=""></div>`,
      )
    if (c.db.rout)
      return plain(
        '이번 모임에<br>참여하는 호스트가 진행해요.',
        '이번 모임 명단에 들어가면 이 화면에서 질문을 넘길 수 있어요.',
        [btn('명단 보기', { go: 'h-members' })],
        'catsleep',
      )
    if (c.db.rlost)
      return plain(
        '연결이<br>끊겼어요.',
        '나누던 질문은 그대로 있어요. 다시 연결하면 같은 자리에서 이어져요.',
        [btn('다시 연결하기', { kind: 'red', act: 'hs-round-back' })],
        'caller',
      )
    if (!list.length)
      return plain(
        '아직 모인 질문이<br>없어요.',
        '모임이 마감되기 전까지 누구나 쓸 수 있어요. 지금 한 사람이 써도 바로 보여요.',
        [btn('질문 쓰러 가기', { go: 'm-write' }), link('다시 확인하기', { next: false, act: 'hs-round-seek' })],
        'crowpen',
      )
    const queue = `<section class="hs-queue"><h2>질문 순서</h2><ol>${list
      .map((q, x) => {
        const st = live && x === k ? 'now' : later[x] ? 'later' : done[x] ? 'done' : ''
        const T =
          st === 'now'
            ? ['span', ' aria-current="step"']
            : c.time !== 'day'
              ? ['span', '']
              : ['button', ` type="button"${on({ act: 'hs-round-go', v: x })}`]
        return `<li><${T[0]} class="hs-q ${st}"${T[1]}><span class="k">${st === 'done' ? i('tick') : st === 'later' ? i('time') : st === 'now' ? i('pen') : x + 1}</span><span><small>${P[q.p].name}${st === 'done' ? '<span class="sr">, 이야기했어요</span>' : st === 'later' ? ', 다음에 이어가기로 했어요' : ''}</small>${esc(q.t)}</span></${T[0]}></li>`
      })
      .join('')}</ol></section>`
    if (!live) {
      const askers = [...new Set(list.map((q) => q.p))],
        soon = c.time === 'prep',
        past = !soon && c.time !== 'day'
      if (soon || past)
        return stage(
          `${bar}<div class="hs-stage-grid"><div class="hs-now"><p class="hs-discs">${askers.map((p) => hsDisc(p, 92, 58)).join('')}</p>${state(soon ? `질문 ${HS_CNT[list.length]} 개가<br>먼저 왔어요.` : `이번 모임에는<br>질문 ${HS_CNT[list.length]} 개가 모였어요.`)}<p class="lead">${soon ? `${mtMeet(c).d}일 모임이 시작되면 여기에서 하나씩 넘겨요. 멤버 화면에도 같은 질문이 떠요.` : '모임은 끝났어요. 나눈 질문은 기록에 함께 담겨요.'}</p><div class="btns">${soon ? btn('질문 모두 읽기', { go: 'm-questions' }) : c.time === 'after' && !c.db.closed ? btn('출석 확인하고 마감', { kind: 'red', next: 1, go: 'h-attend' }) : btn('기록 보기', { go: 'h-record' })}</div></div>${queue}</div>`,
        )
      const say = end
        ? put.length
          ? `질문 ${HS_CNT[put.length]} 개는<br>다음에 이어가요.`
          : `${HS_CNT[list.length]} 질문을<br>모두 나눴어요.`
        : `질문 ${HS_CNT[list.length]} 개가<br>모였어요.`
      return stage(
        `${bar}<div class="hs-stage-grid"><div class="hs-now"><p class="hs-discs">${askers.map((p) => hsDisc(p, 92, 58)).join('')}</p>${state(say)}<p class="lead">${end ? '질문 진행만 마쳤어요. 출석과 마감은 아직 그대로예요.' : '시작하면 멤버 화면에도 같은 질문이 떠요. 목록에서 골라 먼저 나눌 수도 있어요.'}</p><div class="btns">${end ? `${btn('출석 확인하기', { kind: 'red', next: 1, go: 'h-attend' })}${link('다시 이어가기', { next: false, act: 'hs-round-again' })}` : btn('첫 질문 보여 주기', { kind: 'red', next: 1, act: 'hs-round-go', v: 0 })}</div></div>${queue}</div>`,
      )
    }
    const q = list[k],
      last = !rest.length,
      seen = done[k] || later[k]
    return stage(`${bar}${c.db.rmoved ? `<div class="hs-stage-alert" role="alert">${i('incident')}<span>다른 호스트가 질문을 넘겼어요. 지금은 여섯 번째를 보고 있어요.</span>${btn('그 질문으로 가기', { sm: 1, act: 'hs-round-go', v: 5 })}</div>` : ''}
      <div class="hs-stage-grid"><div class="hs-now"><p class="hs-who">${hsDisc(q.p, 124, 72)}<span><b>${P[q.p].name}</b><small>${q.at}</small></span><span class="hs-count">${HS_CNT[list.length]} 개 중 ${HS_ORD[k]}</span></p>${hsAsk(q, k)}
      <div class="btns">${btn(last ? '이야기했어요' : '이야기했어요, 다음으로', { kind: 'red', next: 1, act: 'hs-round-mark', v: 'done' })}${btn('다음에 이어가기', { act: 'hs-round-mark', v: 'later' })}${c.db.rlast != null ? link(`${HS_ORD[c.db.rlast]} 표시 되돌리기`, { icon: 'prev', act: 'hs-round-undo' }) : ''}</div><p class="hs-same">${i('people')}멤버도 지금 이 질문을 보고 있어요.</p></div>${queue}</div>`)
  },
})
const hsGo = (c, k) => {
  if (k === 'end') {
    c.db.roundOver = 1
    c.db.rk = null
  } else {
    c.db.roundOver = 0
    c.db.rk = k
  }
  c.db.rmoved = 0
}
ACTS['hs-round-go'] = (c, v) => {
  const k = +v
  if (!c.db.rdone) c.db.rdone = {}
  if (c.db.rlater?.[k]) c.db.rlater = { ...c.db.rlater, [k]: 0 }
  if (c.db.rdone[k]) c.db.rdone = { ...c.db.rdone, [k]: 0 }
  hsGo(c, k)
}
ACTS['hs-round-mark'] = (c, v) => {
  const k = c.db.rk,
    key = v === 'done' ? 'rdone' : 'rlater'
  c.db[key] = { ...(c.db[key] || {}), [k]: 1 }
  c.db.rlast = k
  const rest = hsOpenQ(c).filter((x) => x !== k),
    next = rest.find((x) => x > k) ?? rest[0]
  hsGo(c, next ?? 'end')
}
ACTS['hs-round-undo'] = (c) => {
  const k = c.db.rlast
  c.db.rdone = { ...c.db.rdone, [k]: 0 }
  c.db.rlater = { ...(c.db.rlater || {}), [k]: 0 }
  c.db.rlast = null
  hsGo(c, k)
}
/* 보고 있던 질문까지는 나눈 것으로 치고 마친다 */
ACTS['hs-round-end'] = (c) => {
  c.db.layer = null
  if (c.db.rk != null) c.db.rdone = { ...(c.db.rdone || {}), [c.db.rk]: 1 }
  hsGo(c, 'end')
}
ACTS['hs-round-again'] = (c) => {
  const k = hsOpenQ(c)[0] ?? mtQs(c).findIndex((_, x) => c.db.rlater?.[x])
  c.db.rlast = null
  hsGo(c, k > -1 ? k : mtQs(c).length - 1)
  if (c.db.rlater?.[c.db.rk]) c.db.rlater = { ...c.db.rlater, [c.db.rk]: 0 }
}
ACTS['hs-round-back'] = (c) => {
  c.db.rlost = 0
  c.db.toast = '다시 연결했어요'
}
ACTS['hs-round-seek'] = (c) => {
  c.db.rnone = 0
  c.db.toast = '새 질문이 들어왔어요'
}
LAYER.hsRoundEnd = (c) => {
  const n = hsOpenQ(c).filter((x) => x !== c.db.rk).length
  return dialog(
    `질문 ${HS_CNT[n]} 개를 남기고 마칠까요?`,
    effects([
      ['', '질문 진행만 끝나요. 모임과 출석은 그대로예요.'],
      ['', '언제든 다시 이어갈 수 있어요.'],
    ]),
    [btn('계속 진행하기', { act: 'close' }), btn('진행 마치기', { kind: 'red', act: 'hs-round-end' })],
  )
}
