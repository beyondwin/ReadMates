// 질문 진행 보기: 호스트가 고른 질문 하나를 모두가 같이 본다. 몇 번째인지, 다음이 무엇인지는 보여 주지 않는다.
const mtDisc = (p, f, m) =>
  `<span class="disc" style="--rd-d:${f}px;--rd-m:${m}px"><img src="${ART[P[p].art]}" alt=""></span>`
const mtSpot = (art) =>
  `<span class="disc r-spot" style="--rd-d:330px;--rd-m:132px"><img src="${ART[art]}" alt=""></span>`
screen('m-round', {
  role: 'member',
  tab: 'now',
  name: '지금 나누는 질문',
  path: '/app/sessions/:id/round',
  times: ['day', 'prep'],
  states: [
    ['질문을 나누는 중', 'day', 'rk=2'],
    ['내 질문 차례', 'day', 'rk=1'],
    ['시작하기 전', 'day'],
    ['질문을 다 나눈 뒤', 'day', 'roundOver=1'],
    ['한줄평까지 남긴 뒤', 'day', 'roundOver=1,line=이름을 잃어도 물고기는 헤엄치고 있었어요.'],
    ['연결이 끊겼을 때', 'day', 'rk=2,lost=1'],
    ['명단에 없는 멤버', 'day', 'rk=2,out=1'],
    ['모임 날이 아닐 때', 'prep'],
  ],
  view(c) {
    const r = roundOf(c),
      q = r === 'live' ? mtQs(c)[c.db.rk] || mtQs(c)[0] : null,
      mine = q && q.p === c.db.me,
      come = meCrew(c).filter((p) => rsvps(c)[p] === 'go')
    const wrap = (cls, body, foot) =>
      `<section class="stage mt-round ${cls}"><div class="in"><header>${back('이번 모임', 'm-now')}</header>${body}${foot ? `<footer>${foot}</footer>` : ''}</div></section>`
    if (meOut(c) || meVis(c))
      return wrap(
        'calm',
        `<div class="r-say"><h1 class="state">이번 모임 멤버만<br>볼 수 있어요.</h1><p class="lead">대신 모인 질문은 모두 읽을 수 있어요.</p><div class="btns">${btn('모든 질문 읽기', { go: 'm-questions' })}</div></div>${mtSpot('loupe')}`,
      )
    if (c.db.lost)
      return wrap(
        'calm',
        `<div class="r-say"><h1 class="state">연결이<br>잠시 끊겼어요.</h1><p class="lead">다시 연결하면 지금 나누는 질문이 보여요. 화상 모임은 그대로 이어져요.</p><div class="btns">${btn('다시 연결하기', { kind: 'red', act: 'mtBack' })}${f1(mtJoin(c))}</div><p class="r-rec">${MT_REC}</p></div>${mtSpot('online')}`,
      )
    if (r === 'over')
      return wrap(
        'calm',
        `<div class="r-say"><h1 class="state">${c.db.line ? '오늘의 한 문장을<br>남겼어요.' : '오늘 이야기에서<br>남은 한 문장은요?'}</h1><p class="lead">${c.db.line ? esc(c.db.line) : '질문 나누기는 마쳤어요. 기억이 또렷할 때 적어 두세요.'}</p><div class="btns">${c.db.line ? btn('이번 모임으로', { go: 'm-now' }) : btn('한줄평 쓰기', { kind: 'red', icon: 'pen', go: 'm-line' })}${btn('모든 질문 다시 읽기', { go: 'm-questions' })}</div></div>${mtSpot(c.db.line ? 'crowpen' : 'couple')}`,
      )
    if (c.time !== 'day')
      return wrap(
        'calm',
        `<div class="r-say"><h1 class="state">${c.time === 'prep' || c.time === 'first' ? '모임 날에<br>함께 봐요.' : '지금은 나누는<br>질문이 없어요.'}</h1><p class="lead">${c.time === 'prep' || c.time === 'first' ? '모임이 시작되면 모두가 같은 질문을 여기에서 봐요.' : '정리된 기록에서 나눈 이야기를 다시 읽을 수 있어요.'}</p><div class="btns">${btn('이번 모임으로', { go: 'm-now' })}</div></div>${mtSpot('catsleep')}`,
      )
    if (!r)
      return wrap(
        'wait',
        `<div class="r-say"><h1 class="state">곧 첫 질문이<br>여기에 떠요.</h1><p class="lead">김서우 님이 질문을 고르면 모두의 화면이 함께 바뀌어요.</p><div class="btns">${f1(mtJoin(c, 'red'))}${btn('모든 질문 읽기', { go: 'm-questions' })}</div></div><ul class="r-come" style="--n:${Math.min(come.length, 6)}">${come.map((p) => `<li>${mtDisc(p, 104, 56)}<span>${P[p].name}</span></li>`).join('')}</ul>`,
        `<p>${MT_REC}</p>`,
      )
    return wrap(
      'live',
      `<figure class="r-q ${[...q.t].length > 50 ? 'wordy' : ''}" aria-live="polite">${mtDisc(q.p, 232, 112)}<div><figcaption>${mine ? '내 질문이에요' : `${P[q.p].name} 님의 질문`}${q.at ? `<span>${q.at}</span>` : ''}</figcaption><h1>${q.b && q.t === `${q.a} ${q.b}` ? `${esc(q.a)}<br>${esc(q.b)}` : esc(q.t)}</h1></div></figure>`,
      `<p>김서우 님이 다음 질문으로 넘기면 이 화면도 바뀌어요.<span>${MT_REC}</span></p><div class="btns">${f1(mtJoin(c))}${btn('모든 질문 읽기', { go: 'm-questions' })}</div>`,
    )
  },
})
ACTS.mtBack = (c) => {
  c.db.lost = 0
}
