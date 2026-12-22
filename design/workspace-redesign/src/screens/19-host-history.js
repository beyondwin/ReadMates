// 변경 기록: 날마다 무엇을 바꿨는지 한 문장씩. 바뀐 것의 생김새(책, 얼굴과 도장, 달력)가 앞에 온다.
const hsLog = (c) => {
  if (c.db.hnone) return []
  const x = hsVal(c),
    link = c.db.link || ['record', 'done'].includes(c.time),
    late = ['record', 'done'].includes(c.time),
    moved = !late && !hsNine(c) && (x.d !== 30 || x.m !== 12 || x.s !== 40)
  return [
    ...(c.time === 'done'
      ? [
          [
            '1월 4일 월요일',
            {
              id: 'v2',
              k: 'book',
              at: '오전 9시 20분',
              t: '요약을 고쳐서 다시 전했어요',
              s: '멤버가 지금 읽는 기록이에요',
              live: 1,
            },
          ],
          [
            '1월 3일 일요일',
            {
              id: 'v1',
              k: 'book',
              at: '오전 10시',
              t: '기록을 처음 전했어요',
              s: '요약, 하이라이트, 한줄평, 피드백, 읽을 사람',
              old: 1,
            },
          ],
        ]
      : []),
    ...(late
      ? [
          [
            '12월 31일 목요일',
            { id: 'a2', k: 'who', who: ['yunseo'], at: '오전 9시 14분', t: '송윤서 님의 출석을 적었어요' },
            {
              id: 'a1',
              k: 'who',
              who: ['seowoo', 'doyun', 'yujin', 'haneul'],
              at: '오전 9시 12분',
              t: '김서우, 안도윤, 최유진, 김하늘 님의 출석을 적었어요',
            },
          ],
        ]
      : []),
    ...(moved ? [['오늘', { id: 'm1', k: 'calendar', at: '방금', t: '날짜와 시간을 바꿨어요' }]] : []),
    ...(link
      ? [
          [
            late ? '12월 22일 화요일' : '오늘',
            { id: 'l1', k: 'video', at: late ? '저녁 9시 10분' : '방금', t: '화상 모임 링크를 넣었어요' },
          ],
        ]
      : []),
    ['12월 8일 화요일', { id: 't1', k: 'time', at: '저녁 7시 40분', t: '시작 시간과 끝나는 시간을 바꿨어요' }],
    [
      '12월 1일 화요일',
      { id: 's1', k: 'people', at: '저녁 8시 30분', t: '누가 볼 수 있는지 바꿨어요' },
      { id: 'b1', k: 'cover', at: '저녁 8시 12분', t: '책 제목과 지은이를 적었어요' },
    ],
  ]
}
const hsLogArt = (x) =>
  x.k === 'book' || x.k === 'cover'
    ? cover('fish', { w: 54, mw: 46, alt: '' })
    : x.k === 'who'
      ? av(x.who[0], 58, 50)
      : `<span class="hs-log-i">${i(x.k)}</span>`
screen('h-history', {
  role: 'host',
  tab: 'sessions',
  name: '변경 기록',
  path: '/app/host/sessions/:id/edit?section=history',
  times: ['done', 'prep', 'record'],
  states: [
    ['기록을 고친 뒤', 'done'],
    ['초안을 만들기 전 확인', 'done', 'layer=hsRestore'],
    ['초안을 만들지 못했어요', 'done', 'hfail=1'],
    ['출석까지 적은 뒤', 'record'],
    ['모임 준비 중', 'prep'],
    ['방금 링크를 넣었어요', 'prep', 'link=1'],
    ['아직 바뀐 것이 없어요', 'prep', 'hnone=1'],
  ],
  view(c) {
    const log = hsLog(c),
      top = log[0]?.[1],
      more = c.db.hmore || log.length < 5,
      show = more ? log : log.slice(0, 4)
    if (!top)
      return `<div class="in">${hsRail(c, 'open')}${back('모임 정보', 'h-info')}${onePage('crowpen', `아직 바뀐 것이<br>${u('없어요.')}`, '날짜나 출석, 기록을 고치면 언제 누가 바꿨는지 여기에 남아요.')}</div>`
    const say = {
      v2: `오늘 아침에<br>${u('요약을 고쳤어요.')}`,
      a2: `마지막으로<br>${u('출석을 적었어요.')}`,
      l1: `방금 화상 모임<br>${u('링크를 넣었어요.')}`,
      m1: `방금 날짜와<br>${u('시간을 바꿨어요.')}`,
      t1: `마지막으로<br>${u('시간을 바꿨어요.')}`,
    }[top.id]
    const one = (x) =>
      `<div class="hs-log">${hsLogArt(x)}<div><p class="t3">${x.t}</p>${x.s ? `<p class="hs-log-s">${x.s}</p>` : ''}<p class="meta">김서우, ${x.at}</p></div>${x.live ? mark('done', '지금 읽는 기록') : x.old ? link('이때 글로 초안 만들기', { icon: 'pen', act: 'layer', v: 'hsRestore' }) : x.k === 'who' ? `<span class="hs-log-who" aria-hidden="true">${x.who.map((p) => av(p, 34, 30)).join('')}</span>` : ''}</div>`
    return `<div class="in">${hsRail(c, 'open')}<section class="hs-hist-top">${back('모임 정보', 'h-info')}${state(say)}</section>
      ${c.db.hfail ? alertLine('초안을 만들지 못했어요.', '그사이 다른 초안이 생겼어요. 지금 멤버가 읽는 기록은 그대로예요.', btn('그 초안 보기', { sm: 1, act: 'hs-fix', v: 'fish' })) : ''}
      <ol class="hs-days">${show.map(([d, ...xs]) => `<li><h2 class="t2">${d}</h2><div>${xs.map(one).join('')}</div></li>`).join('')}</ol>${more ? '' : `<div class="btns hs-hist-more">${btn('이전 기록 더 보기', { act: 'hs-more' })}</div>`}</div>`
  },
})
ACTS['hs-more'] = (c) => {
  c.db.hmore = 1
}
ACTS['hs-restore'] = (c) => {
  c.db.rdirty = 1
  c.db.recOf = ''
  c.db.layer = null
  c.db.nextToast = '1월 3일에 전한 글로 초안을 만들었어요'
  c.go('h-record')
}
LAYER.hsRestore = () =>
  dialog(
    '1월 3일에 전한 글로<br>초안을 만들까요?',
    effects([
      ['pen', '그때의 요약, 하이라이트, 한줄평, 피드백이 새 초안이 돼요.'],
      ['', '멤버가 읽는 기록은 그대로예요. 초안을 반영해야 바뀌어요.'],
      ['', '알림은 나가지 않아요.'],
    ]),
    [btn('그대로 두기', { act: 'close' }), btn('초안 만들기', { kind: 'red', act: 'hs-restore' })],
  )
