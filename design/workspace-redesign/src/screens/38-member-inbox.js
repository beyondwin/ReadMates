// 받은 알림: 날짜별로 쌓인 편지. 안 읽은 편지는 봉해져 있고, 누르면 그 일이 있는 화면으로 간다.
/* 날짜와 문안은 호스트 화면의 ‘보낸 편지’와 같다. 서평 편지는 저절로 온다. 끝난 모임의 편지는 그 모임의 기록을 연다 */
const mtLetters = (c) => {
  const end = c.time === 'done',
    eight = end ? { go: 'm-session', b: 'fish' } : { go: 'm-now' },
    seven = { go: 'm-session', b: 'goethe' }
  return {
    ask9: { t: '아홉 번째 모임에 함께하시나요?', s: `${next9(c).date} 저녁 8시`, rsvp: 'rsvp9', go: 'm-now' },
    fb8: { t: '여덟 번째 모임의 피드백이 올라왔어요.', s: '나에게 남긴 말도 있어요', go: 'm-feedback', b: 'fish' },
    rv8: { t: '여덟 번째 모임에 새 서평이 올라왔어요.', s: BOOK.fish.t, go: end ? 'm-session' : 'm-line', b: 'fish' },
    eve8: {
      t: '30일 저녁 8시에 만나요.',
      s: c.time === 'day' ? '들어가는 단추는 이번 모임 화면에 있어요' : '모임 전날에 온 편지예요',
      ...eight,
    },
    ask8: { t: '여덟 번째 모임에 함께하시나요?', s: '12월 30일 수요일 저녁 8시, 온라인', rsvp: 'rsvp', ...eight },
    when8: { t: '12월 30일 저녁 8시에 만나요.', s: '질문은 29일까지 받아요', ...eight },
    next8: { t: `여덟 번째 책은 《${BOOK.fish.t}》예요.`, s: '12월 30일 수요일 저녁 8시에 만나요', ...eight },
    rv7: { t: '일곱 번째 모임에 새 서평이 올라왔어요.', s: BOOK.goethe.t, ...seven },
    fb7: {
      t: '일곱 번째 모임의 피드백이 올라왔어요.',
      s: '이 편지가 온 뒤에 피드백이 한 번 고쳐졌어요',
      go: 'm-feedback',
      b: 'goethe',
    },
    eve7: { t: '14일 저녁 8시에 만나요.', s: '모임 전날에 온 편지예요', ...seven },
    next7: { t: `일곱 번째 책은 《${BOOK.goethe.t}》예요.`, s: '5월 14일 목요일 저녁 8시에 만나요', ...seven },
    fix6: { t: '여섯 번째 모임의 기록을 고쳤어요.', s: BOOK.charlie.t, go: 'm-session', b: 'charlie' },
    fb6: { t: '여섯 번째 모임의 피드백이 올라왔어요.', s: BOOK.charlie.t, go: 'm-feedback', b: 'charlie' },
  }
}
const MT_WAY = [
    ['12월 15일 화요일', 'when8'],
    ['12월 1일 화요일', 'next8'],
  ],
  MT_FB7 = ['5월 17일 일요일', 'fb7']
const MT_DAYS = {
  first: [],
  prep: [['오늘', 'rv7'], ...MT_WAY, MT_FB7],
  day: [['어제', 'eve8'], ['12월 22일 화요일', 'rv7'], ...MT_WAY],
  after: [['오늘', 'rv8'], ['12월 29일 화요일', 'eve8'], ...MT_WAY],
  record: [['12월 31일 목요일', 'rv8'], ['12월 29일 화요일', 'eve8'], ...MT_WAY],
  done: [['어제', 'fb8'], ['12월 31일 목요일', 'rv8'], ['12월 29일 화요일', 'eve8'], ...MT_WAY],
}
const MT_OLD = [
  ['5월 13일 수요일', 'eve7'],
  ['4월 28일 화요일', 'next7'],
  ['4월 20일 월요일', 'fix6'],
  ['4월 18일 토요일', 'fb6'],
]
/* 호스트 시안에서 방금 보낸 편지: 받는 사람에 내가 있고 앱으로도 보냈으면 같은 문안으로 도착한다 */
const mtJust = (c) => {
  const x = c.db.peNew
  if (!x || x.k === 'ask' || x.ch === 'mail' || !x.to.includes(c.db.me)) return []
  const [t, s] = peWords(x.k, x.n, peMeetOf(c, x.n)),
    b = { 7: 'goethe', 8: 'fish' }[x.n]
  return [
    {
      id: `new${x.k}${x.n}`,
      t: t.replace(/<br>/g, ' '),
      s,
      ...({ feed: { go: 'm-feedback', b }, fix: { go: 'm-session', b } }[x.k] || { go: 'm-now' }),
    },
  ]
}
const mtMails = (c) => {
  const L = mtLetters(c),
    get = (k) => ({ id: k, ...L[k] }),
    fresh1 = meNew(c),
    list = !fresh1
      ? MT_DAYS[c.time]
      : c.time === 'prep'
        ? []
        : MT_DAYS[c.time].filter((x) => !MT_WAY.includes(x) && x[0] !== '12월 22일 화요일')
  if (c.db.rsvp === '' && !fresh1) c.db.ask8 = 1
  const now = [
    ...mtJust(c),
    ...(c.time === 'done' && c.db.made && c.db.askedAll ? [get('ask9')] : []),
    ...(c.time === 'prep' && c.db.ask8 ? [get('ask8')] : []),
  ]
  const old = c.db.older && !fresh1 ? [...(c.time === 'prep' ? [] : [MT_FB7]), ...MT_OLD] : [],
    days = [...list, ...(list.length ? old : [])]
      .filter(([, k]) => !(k === 'fb8' && c.db.quiet))
      .map(([d, k]) => [d, get(k)])
  if (now.length) days[0]?.[0] === '오늘' ? days[0].splice(1, 0, ...now) : days.unshift(['오늘', ...now])
  return days
}
/* 맨 위 두 통과 방금 온 편지가 새 편지다. 열어 보거나 편지에서 답하면 읽은 것이고, 종 숫자도 맞춘다 */
const mtNew = (c) => {
  const ids = mtMails(c).flatMap(([, ...m]) => m.map((x) => x.id)),
    late = ids.filter((x) => /^(ask|new)/.test(x)),
    said = { ask8: c.db.rsvp, ask9: c.db.rsvp9 }
  if (c.db.unread === 0 && !c.db.seen)
    c.db.seen = Object.fromEntries(ids.filter((x) => !late.includes(x)).map((x) => [x, 1]))
  return ids.slice(0, 2 + late.length).filter((x) => !(c.db.seen || {})[x] && !said[x])
}
screen('m-inbox', {
  role: 'member',
  tab: '',
  name: '받은 알림',
  path: '/app/notifications',
  times: ['prep', 'day', 'after', 'record', 'done', 'first'],
  states: [
    ['새 편지가 있을 때', 'prep'],
    ['참석 의사를 물을 때', 'prep', 'rsvp='],
    ['모두 읽었을 때', 'prep', 'unread=0'],
    ['피드백이 왔을 때', 'done'],
    ['받은 편지가 없을 때', 'first'],
    ['읽음 표시를 못 했을 때', 'prep', 'mailFail=1'],
  ],
  view(c) {
    const days = mtMails(c),
      un = mtNew(c),
      n = un.length
    if (!days.length)
      return `<div class="in">${onePage('crowmail', `아직 받은<br>${u('편지가 없어요.')}`, '다음 책과 모임, 피드백 소식이 오면 여기에 모여요.', btn('어떤 소식을 받을지 고르기', { go: 'm-notify' }))}</div>`
    const one = (m) => {
      const s = un.includes(m.id)
      return `<li class="mail-1 ${s ? 'sealed' : ''}"><button type="button" class="mail-go"${on({ act: 'mtOpen', v: `${m.id}+${m.go}+${m.b || ''}` })}>${mtEnv(!s)}<span class="grow"><span class="t3">${s ? '<span class="sr">새 편지, </span>' : ''}${m.t}</span><span class="meta">${m.s}</span></span>${i('next')}</button>${m.rsvp ? circle(RSVPL, c.db[m.rsvp], m.rsvp) : ''}</li>`
    }
    return `<div class="in">${mtTop({ back: false, say: n ? `새 편지가<br>${u(`${MTN[n]} 통`)} 있어요.` : `새로 온 편지를<br>${u('모두 읽었어요.')}`, art: 'crowmail', acts: [n ? btn('모두 읽은 것으로', { act: 'mtAll' }) : '', link('어떤 소식을 받을지 고르기', { go: 'm-notify' })] })}
      ${c.db.mailFail ? `<div class="mail-bad">${alertLine('읽은 표시를 남기지 못했어요.', '편지는 그대로 열어 볼 수 있어요.', btn('다시 하기', { sm: 1, act: 'mtAll' }))}</div>` : ''}
      <div class="mails-by-day">${days.map(([d, ...m]) => `<section><h2>${d}</h2><ul>${m.map(one).join('')}</ul></section>`).join('')}</div>${c.db.older || meNew(c) ? '' : `<div class="btns older">${btn('이전 편지 더 보기', { act: 'mtOlder' })}</div>`}</div>`
  },
})
Object.assign(ACTS, {
  mtOpen: (c, v) => {
    const [id, go, b] = v.split('+')
    if (b) c.db.sess = b
    c.db.seen = { ...(c.db.seen || {}), [id]: 1 }
    c.go(go)
  },
  mtOlder: (c) => {
    c.db.older = 1
  },
  mtAll: (c) => {
    c.db.seen = {
      ...(c.db.seen || {}),
      ...Object.fromEntries(mtMails(c).flatMap(([, ...m]) => m.map((x) => [x.id, 1]))),
    }
    c.db.mailFail = 0
    c.db.toast = '모두 읽은 것으로 표시했어요'
  },
})
