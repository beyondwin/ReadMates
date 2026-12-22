// 모임 기록: 한 해가 책장 한 칸이다. 책등을 누르면 그 책이 표지를 보이며 앞으로 나온다.
const recUnder = (c, b) => {
  const raw = recRaw(c, b),
    s = recHl(c, b)[0]
  return `<div class="mrh-under"><div><h3 class="t1">${BOOK[b].t}</h3><p class="meta mrh-by">${BOOK[b].a}</p><p class="mrh-when">${recOrd(b)} 모임, ${recDay(b)}</p></div>
    ${raw ? `<p class="mrh-raw">${mark('wait', '기록 정리 중')}<span class="t3">요약과 피드백은 정리가 끝나면 올라와요. 질문 ${recNum(recAllQ(c, b).length)} 개와 한줄평은 먼저 읽을 수 있어요.</span></p>` : `<figure class="mrh-say">${av(s.p, 76, 60)}<blockquote>${s.t}</blockquote><figcaption class="meta">${P[s.p].name}</figcaption></figure>`}
    <div class="mrh-act">${btn(raw ? '먼저 읽기' : '기록 읽기', { kind: 'red', next: 1, act: 'recOpen', v: b })}${recDoc(c, b) && !recViewer(c) ? link('피드백 읽기', { act: 'recFb', v: b }) : ''}</div></div>`
}
const recRack = (c, y, list, pull, last, n) =>
  `<section class="mrh-rack" style="--n:${n}" aria-label="${y}년에 읽은 책"><h2 class="mrh-y">${y}</h2><div class="shelf scroll mrh-shelf">${list.map((b) => (b === pull ? `<span class="mrh-out"><button type="button"${on({ act: 'recOpen', v: b })} aria-label="${esc(BOOK[b].t)} 기록 읽기">${cover(b, { w: 270, mw: 134, alt: '' })}</button></span>` : spine(b, { act: 'recPull', v: b, icon: recDoc(c, b) ? 'letter' : 'book' }))).join('')}${last ? `<span class="sit"><img src="${ART.catsleep}" alt=""></span>` : ''}</div>${list.includes(pull) ? recUnder(c, pull) : ''}</section>`
screen('m-shelf', {
  role: 'member',
  tab: 'archive',
  name: '모임 기록',
  path: '/app/archive',
  times: ['prep', 'record', 'done', 'first'],
  states: [
    ['일곱 권', 'prep'],
    ['지난해 책을 꺼냈을 때', 'prep', 'pull=good'],
    ['기록을 정리하는 동안', 'record'],
    ['여덟 권', 'done'],
    ['첫 모임 전', 'first'],
    ['일부를 못 불러옴', 'prep', 'rackBad=1'],
  ],
  view(c) {
    const list = recBooks(c),
      pull = list.includes(c.db.pull) ? c.db.pull : list[0],
      years = [...new Set(list.map(recYear))]
    if (!list.length)
      return `<div class="in">${state(`첫 책이 꽂힐<br>${u('자리를 비워 뒀어요.')}`)}<section class="mrh-rack mrh-none"><div class="shelf mrh-shelf"><span class="mrh-slot"><b>1</b></span><span class="sit"><img src="${ART.catsleep}" alt=""></span></div><p class="lead">모임을 한 번 마치면 책과 그날 나눈 말이 여기에 꽂혀요.</p><div class="btns">${btn('홈으로', { go: 'm-home' })}</div></section></div>`
    return `<div class="in"><section class="mrh-head">${state(recRaw(c, list[0]) ? `여덟 번째 기록을<br>${u('정리하고 있어요.')}` : `${recNum(list.length)} 권을<br>${u('함께 읽었어요.')}`)}${btn('기록에서 찾기', { icon: 'search', go: 'm-archive' })}</section>
      ${years
        .map((y, k) =>
          c.db.rackBad && k
            ? `<section class="mrh-rack">${alertLine(`${y}년 책을 불러오지 못했어요.`, '위에 있는 책은 그대로 볼 수 있어요.', btn('다시 불러오기', { sm: 1, act: 'recRackFix' }))}</section>`
            : recRack(
                c,
                y,
                list.filter((b) => recYear(b) === y),
                pull,
                k === years.length - 1,
                Math.max(...years.map((v) => list.filter((b) => recYear(b) === v).length)),
              ),
        )
        .join('')}
      ${c.time === 'done' ? mtNextRow(c) : ''}
      <p class="mrh-hint meta">${i('letter')}편지가 그려진 책에는 피드백이 있어요</p></div>`
  },
})
ACTS.recPull = (c, v) => {
  c.db.pull = v
}
ACTS.recRackFix = (c) => {
  c.db.rackBad = 0
}

/* 찾기: 가장 큰 글자가 곧 검색칸이다 */
const RECKIND = [
  ['all', '모두'],
  ['meet', '모임'],
  ['q', '질문'],
  ['l', '한줄평'],
  ['r', '서평'],
  ['hl', '하이라이트'],
]
const recRx = (q) => {
  const t = q.replace(/\s+/g, '')
  return t ? new RegExp([...t].map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s*'), 'gi') : null
}
const recHits = (c, q) => {
  const rx = recRx(q),
    has = (t) => {
      rx.lastIndex = 0
      return rx.test(t)
    }
  return recBooks(c)
    .map((b) => {
      const r = REC[b],
        sum = recSum(c, b),
        hits = []
      if (has(BOOK[b].t) || has(BOOK[b].a) || (!recRaw(c, b) && (has(recPlain(r.h)) || sum.some(has))))
        hits.push({
          k: 'meet',
          t: has(BOOK[b].t) || has(BOOK[b].a) ? '' : has(recPlain(r.h)) ? recPlain(r.h) : sum.find(has),
        })
      if (!recRaw(c, b))
        recHl(c, b)
          .filter((x) => has(x.t) || has(P[x.p].name))
          .forEach((x) => hits.push({ k: 'hl', ...x }))
      recAllQ(c, b)
        .filter((x) => has(x.t) || (!recSee(c) && x.p === 'doyun' && x.th && has(x.th)) || has(P[x.p].name))
        .forEach((x) => hits.push({ k: 'q', ...x }))
      recLs(c, b)
        .filter((x) => has(x.t) || has(P[x.p].name))
        .forEach((x) => hits.push({ k: 'l', ...x }))
      recRs(c, b).forEach((x) => {
        const t = x.t.find(has) || (has(P[x.p].name) ? x.t[0] : '')
        if (t) hits.push({ k: 'r', p: x.p, t })
      })
      return { b, hits }
    })
    .filter((x) => x.hits.length)
}
const recLedger = (c, list) =>
  `<div class="rows">${list.map((b) => `<button type="button" class="mra-row"${on({ act: 'recOpen', v: b })}>${cover(b, { w: 74, mw: 62, alt: '' })}<b class="num">${BOOK[b].n}</b><span class="mra-t"><span class="t3">${BOOK[b].t}</span><span class="meta">${BOOK[b].a}</span></span><span class="mra-s">${recRaw(c, b) ? '기록을 정리하고 있어요' : recPlain(REC[b].h)}</span><span class="mra-d">${recDay(b)}${recDoc(c, b) && !recViewer(c) ? `<span class="meta">${i('letter')}피드백 있음</span>` : ''}</span>${i('next')}</button>`).join('')}</div>`
screen('m-archive', {
  role: 'member',
  tab: 'archive',
  name: '기록에서 찾기',
  path: '/app/archive?view=sessions',
  times: ['prep', 'done'],
  states: [
    ['모든 모임', 'prep'],
    ['문장으로 찾음', 'prep', 'aq=이름'],
    ['한 사람의 질문', 'prep', 'aq=김하늘,ak=q'],
    ['찾은 것이 없음', 'prep', 'aq=바다'],
  ],
  view(c) {
    const q = String(c.db.aq || ''),
      k = c.db.ak || 'all',
      y = +c.db.ay || 0,
      all = recBooks(c),
      inY = (b) => !y || recYear(b) === y,
      on1 = !!recRx(q)
    const found = on1 ? recHits(c, q).filter((x) => inY(x.b)) : [],
      n = (z) => found.reduce((a, x) => a + x.hits.filter((h) => z === 'all' || h.k === z).length, 0),
      show = found
        .map((x) => ({ ...x, hits: x.hits.filter((h) => k === 'all' || h.k === k) }))
        .filter((x) => x.hits.length),
      rx = recRx(q),
      hit = (t) => esc(t).replace(rx, (m) => `<em class="mra-hit">${m}</em>`)
    const years = [...new Set(all.map(recYear))],
      label = Object.fromEntries(RECKIND)
    const body = !on1
      ? years
          .filter((v) => !y || v === y)
          .map((v) =>
            sec(
              `${v}년`,
              recLedger(
                c,
                all.filter((b) => recYear(b) === v),
              ),
              { end: `<span class="meta">${recNum(all.filter((b) => recYear(b) === v).length)} 권</span>` },
            ),
          )
          .join('')
      : show.length
        ? `<div class="mra-found">${show
            .map((x) => {
              const open = c.db.aOpen === x.b,
                hs = x.hits.filter((h) => h.t),
                cut = open ? hs : hs.slice(0, 3),
                title = x.hits.some((h) => h.k === 'meet' && !h.t)
              return `<article class="mra-book"><button type="button" class="mra-head"${on({ act: 'recOpen', v: x.b })}>${cover(x.b, { w: 104, mw: 66, alt: '' })}<span><span class="t2">${title ? hit(BOOK[x.b].t) : BOOK[x.b].t}</span><span class="meta">${title ? hit(BOOK[x.b].a) : BOOK[x.b].a}</span><span class="meta">${recOrd(x.b)} 모임</span><span class="meta">${recDay(x.b, 1)}</span></span></button><div class="mra-hits">${cut.map((h) => (h.k === 'meet' ? `<div class="mra-sum"><p class="who">모임 요약</p><p class="body">${hit(h.t)}</p></div>` : recSlip({ p: h.p, t: h.t, at: `${label[h.k]}${h.at ? `, ${h.at}` : ''}` }, { hit, v: recViewer(c), f: 46, cls: h.k === 'r' ? 'long' : '' }))).join('')}${hs.length > 3 && !open ? link(`이 모임에서 ${recNum(hs.length - 3)} 개 더 보기`, { icon: 'plus', act: 'recMore', v: x.b }) : ''}</div></article>`
            })
            .join('')}</div>`
        : empty(
            'catsleep',
            `‘${esc(q.trim())}’${recJosa(q.trim(), '이', '가').slice(q.trim().length)} 들어간 글을 찾지 못했어요.`,
            '더 짧은 말이나 책 제목으로 다시 찾아 보세요.',
            btn('검색어 지우기', { act: 'recQuery', v: '' }),
          )
    return `<div class="in">${back('모임 기록', 'm-shelf')}<section class="mra-top"><h1 class="sr">기록에서 찾기</h1><label class="mra-field"><span class="sr">책, 사람, 문장으로 찾기</span><input type="text" value="${esc(q)}" placeholder="책, 사람, 문장으로 찾기" autocomplete="off"${on({ act: 'recQuery' })}>${q ? `<button type="button" aria-label="검색어 지우기"${on({ act: 'recQuery', v: '' })}>${i('close')}</button>` : i('search')}</label>
      <div class="mra-by">${
        on1
          ? tabs(
              RECKIND.filter(([z]) => z === 'all' || n(z) || z === k).map(([z, l]) => [
                z,
                l,
                { act: 'recKind', v: z, n: n(z) },
              ]),
              k,
            )
          : '<p class="meta mra-say">함께 나눈 질문과 한줄평, 서평, 모임 요약까지 찾아요.</p>'
      }<div class="years" role="group" aria-label="모임 연도">${[[0, '모든 해'], ...years.map((v) => [v, `${v}년`])].map(([v, l]) => `<button type="button" aria-pressed="${y === v}"${on({ act: 'recYearIs', v })}>${l}</button>`).join('')}</div></div></section>
      <div class="mra-body" aria-live="polite">${body}</div></div>`
  },
})
Object.assign(ACTS, {
  recQuery: (c, v) => {
    c.db.aq = v || ''
    c.db.aOpen = ''
    if (!v) c.db.ak = 'all'
  },
  recKind: (c, v) => {
    c.db.ak = v
    c.db.aOpen = ''
  },
  recYearIs: (c, v) => {
    c.db.ay = +v
  },
  recMore: (c, v) => {
    c.db.aOpen = v
  },
})
