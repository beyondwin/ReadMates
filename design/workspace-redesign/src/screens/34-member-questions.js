// 모임 질문: 한 사람씩, 크게. 내 질문이 맨 앞에 오고 그 자리에서 고치러 간다.
const mtAsk = (c, q, o = {}) =>
  `<p class="aq ${o.now ? 'now' : ''}"><span class="aq-t">${esc(q.t)}</span><span class="aq-m">${q.at ? `<span class="meta">${q.at}</span>` : ''}${o.now ? mark('now', '지금 나누고 있어요') : ''}${o.edit != null ? link('고치기', { icon: 'pen', act: 'mtFix', v: String(o.edit) }) : ''}</span></p>`
screen('m-questions', {
  role: 'member',
  tab: 'now',
  name: '모임 질문',
  path: '/app/session/current?panel=board',
  times: ['prep', 'day', 'after', 'record', 'done'],
  states: [
    ['8일 전', 'prep'],
    ['내 질문을 다 올렸을 때', 'prep', 'q=2'],
    ['모임 날', 'day'],
    ['질문을 나누는 중', 'day', 'rk=2'],
    ['내가 아직 안 썼을 때', 'prep', 'q=0'],
    ['아무도 쓰지 않았을 때', 'prep', 'q=0,none=1'],
    ['둘러보기 멤버', 'prep', 'me=bom'],
  ],
  view(c) {
    const live = roundOf(c) === 'live' ? mtQs(c)[c.db.rk] : null,
      list = c.db.none ? [] : [...mtMine(c), ...mtOthers(c)],
      shut = c.time === 'record' || c.time === 'done'
    const has = (p) => list.some((q) => q.p === p),
      who = meTop(c).filter(has),
      rest = meTop(c).filter((p) => !has(p))
    const mineLeft = !shut && !meVis(c) && !meOut(c) && c.db.rsvp !== 'no' && mtMine(c).length < 2
    if (!list.length)
      return `<div class="in">${mtTop({ say: `첫 질문을<br>${u('기다리고 있어요.')}`, sub: '읽다가 멈춘 곳, 다시 묻고 싶은 것이면 무엇이든 좋아요.', art: 'crowpen', acts: [btn('첫 질문 쓰기', { kind: 'red', icon: 'pen', go: 'm-write' })] })}<div class="aq-end"><p class="t3">아직 아무도 쓰지 않았어요.</p><div class="seats">${meCrew(
        c,
      )
        .map((p) => face(p, { f: 62, mf: 42, wait: 1 }))
        .join('')}</div></div></div>`
    const n = MTN[list.length] || list.length,
      say =
        c.time === 'prep'
          ? `${u(`질문 ${n} 개`)}가<br>먼저 도착했어요.`
          : c.time === 'day'
            ? `오늘 나눌<br>${u(`질문 ${n} 개`)}예요.`
            : `이번에 모인<br>${u(`질문 ${n} 개`)}예요.`
    return `<div class="in">${mtTop({ say, art: 'ensemble', acts: [mineLeft ? btn(mtMine(c).length ? '하나 더 쓰기' : '질문 쓰기', { kind: 'red', icon: 'pen', go: 'm-write' }) : live ? btn('지금 질문 크게 보기', { kind: 'red', next: 1, go: 'm-round' }) : '', meVis(c) ? '' : link('한 사람씩 크게 보기', { go: 'm-home' })] })}
      <div class="asks">${who
        .map(
          (p) =>
            `<section class="asker">${face(p, { f: 108, mf: 60, on: live?.p === p, label: `${P[p].name}${p === c.db.me ? '<small class="me-tag">나</small>' : ''}` })}<div>${list
              .filter((q) => q.p === p)
              .map((q, x) => mtAsk(c, q, { now: live && live.t === q.t, edit: p === c.db.me && !shut ? x : null }))
              .join('')}</div></section>`,
        )
        .join('')}
      ${rest.length > 1 ? `<section class="asker rest many"><h2 class="t3">${shut || c.time === 'after' ? '남기지 않은 사람' : '아직 쓰지 않은 사람'}</h2><div class="seats">${rest.map((p) => face(p, { f: 62, mf: 42, wait: 1, label: `${P[p].name}${p === c.db.me ? '<small>나</small>' : ''}` })).join('')}</div></section>` : rest.map((p) => `<section class="asker rest">${face(p, { f: 84, mf: 54, wait: 1 })}<p class="body">${shut || c.time === 'after' ? '이번에는 질문을 남기지 않았어요.' : '아직 질문을 쓰지 않았어요.'}</p></section>`).join('')}</div></div>`
  },
})
ACTS.mtFix = (c, v) => {
  ACTS.mtEdit(c, v)
  c.go('m-write')
}
