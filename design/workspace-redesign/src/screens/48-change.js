// 대화의 변화: 회차가 지날수록 문장이 커진다. 아래에서는 두 모임을 책처럼 펼쳐 놓고 나만의 회고를 쓴다.
/* 새 양식 피드백의 ‘변화 흐름’: 내가 한 말로 이어 둔 문서에 회차마다 한 줄씩 적혀 있다 */
const RECGROW = [
  ['zidae', '준비한 질문을 그대로 읽었어요.'],
  ['charlie', '자기 이야기를 꺼내기 시작했어요.'],
  ['goethe', '다른 사람의 말을 이어받았어요.', `다른 사람의 말을<br>${u('이어받았어요.')}`],
  ['fish', '장면을 붙잡아 이유를 물었어요.', `장면을 붙잡아<br>${u('이유를 물었어요.')}`],
]
const recPair = (c) => {
  const l = recLinked(c)
      .slice(0, c.db.chLinks ?? 99)
      .reverse(),
    last = l.at(-1),
    b = l.includes(c.db.chB) ? c.db.chB : last,
    a = l.includes(c.db.chA) && c.db.chA !== b ? c.db.chA : l.filter((x) => x !== b).at(-1)
  return { l, a: BOOK[a]?.n > BOOK[b]?.n ? b : a, b: BOOK[a]?.n > BOOK[b]?.n ? a : b }
}
const recPageOf = (c, l, b, other, k) => {
  const w = RECFB[b].who.doyun,
    e = w.ev.a
  return `<div class="mrg-page"><header>${cover(b, { w: 86, mw: 58, alt: '' })}<p><span class="t3">${BOOK[b].t}</span><span class="meta">${recOrd(b)} 모임, ${recDay(b)}</span></p></header>
  ${l.length > 2 ? `<div class="years mrg-pick" role="group" aria-label="견줄 모임">${l.map((x) => `<button type="button" aria-pressed="${x === b}"${on({ act: k, v: x })}${x === other ? ' disabled' : ''} aria-label="${recOrd(x)} 모임">${BOOK[x].n}회</button>`).join('')}</div>` : ''}
  <blockquote>“${e[1]}”</blockquote><p class="meta">${e[0]}에 한 말</p><h3>그날 정한 다음 일</h3><p class="t3">${w.next[0]}</p>${link('이날의 피드백', { act: 'recFb', v: b })}</div>`
}
screen('m-change', {
  role: 'member',
  tab: 'me',
  name: '대화의 변화',
  path: '/app/me/reflections',
  times: ['done', 'prep'],
  states: [
    ['회고를 쓰기 전', 'done'],
    ['회고를 쓰는 중', 'done', 'rfOn=1,rfT=이번에는 먼저 묻기보다 앞 사람의 말을 기다렸어요.'],
    ['회고를 남긴 뒤', 'prep'],
    ['저장하지 못했을 때', 'done', 'rfOn=1,rfT=이번에는 먼저 묻기보다 앞 사람의 말을 기다렸어요.,rfBad=1'],
    ['쓰던 글을 두고 나갈 때', 'done', 'rfOn=1,rfT=이번에는 먼저 묻기보다 앞 사람의 말을 기다렸어요.,layer=recRfKeep'],
    ['AI에게 보내기 전', 'done', 'layer=recAsk'],
    ['AI가 건넨 질문', 'done', 'aiQ=got'],
    ['AI가 바쁠 때', 'done', 'aiQ=busy'],
    ['한 모임만 이어 두었을 때', 'done', 'chLinks=1'],
    ['아직 이어 둔 말이 없을 때', 'done', 'chLinks=0'],
  ],
  view(c) {
    const { l, a, b } = recPair(c),
      top = recBack(c, 'm-me')
    if (l.length < 2)
      return `<div class="in">${top}${onePage(l.length ? 'headphones' : 'loupe', l.length ? `${u('한 번만 더')} 이어지면<br>견주어 볼 수 있어요.` : `내가 한 말을<br>${u('아직 찾지 못했어요.')}`, `피드백에서 어느 말이 내 말인지 ${P.seowoo.name} 님이 물어봐요. 맞다고 답한 모임이 둘이 되면 여기에 나란히 펼쳐져요.`, l.length ? btn('이어 둔 피드백 읽기', { next: 1, act: 'recFb', v: l[0] }) : btn('피드백 읽기', { next: 1, act: 'recFb', v: recBooks(c).find((x) => recDoc(c, x)) }))}</div>`
    const grow = RECGROW.filter(([x]) => recBooks(c).includes(x) && recDoc(c, x) && BOOK[x].n <= BOOK[l.at(-1)].n),
      key = `${a}+${b}`,
      rf = recRefl(c)[key],
      edit = c.db.rfOn || (!rf && c.db.rfT),
      t = c.db.rfT ?? rf ?? '',
      n = [...t].length
    const ai =
      c.db.aiQ === 'wait'
        ? `<div class="mrg-ai" role="status"><p class="t3">두 말을 살펴보고 있어요.</p><p class="meta">기다리는 동안 회고를 써도 돼요.</p>${link('그만 기다리기', { next: false, act: 'recAi', v: '' })}</div>`
        : c.db.aiQ === 'got'
          ? `<div class="mrg-ai got"><p class="meta">AI가 두 말을 읽고 건넨 질문</p><p class="big-quote">언제부터 다른 사람의 이유가 더 궁금해졌나요?</p><p class="meta">어디에도 남지 않아요. 화면을 나가면 사라져요.</p>${link('질문 치우기', { next: false, act: 'recAi', v: '' })}</div>`
          : c.db.aiQ === 'busy'
            ? `<div class="mrg-ai">${alertLine('지금은 질문을 받을 수 없어요.', '다른 요청을 처리하고 있어요. 잠시 뒤에 다시 눌러 주세요.', btn('다시 하기', { sm: 1, act: 'recAi', v: 'wait' }))}</div>`
            : ''
    return `<div class="in">${top}<section class="mrg-grow" aria-label="회차마다 달라진 대화"><p class="lead">${recOrd(l.at(-1))} 모임의 피드백에 이렇게 적혀 있어요.</p><ol style="--n:${grow.length}">${grow
      .map(([x, s, h], k) => {
        const last = k === grow.length - 1
        return `<li style="--k:${k + 4 - grow.length}"><button type="button"${on({ act: 'recFb', v: x })} aria-label="${recOrd(x)} 모임 피드백 읽기">${cover(x, { w: 44 + (k + 4 - grow.length) * 26, mw: 34 + (k + 4 - grow.length) * 12, alt: '' })}</button>${last ? `<h1>${h}</h1>` : `<p>${s}</p>`}<span class="meta mrg-when">${recDay(x)}</span></li>`
      })
      .join('')}</ol></section>
      <section class="mrg-open"><h2 class="sr">두 모임 견주어 보기</h2>${recPageOf(c, l, a, b, 'recChA')}${recPageOf(c, l, b, a, 'recChB')}</section>
      <section class="mrg-rf"><header><h2 class="t2">나만의 회고</h2><span class="meta">${i('lock')}나만 볼 수 있어요</span></header>
        ${ai}
        ${
          edit
            ? `<label><span class="sr">두 모임 사이에 달라진 것</span><textarea class="lined" rows="4" maxlength="500" placeholder="두 모임 사이에 무엇이 달라졌나요?"${on({ act: 'recRfT' })}>${esc(t)}</textarea></label><p class="hint">둘 중 하나라도 이어 둔 것을 끊거나 피드백이 바뀌면 회고도 지워져요.${n > 440 ? ` <span class="num">${n} / 500</span>` : ''}</p>${c.db.rfBad ? alertLine('회고를 저장하지 못했어요.', '쓰던 글은 이 화면에 그대로 있어요.') : ''}<div class="btns">${btn(c.db.rfBad ? '다시 저장' : '회고 저장', { kind: 'red', act: 'recRfSave', v: key, off: !t.trim() })}${btn('그만두기', { act: 'recRfOff' })}</div>`
            : rf
              ? `<p class="lined mrg-kept">${esc(rf)}</p><div class="btns">${link('고치기', { icon: 'pen', act: 'recRfOn' })}${link('지우기', { next: false, act: 'layer', v: `recRfDel+${key.replace('+', '~')}` })}</div>`
              : `<p class="lined mrg-kept none">두 모임 사이에 무엇이 달라졌나요?</p><div class="btns">${btn('회고 쓰기', { kind: 'red', icon: 'pen', act: 'recRfOn' })}${c.db.aiQ ? '' : link('AI에게 질문 하나 받기', { next: false, act: 'layer', v: 'recAsk' })}</div>`
        }</section></div>`
  },
})
/* 무엇을 보내고 무엇을 보내지 않는지 보여 준 다음에만 보낸다 */
LAYER.recAsk = (c) => {
  const { a, b } = recPair(c),
    q = (x) =>
      `<blockquote class="mrg-send">“${RECFB[x].who.doyun.ev.a[1]}”<span class="meta">${recOrd(x)} 모임</span></blockquote>`
  return dialog(
    '이 두 말만 AI에게 보낼까요?',
    `${q(a)}${q(b)}<p class="body" style="margin-top:18px">말 속에 나온 이름도 그대로 보내요. 회고는 보내지 않아요. 받은 질문은 저장되지 않고 다른 사람에게 보이지도 않아요.</p>`,
    [btn('그만두기', { act: 'close' }), btn('두 말만 보내기', { kind: 'red', act: 'recAi', v: 'wait' })],
  )
}
LAYER.recRfDel = (c, k) =>
  dialog('회고를 지울까요?', '<p class="body">되돌릴 수 없어요. 두 모임의 피드백과 이어 둔 말은 그대로 남아요.</p>', [
    btn('그대로 두기', { act: 'close' }),
    btn('회고 지우기', { kind: 'red', act: 'recRfDrop', v: k }),
  ])
/* 쓰던 글이 있으면 그만둘 때도, 모임을 바꿀 때도 먼저 묻는다 */
LAYER.recRfKeep = (c, to) =>
  dialog(
    '쓰던 회고를 버릴까요?',
    `<p class="mrg-drop">${esc(c.db.rfT || '')}</p><p class="body" style="margin-top:14px">저장하지 않은 글이라 되돌릴 수 없어요.</p>`,
    [btn('계속 쓰기', { act: 'close' }), btn('쓰던 글 버리기', { kind: 'red', act: 'recRfLeave', v: to || 'x' })],
  )
const recRfClear = (c) => {
  c.db.rfOn = 0
  c.db.rfT = undefined
  c.db.rfBad = 0
}
const recRfAsk = (c, to) => {
  const { a, b } = recPair(c),
    t = String(c.db.rfT ?? '').trim()
  if (t && t !== (recRefl(c)[`${a}+${b}`] || '')) c.db.layer = ['recRfKeep', to]
  else ACTS.recRfLeave(c, to)
}
Object.assign(ACTS, {
  recRfLeave: (c, to) => {
    const [k, v] = to.split('~'),
      p = recPair(c)
    if (v) {
      c.db.chA = k === 'A' ? v : p.a
      c.db.chB = k === 'B' ? v : p.b
      c.db.aiQ = ''
    }
    recRfClear(c)
    c.db.layer = null
  },
  recChA: (c, v) => recRfAsk(c, `A~${v}`),
  recChB: (c, v) => recRfAsk(c, `B~${v}`),
  recRfOff: (c) => recRfAsk(c, 'x'),
  recRfOn: (c) => {
    c.db.rfOn = 1
  },
  recRfT: (c, v) => {
    c.db.rfT = v
    c.db.rfOn = 1
  },
  recRfSave: (c, k) => {
    const t = (c.db.rfT ?? '').trim()
    if (!t) return
    c.db.recRefl = { ...recRefl(c), [k]: t }
    recRfClear(c)
    c.db.toast = '회고를 저장했어요'
  },
  recRfDrop: (c, k) => {
    const r = { ...recRefl(c) }
    delete r[k.replace('~', '+')]
    c.db.recRefl = r
    recRfClear(c)
    c.db.layer = null
    c.db.toast = '회고를 지웠어요'
  },
  recAi: (c, v) => {
    c.db.layer = null
    c.db.aiQ = v
    clearTimeout(c.A.recAiT)
    if (v === 'wait')
      c.A.recAiT = setTimeout(() => {
        if (c.db.aiQ === 'wait') {
          c.db.aiQ = 'got'
          c.A.sync()
        }
      }, 1800)
  },
})
