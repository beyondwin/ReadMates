// 다음 책 고르기: 호스트와 같은 후보 책장에서 책을 눌러 한 표를 준다. 내가 고른 책 제목에 동그라미를 친다. 표는 합계만 보인다.
const MT_VOTES = { voice: 1, light: 1, trip: 2 }
BOOK.sug = { t: '', a: '', c: 'plum', n: 9 }
/* 호스트의 투표 화면이 있으면 같은 후보와 같은 표 수를 쓴다. 누가 골랐는지는 가져오지 않는다 */
const mtPoll = (c) => {
  if (typeof peCands === 'function' && !c.db.peNext) return peCands(c).map(({ b, n }) => ({ b, n }))
  if (c.db.sugT) Object.assign(BOOK.sug, { t: c.db.sugT, a: c.db.sugA })
  return ['voice', 'light', 'trip', ...(c.db.sugT ? ['sug'] : [])].map((b) => ({
    b,
    n: (MT_VOTES[b] || 0) + (c.db.vote === b ? 1 : 0),
  }))
}
/* 받침에 맞는 끝맺음 */
const mtYeyo = (w) => {
  const k =
    String(w)
      .replace(/[^가-힣]/g, '')
      .slice(-1)
      .charCodeAt(0) - 0xac00
  return k >= 0 && k % 28 ? '이에요' : '예요'
}
screen('m-poll', {
  role: 'member',
  tab: 'now',
  name: '다음 책 고르기',
  path: '/app/book-polls',
  times: ['done', 'prep'],
  states: [
    ['고르기 전', 'done'],
    ['고른 뒤', 'done', 'vote=trip'],
    ['책을 추천한 뒤', 'done', 'vote=trip,sugT=겨울 정원의 지도,sugA=이서늘'],
    ['책 추천하기', 'done', 'layer=mtBook'],
    ['투표가 끝난 뒤', 'done', 'pollEnd=1'],
    ['책이 정해진 뒤', 'done', 'picked=1'],
    ['표가 더 적은 책으로 정했을 때', 'done', 'picked=1,pick=light,peWhy=겨울이 가기 전에 먼저 읽고 싶은 책이에요.'],
    ['새 모임이 열린 뒤', 'done', 'made=1'],
    ['이번 모임 중에 열렸을 때', 'prep', 'pollOn=1'],
    ['열린 투표가 없을 때', 'prep'],
    ['둘러보기 멤버', 'done', 'me=bom'],
  ],
  view(c) {
    const v = c.db.vote,
      end = c.db.pollEnd,
      list = mtPoll(c),
      all = list.reduce((a, x) => a + x.n, 0),
      top = (o) => `<div class="in">${mtTop({ ...o })}`
    if (meVis(c))
      return `<div class="in">${back('이번 모임', 'm-now')}${onePage('loupe', `투표는 정식 멤버가<br>${u('함께 해요.')}`, '김서우 님이 승인하면 다음 책을 고르고 추천할 수 있어요.', btn('이번 모임으로', { go: 'm-now' }))}</div>`
    if (c.time !== 'done' && !c.db.pollOn)
      return `<div class="in">${back('이번 모임', 'm-now')}${onePage('catsleep', `아직 열린<br>${u('투표가 없어요.')}`, '김서우 님이 후보를 올리면 여기에서 고를 수 있어요.', btn('함께 읽은 책 보기', { go: 'm-shelf' }))}</div>`
    if (c.db.made || c.db.picked) {
      const n = next9(c),
        k = BOOK[n.b],
        made = c.db.made,
        votes = [...list].sort((p, q) => q.n - p.n)
      return `<div class="in">${back('이번 모임', 'm-now')}<section class="chosen-9">${cover(n.b, { w: 300, mw: 190 })}<div><h1 class="state">아홉 번째 책은<br>${u(esc(k.t))}${mtYeyo(k.t)}.</h1><p class="lead">${esc(k.a)}. ${made ? `${n.date} 저녁 8시에 만나요.` : '1월 27일쯤 만날 예정이에요.'}</p>${c.db.peWhy ? `<blockquote class="why-9"><p class="t2">“${esc(c.db.peWhy)}”</p><p class="meta">표가 더 많은 책도 있었지만 이 책을 고른 이유예요.</p></blockquote>` : ''}<p class="body">투표와 참석은 따로예요. ${made ? '책을 골랐어도 참석 의사를 한 번 더 알려 주세요.' : '모임이 열리면 이번 모임에서 참석 의사를 알려 주세요.'}</p><div class="btns">${btn(made ? '참석 의사 알리기' : '이번 모임으로', { kind: made ? 'red' : '', next: 1, go: 'm-now' })}</div></div></section>
        ${sec('표는 이렇게 모였어요', rows(votes.map((x) => row({ t: esc(BOOK[x.b].t), s: esc(BOOK[x.b].a), end: x.n ? `${tally(x.n)}<span class="num">${x.n}표</span>` : '표가 없었어요' }))), { cls: 'votes-9' })}</div>`
    }
    const say = end
      ? `투표가 끝났어요.<br>${u('곧 책을 정해요.')}`
      : v
        ? `${u(esc(BOOK[v].t))}에<br>한 표를 줬어요.`
        : `1월에 읽을 책을<br>${u('골라 주세요.')}`
    const sub = end
      ? '김서우 님이 결과를 보고 읽을 책을 골라요. 누가 어떤 책을 골랐는지는 지웠어요.'
      : v
        ? `${mtTill(c)} 바꿀 수 있어요. 같은 책을 한 번 더 누르면 표를 거둬요.`
        : `책을 누르면 한 표가 들어가요. ${mtTill(c)} 바꿀 수 있어요.`
    const shelf = ballot(
      list.map((x) => ({ ...x, mine: x.b === v })),
      end
        ? { count: 1, art: 'catsleep' }
        : {
            count: 1,
            vote: 'mtVote',
            slots: list.length > 7 ? 0 : 1,
            add: ['책 추천하기', ['후보는 여덟 권까지예요'], 'mtBook'],
          },
    )
    return `${top({ say, sub, art: end ? '' : 'loupe' })}${shelf}
      <p class="body poll-note">${end ? `모두 ${all}표가 모였어요.` : all ? `지금까지 ${all}표가 모였어요. 누가 골랐는지는 보이지 않지만, 사람이 적어 표 수로 짐작할 수도 있어요.` : '아직 모인 표가 없어요. 누가 골랐는지는 아무에게도 보이지 않아요.'}</p></div>`
  },
})
LAYER.mtBook = (c) => {
  const bad = c.db.sugMiss,
    dup = !!c.db.sgT && mtPoll(c).some((x) => BOOK[x.b].t.replace(/\s/g, '') === c.db.sgT.replace(/\s/g, ''))
  return dialog(
    '어떤 책을 함께 읽고 싶어요?',
    [
      field('책 제목', {
        val: c.db.sgT,
        act: 'sgT',
        bad: dup ? '이미 후보에 있는 책이에요.' : bad && !c.db.sgT ? '책 제목을 적어 주세요.' : '',
      }),
      field('지은이', { val: c.db.sgA, act: 'sgA', bad: bad && !c.db.sgA ? '지은이를 적어 주세요.' : '' }),
      '<p class="meta" style="margin-top:22px">추천해도 내 표는 그대로예요. 누가 추천했는지는 보이지 않고, 올린 책은 고칠 수 없어요.</p>',
    ],
    [btn('그만두기', { act: 'close' }), btn('후보에 올리기', { kind: 'red', act: 'mtSug', off: dup })],
  )
}
Object.assign(ACTS, {
  mtVote: (c, v) => {
    c.db.vote = c.db.vote === v ? '' : v
    c.db.toast = c.db.vote ? '' : '표를 거뒀어요'
  },
  sgT: (c, v) => {
    c.db.sgT = v.slice(0, 255)
  },
  sgA: (c, v) => {
    c.db.sgA = v.slice(0, 255)
  },
  mtSug: (c) => {
    const t = (c.db.sgT || '').trim(),
      a = (c.db.sgA || '').trim()
    if (!t || !a) {
      c.db.sugMiss = 1
      return
    }
    if (c.db.sugT) c.db.peAdds = [...(c.db.peAdds || []), { t, a }]
    else Object.assign(c.db, { sugT: t, sugA: a })
    Object.assign(c.db, { sgT: '', sgA: '', sugMiss: 0, layer: null, toast: '추천한 책을 후보에 올렸어요' })
  },
})
