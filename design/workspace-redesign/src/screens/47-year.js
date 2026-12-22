// 올해 결산: 포스터 한 장. 가장 큰 숫자가 그해의 책과 같은 선 위에 같은 키로 선다.
screen('m-year', {
  role: 'member',
  tab: 'me',
  name: '올해 결산',
  path: '/app/me/reading?view=year',
  times: ['done', 'prep', 'first'],
  states: [
    ['올해', 'done'],
    ['지난해', 'done', 'yr=2025'],
    ['12월 모임 전', 'prep'],
    ['첫 모임 전', 'first'],
  ],
  view(c) {
    const years = [...new Set(recMineBooks(c).map(recYear))],
      y = years.includes(c.db.yr) ? c.db.yr : years[0],
      top = recBack(c, 'm-me')
    if (!y)
      return `<div class="in">${top}${onePage('catsleep', `첫 결산을<br>${u('기다리고 있어요.')}`, '모임에 한 번 다녀오면 그해의 책과 내가 쓴 말이 여기에 모여요.', btn('이번 모임으로', { next: 1, go: 'm-now' }))}</div>`
    const Y = recYearOf(c, y),
      n = Y.bs.length,
      lines = Y.bs.map((b) => ({ b, l: recLine(c, b) })).filter((x) => x.l),
      k = (c.db.yrK || 0) % (lines.length || 1),
      say = lines[k],
      this1 = y === years[0]
    const row1 = (v, t, o) =>
      v
        ? `<button type="button" class="mry-1"${on(o)}><span class="mry-t">${tally(v).replace(`${v}표`, `${v}번`)}</span><span class="mry-s">${t}</span>${i('next')}</button>`
        : ''
    return `<div class="in"><div class="mry-bar">${top}${years.length > 1 ? `<div class="years" role="group" aria-label="연도">${years.map((v) => `<button type="button" aria-pressed="${v === y}"${on({ act: 'recYr', v })}>${v}년</button>`).join('')}</div>` : ''}</div>
      <section class="mry-poster"><h1><span class="sr">${y}년에 </span><b>${n}</b><span>권을<br>함께<br>읽었어요.</span></h1>${n < 4 ? `<img src="${ART.catsleep}" alt="">` : ''}<div class="shelf scroll mry-shelf">${Y.bs.map((b) => spine(b, { act: 'recOpen', v: b, h: 366 + ((BOOK[b].t.length * 19) % 56), icon: recDoc(c, b) ? 'letter' : 'book' })).join('')}</div></section>
      ${say ? `<section class="mry-say"><img src="${ART[P[c.db.me].art]}" alt=""><div><blockquote>${say.l.t}</blockquote><p><span class="meta">${recDay(say.b)}, 《${BOOK[say.b].t}》</span>${lines.length > 1 ? link('다른 문장 보기', { act: 'recYrK', v: k + 1 }) : ''}</p></div></section>` : ''}
      <section class="mry-count" aria-label="${y}년에 한 일">${row1(Y.all.length, `${recNum(Y.all.length)} 권은 끝까지 읽었어요.`, { go: 'm-shelf' })}${row1(Y.q, `${recNum(Y.q)} 번 물었어요.`, { act: 'recYrGo', v: 'q' })}${row1(Y.l.length, `${recNum(Y.l.length)} 문장에 밑줄을 그었어요.`, { go: 'm-lines' })}</section></div>`
  },
})
Object.assign(ACTS, {
  recYr: (c, v) => {
    c.db.yr = +v
    c.db.yrK = 0
  },
  recYrK: (c, v) => {
    c.db.yrK = +v
  },
  recYrGo: (c, v) => {
    c.db.wrTab = v
    c.go('m-writings')
  },
})
