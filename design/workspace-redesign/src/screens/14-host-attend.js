// 출석 확인: 누르면 도장이 찍히고, 도장이 찍힌 사람은 먹선 위에 앉는다.
const HS_SAID = { go: '온다고 했어요', maybe: '고민 중이라고 했어요', no: '못 온다고 했어요', '': '답이 없었어요' }
/* 초상 여섯이 한 줄. 일곱 명부터는 둘째 줄이 생긴다 */
const hsSeats = (ps, on, o = {}) =>
  `<div class="hs-seats">${ps.map((p) => face(p, { f: 160, mf: 96, act: o.act, v: p, pressed: !!on[p], stamp: '출석', label: `<b>${P[p].name}</b>${o.say ? `<small>${o.say(p)}</small>` : ''}` })).join('')}</div>`
const hsCame = (c) => CAST.filter((p) => c.db.came[p])
/* 시점을 건너뛰어 들어와도 온 사람의 도장이 찍혀 있게 한다 */
const hsStamps = (c) => {
  if (c.db.noone) {
    c.db.came = {}
    c.db.noone = 0
  }
  if (c.db.allcame || (c.time !== 'after' && c.time !== 'day' && !c.db.hsLate)) {
    CAST.forEach((p) => {
      if (rsvps(c)[p] === 'go') c.db.came[p] = 1
    })
    c.db.allcame = 0
    c.db.hsLate = 1
  }
}
/* 한줄평을 아직 쓰지 않은 사람: 멤버 화면에서 쓰면 줄어든다 */
const hsNoLine = (c) =>
  CAST.filter((p) => rsvps(c)[p] === 'go' || c.db.came[p]).filter(
    (p) => !LINES.some((l) => l.p === p) && !(p === 'doyun' && typeof c.db.line === 'string' && c.db.line),
  )

screen('h-attend', {
  role: 'host',
  tab: 'sessions',
  name: '출석 확인',
  path: '/app/host/sessions/:id/edit?section=attendance',
  times: ['after', 'day', 'record', 'done', 'prep'],
  states: [
    ['한 사람 남았어요', 'after'],
    ['아직 아무도', 'after', 'noone=1'],
    ['마감 전 확인', 'after', 'allcame=1,layer=hsClose'],
    ['저장하지 못했어요', 'after', 'afail=yujin'],
    ['명단에서 빠진 사람', 'after', 'hsOut=1'],
    ['마감한 뒤', 'after', 'allcame=1,closed=1'],
    ['모임 날', 'day', 'noone=1'],
    ['지난 회차', 'record'],
    ['모임 날이 되기 전', 'prep'],
  ],
  view(c) {
    if (c.time === 'prep')
      return `<div class="in">${hsRail(c, 'close')}${onePage('ensemble', `모임 날부터<br>${u('도장을 찍어요.')}`, `${mtMeet(c).day}에 온 사람을 누르면 출석 도장이 찍혀요. 그때까지는 참석 의사만 모아요.`, btn('누가 온다고 했는지 보기', { go: 'h-home' }))}</div>`
    hsStamps(c)
    const r = rsvps(c),
      came = hsCame(c),
      left = CAST.filter((p) => r[p] === 'go' && !c.db.came[p]),
      odd = came.filter((p) => r[p] !== 'go'),
      closed = c.db.closed || ['record', 'done'].includes(c.time),
      wait = hsNoLine(c)
    const say = closed
      ? `여덟 번째 모임을<br>${u('마감했어요.')}`
      : !came.length
        ? `${c.time === 'day' ? '오늘' : '어제'} 모임에<br>${u('누가 왔나요?')}`
        : left.length === 1
          ? `${u(P[left[0]].name + ' 님도')}<br>왔나요?`
          : left.length
            ? `${u(`${HS_CNT[left.length]} 분`)}의 도장이<br>남았어요.`
            : `${u(`${HS_CNT[came.length]} 분`)}이<br>함께했어요.`
    const sub = closed
      ? c.time === 'done'
        ? '출석은 지금도 고칠 수 있어요. 도장이 없는 사람에게는 피드백 소식을 보내지 않아요.'
        : '아직 아무것도 공개되지 않았어요. 출석은 여기서 계속 고칠 수 있어요.'
      : left.length || !came.length
        ? '온 사람을 누르면 출석 도장이 찍혀요. 누르는 대로 저장돼요.'
        : odd.length
          ? `${hsFew(odd)}은 ${odd.every((p) => r[p] === 'no') ? '못 온다고 했지만' : '온다고 답하지 않았지만'} 와 주셨어요.`
          : `${hsFew(CAST.filter((p) => !c.db.came[p])) || '모두'}${CAST.length > came.length ? '은 오지 않았어요.' : ' 오셨어요.'}`
    const act = closed
      ? c.time === 'after'
        ? btn('기록 쓰기', { kind: 'red', next: 1, go: 'h-record' })
        : ''
      : btn('마감하기', { kind: came.length && c.time !== 'day' ? 'red' : '', act: 'layer', v: 'hsClose' })
    return `<div class="in">${hsRail(c, 'close')}<section class="hs-att"><div class="hs-att-top">${state(say)}<p class="lead">${sub}</p></div><div class="hs-att-do btns">${act}</div>
      ${c.db.afail ? alertLine(`${P[c.db.afail].name} 님의 출석을 저장하지 못했어요.`, '다른 사람의 도장은 모두 저장했어요.', btn('다시 저장', { sm: 1, act: 'hs-retry' })) : ''}
      ${hsSeats(CAST, c.db.afail ? { ...c.db.came, [c.db.afail]: 0 } : c.db.came, { act: 'hs-stamp', say: (p) => ((c.db.came[p] && r[p] !== 'go') || (left.length === 1 && left[0] === p && came.length && !closed) ? mark('warn', HS_SAID[r[p] || '']) : HS_SAID[r[p] || '']) })}
      ${left.length > 1 ? `<div class="hs-att-all">${link(`온다고 한 ${HS_CNT[CAST.filter((p) => r[p] === 'go').length]} 분 모두 찍기`, { icon: 'tick', act: 'hs-all' })}</div>` : ''}
      ${c.db.hsOut ? `<p class="hs-out">${av('yeoreum', 40, 38)}<span>오여름 님은 이번 모임 명단에서 빠져 있어요.</span>${link('멤버에서 다시 넣기', { go: 'h-members' })}</p>` : ''}</section>
      ${wait.length && c.time !== 'day' ? `<section class="hs-wait"><span class="hs-wait-who">${wait.map((p) => face(p, { f: 84, mf: 64, wait: 1, label: P[p].name })).join('')}</span><div><p class="t2">아직 한줄평을 쓰지 않았어요.</p><p class="body">마감한 뒤에도 쓸 수 있어요.</p></div>${c.db.lineAsked ? mark('done', '부탁했어요') : btn('한줄평 부탁하기', { icon: 'letter', act: 'layer', v: 'hsAskLine' })}</section>` : ''}</div>`
  },
})
ACTS['hs-stamp'] = (c, p) => {
  c.db.came = { ...c.db.came, [p]: c.db.came[p] ? 0 : 1 }
  if (c.db.closed || c.time === 'record' || c.time === 'done')
    c.db.toast = `${P[p].name} 님의 출석을 ${c.db.came[p] ? '적었어요' : '지웠어요. 피드백 소식은 보내지 않아요'}`
}
ACTS['hs-all'] = (c) => {
  const r = rsvps(c)
  c.db.came = { ...c.db.came, ...Object.fromEntries(CAST.filter((p) => r[p] === 'go').map((p) => [p, 1])) }
}
ACTS['hs-retry'] = (c) => {
  const p = c.db.afail
  c.db.came = { ...c.db.came, [p]: 1 }
  c.db.afail = ''
  c.db.toast = `${P[p].name} 님의 출석을 저장했어요`
}
ACTS['hs-close'] = (c) => {
  c.db.closed = 1
  c.db.layer = null
  c.db.toast = '여덟 번째 모임을 마감했어요'
}
LAYER.hsClose = (c) => {
  const r = rsvps(c),
    came = hsCame(c),
    odd = CAST.filter((p) => r[p] === 'go' && !c.db.came[p])
  return dialog(
    '여덟 번째 모임을 마감할까요?',
    [
      `<div class="hs-close-who">${came.length ? pile(came) : ''}<p class="t3">${came.length ? `${hsKo(came)} 님이 왔어요.` : '도장이 찍힌 사람이 없어요.'}</p></div>`,
      odd.length
        ? `<p class="hs-close-odd">${i('incident')}<span>${names(odd)}은 온다고 했는데 도장이 없어요. 오지 않은 것으로 남아요.</span></p>`
        : '',
      effects([
        ['lock', '참석 의사와 질문을 더 고칠 수 없어요.'],
        ['lock', '쓰다 만 질문 초안은 지워져요.'],
        ['lock', '다시 열 수 없어요.'],
        ['', '아무것도 공개되지 않고 알림도 나가지 않아요.'],
        ['', '출석은 고칠 수 있고, 한줄평도 계속 받아요.'],
      ]),
    ],
    [btn('조금 더 볼게요', { act: 'close' }), btn('마감하기', { kind: 'red', act: 'hs-close' })],
  )
}
