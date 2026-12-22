// 노트: 그날 나온 말 가운데 하나를 가장 크게 읽는다. 왼쪽 면은 남은 말, 오른쪽 면은 물었던 말.
const recBigs = (c, b) => [
  ...(recRaw(c, b) ? [] : recHl(c, b).map((x) => ({ ...x, k: '하이라이트' }))),
  ...recLs(c, b).map((x) => ({ ...x, k: '한줄평' })),
]
screen('m-notes', {
  role: 'member',
  tab: 'notes',
  name: '노트',
  path: '/app/notes',
  times: ['prep', 'record', 'done', 'first'],
  states: [
    ['가장 최근 모임', 'prep'],
    ['다른 책을 골랐을 때', 'prep', 'sess=winter'],
    ['질문만 볼 때', 'prep', 'noteTab=q'],
    ['기록을 정리하는 동안', 'record'],
    ['첫 모임 전', 'first'],
  ],
  view(c) {
    const list = recBooks(c),
      b = recSess(c),
      t = c.db.noteTab || 'all'
    if (!b)
      return `<div class="in">${state(`아직 나눈 말이<br>${u('없어요.')}`)}<p class="lead" style="margin-top:18px">첫 모임을 마치면 함께 나눈 질문과 한줄평이 여기에 모여요.</p><p style="margin-top:44px"><img src="${ART.catsleep}" alt="" style="width:240px"></p></div>`
    const qs9 = recAllQ(c, b),
      hl = recRaw(c, b) ? [] : recHl(c, b),
      ls = recLs(c, b),
      all = recBigs(c, b),
      k = (c.db.big || 0) % all.length,
      top = all[k],
      show = (z) => t === 'all' || t === z
    const big = hl.map((x, n) => ({ ...x, n })).filter((x) => x.n !== k),
      lines = ls.map((x, n) => ({ ...x, n: n + hl.length })).filter((x) => x.n !== k)
    const words = [
      ...(show('hl') ? big.map((x) => ({ ...x, cls: 'hl', k: '하이라이트' })) : []),
      ...(show('l') ? lines.map((x) => ({ ...x, cls: 'l', k: '한줄평' })) : []),
    ]
    return `<div class="in"><nav class="mrn-pick" aria-label="책 고르기"><div class="mrn-books scroll">${list.map((x) => (x === b ? `<span class="mrn-on" aria-current="true">${cover(x, { w: 92, mw: 70 })}</span>` : `<button type="button" class="mrn-b"${on({ act: 'recNote', v: x })} style="--h:${72 + ((BOOK[x].t.length * 13) % 26)}px;background:var(--c-${BOOK[x].c});color:${LIGHT[BOOK[x].c] ? 'var(--paper)' : 'var(--ink)'}" aria-label="${recOrd(x)} 모임, ${esc(BOOK[x].t)}"><b>${BOOK[x].n}</b></button>`)).join('')}</div>
      <p class="mrn-of"><span class="t3">${BOOK[b].t}</span><span class="meta">${recDay(b, recYear(b) !== 2026)}</span>${link('이날의 기록', { act: 'recOpen', v: b })}</p></nav>
      <section class="mrn-hero"><div><h1 class="state">${top.big || u(top.t)}</h1><p class="mrn-by"><b>${P[top.p].name}</b> 님의 ${top.k === '하이라이트' ? '말' : '한줄평'}${link('다른 말 크게 읽기', { act: 'recBig', v: k + 1 })}</p></div><img src="${ART[P[top.p].art]}" alt=""></section>
      ${tabs([['all', '모두', { act: 'recTab', v: 'all' }], ...(hl.length ? [['hl', '하이라이트', { act: 'recTab', v: 'hl', n: hl.length }]] : []), ['l', '한줄평', { act: 'recTab', v: 'l', n: ls.length }], ['q', '질문', { act: 'recTab', v: 'q', n: qs9.length }]], t)}
      <section class="mrn-pages ${t}">${words.length || t !== 'q' ? `<div class="mrn-l">${words.map((x) => `<button type="button" class="mrn-w ${x.cls}"${on({ act: 'recBig', v: x.n })} aria-label="${esc(P[x.p].name)} 님의 말 크게 읽기: ${esc(x.t)}">${av(x.p, x.cls === 'hl' ? 84 : 52, x.cls === 'hl' ? 60 : 46)}<span class="say">${x.t}</span><span class="who">${P[x.p].name}${recMe(x.p, recSee(c))} <span>${x.k}</span></span></button>`).join('')}</div>` : ''}
      ${show('q') ? `<div class="mrn-r">${t === 'all' ? '<h2 class="t2">그날의 질문</h2>' : ''}<div class="mrn-qs">${qs9.map((q) => recSlip(q, { v: recSee(c) })).join('')}</div></div>` : ''}</section>
      ${c.time === 'done' ? mtNextRow(c) : ''}</div>`
  },
})
ACTS.recTab = (c, v) => {
  c.db.noteTab = v
}
ACTS.recBig = (c, v, el) => {
  c.db.big = +v
  if (el?.classList.contains('mrn-w'))
    (c.A.box || document.scrollingElement)?.scrollTo?.({ top: 0, behavior: 'smooth' })
}
