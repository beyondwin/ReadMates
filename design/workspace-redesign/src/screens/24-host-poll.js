// 다음 책 고르기: 후보가 먹선 위에 서고, 책 위에 바를 정으로 표가 쌓인다. 누가 골랐는지는 호스트에게도 보이지 않는다.
const PE_VOTES = { voice: 1, light: 1, trip: 2 }
const peJosa = (w, a, b) => {
  const k =
    String(w)
      .replace(/[^가-힣]/g, '')
      .slice(-1)
      .charCodeAt(0) - 0xac00
  return k >= 0 && k % 28 ? a : b
}
const peRo = (w) => {
  const k =
    String(w)
      .replace(/[^가-힣]/g, '')
      .slice(-1)
      .charCodeAt(0) - 0xac00
  return k >= 0 && k % 28 && k % 28 !== 8 ? '으로' : '로'
}
const peDate = (v) => {
  const [m, d] = v.split('.').map(Number)
  return `${m}월 ${d}일 ${DAYNAME[new Date(2027, m - 1, d).getDay()]}요일`
}
/* 지금 투표가 어디쯤인가 */
const pePollAt = (c) =>
  c.db.peNext
    ? 'draft'
    : c.db.made
      ? 'made'
      : c.db.picked
        ? 'picked'
        : c.time === 'done' || c.db.pollOn
          ? c.db.pollEnd
            ? 'choose'
            : 'open'
          : 'draft'
const peCands = (c) => {
  const at = pePollAt(c),
    none = c.time !== 'done',
    cut = (c.db.peDrop || '').split(' '),
    base =
      c.db.peNext || (c.time === 'first' && !c.db.peAdds) ? [] : c.time === 'first' ? [] : ['voice', 'light', 'trip']
  const more = (c.db.peAdds || []).map((x, n) => {
    const k = `peAdd${n}`
    BOOK[k] = { t: x.t, a: x.a, c: ['plum', 'clay', 'forest', 'brick', 'mustard'][n % 5], n: 9 }
    return k
  })
  if (c.db.sugT && at !== 'draft') {
    BOOK.sug = { t: c.db.sugT, a: c.db.sugA, c: 'plum', n: 9 }
    more.unshift('sug')
  }
  const mine = c.db.peMyVote ?? (none ? '' : 'trip')
  return [...base, ...more]
    .filter((b) => !cut.includes(b))
    .map((b) => ({
      b,
      mine: b === mine,
      n: (none ? 0 : (PE_VOTES[b] || 0) - (b === 'trip' ? 1 : 0)) + (b === mine ? 1 : 0) + (c.db.vote === b ? 1 : 0),
    }))
}
const peTop = (list) => {
  const m = Math.max(...list.map((x) => x.n))
  return m ? list.filter((x) => x.n === m).map((x) => x.b) : []
}
const peBk = (b) => `《${esc(BOOK[b].t)}》`
/* 제목에서 책 이름과 조사가 떨어지지 않게 붙인다 */
const peTi = (b, tail) => `${u(peBk(b))}\u2060${tail}`
const PE_ADD = ['후보 더하기', ['여덟 권까지 올릴 수 있어요', '두 권부터 투표할 수 있어요'], 'peBook']
screen('h-poll', {
  role: 'host',
  tab: 'home',
  name: '다음 책 고르기',
  path: '/app/book-polls',
  times: ['prep', 'done', 'first'],
  states: [
    ['투표 중', 'done'],
    ['후보를 모을 때', 'prep'],
    ['후보 더하기', 'prep', 'layer=peBook'],
    ['막 열었을 때', 'prep', 'pollOn=1'],
    ['나란히 앞설 때', 'done', 'vote=voice'],
    ['투표를 마치기 전에', 'done', 'layer=peEnd'],
    ['책을 고를 때', 'done', 'pollEnd=1'],
    ['다른 책을 고를 때', 'done', 'pollEnd=1,pePick=light'],
    ['정하기 전에', 'done', 'pollEnd=1,layer=peDecide'],
    ['책을 정한 뒤', 'done', 'picked=1,pick=trip'],
    ['모임을 연 뒤', 'done', 'made=1'],
    ['그사이 표가 바뀌었을 때', 'done', 'pollEnd=1,pollBad=409'],
    ['투표를 열지 못했을 때', 'prep', 'pollBad=1'],
    ['첫 책을 고를 때', 'first'],
  ],
  view(c) {
    const at = pePollAt(c),
      list = peCands(c),
      all = list.reduce((a, x) => a + x.n, 0),
      top = peTop(list),
      crew = peCrew(c).length,
      end = c.db.peEndAt || '1.8',
      read = c.db.peReadAt || '1.27',
      nth = c.db.peNext ? '열 번째' : c.time === 'first' ? '첫' : '아홉 번째'
    const bad =
      c.db.pollBad === 409
        ? alertLine('그사이 표가 바뀌었어요.', '새 결과를 불러왔어요. 한 번 더 보고 정해 주세요.')
        : c.db.pollBad
          ? alertLine('투표를 열지 못했어요.', '올린 후보와 날짜는 그대로 있어요. 연결을 확인해 주세요.')
          : ''
    const page = (b) => `<div class="in">${back('모임 운영', 'h-home')}${f1(b)}</div>`
    if (at === 'draft') {
      const n = list.length
      return page([
        `<div class="pe-top">${state(n ? `후보 ${u(`${PE_N[n]} 권으로`)}<br>투표를 열까요?` : `${nth} 책을<br>${u('함께 골라 볼까요?')}`)}<p class="lead">${n ? '멤버마다 한 표씩, 읽고 싶은 책을 골라요. 정하는 건 마지막에 호스트가 해요.' : '읽고 싶은 책을 두 권 이상 올려 주세요. 멤버마다 한 표씩 골라요.'}</p></div>`,
        ballot(list, {
          slots: n > 7 ? 0 : Math.max(2, n + 1),
          add: PE_ADD,
          cut: 'peDropBook',
          art: n < 2 ? 'girlpen' : '',
        }),
        bad,
        `<section class="pe-when">${field('언제까지 투표해요', { pick: `${peDate(end)} 밤`, icon: 'calendar', act: 'layer', v: 'peDay+end' })}${field('언제까지 읽어요', { pick: peDate(read), icon: 'calendar', act: 'layer', v: 'peDay+read' })}<div>${btn(c.db.pollBad ? '다시 열기' : '투표 열기', { kind: 'red', act: 'pePollOpen', off: n < 2 })}</div></section>`,
        `<p class="meta pe-foot">${n < 2 ? '후보가 두 권이 되면 열 수 있어요.' : '연 뒤에는 후보를 빼거나 날짜를 바꿀 수 없어요. 책을 더 올리는 건 멤버도 할 수 있어요.'}</p>`,
      ])
    }
    if (at === 'open') {
      const lead =
        top.length === 1
          ? `${peTi(top[0], peJosa(BOOK[top[0]].t, '이', '가'))}<br>앞서고 있어요.`
          : top.length
            ? `${u(`${PE_N[top.length]} 권이 나란히`)}<br>앞서고 있어요.`
            : `${u('투표를 열었어요.')}<br>아직 표가 없어요.`
      return page([
        `<section class="pe-poll-top"><div>${state(lead)}<p class="lead">${all ? `${PE_N[crew]} 명 가운데 ${PE_N[all]} 명이 골랐어요. ` : '멤버에게 저절로 알려지지 않으니 투표 주소를 보내 주세요. '}${peDate(end).replace(/ .요일/, '')} 밤까지 받아요.</p></div><div class="btns">${all ? btn('투표 마치고 책 정하기', { kind: 'red', act: 'layer', v: 'peEnd' }) + btn('투표 주소 복사', { act: 'toast', v: '투표 주소를 복사했어요' }) : btn('투표 주소 복사', { kind: 'red', act: 'toast', v: '투표 주소를 복사했어요' })}</div></section>`,
        bad,
        ballot(list, { count: 1, slots: list.length > 7 ? 0 : 1, add: PE_ADD }),
        `<div class="cols">${sec('내 한 표', [
          peCircle(
            '내 한 표',
            list.map((x) => [x.b, esc(BOOK[x.b].t)]),
            list.find((x) => x.mine)?.b,
            'peVote',
          ),
          '<p class="body">호스트도 한 표예요. 한 번 더 누르면 거둬요.</p>',
        ])}${sec('이 투표는', rows(row({ t: '누가 골랐는지는 보이지 않아요', s: '표 수만 보여요. 마치면 누가 골랐는지는 지워요' }), row({ t: `${peDate(read).replace(/ .요일/, '')}까지 읽을 책이에요`, s: '모임을 만들 때 이 날짜를 먼저 넣어 둬요' })))}</div>`,
      ])
    }
    if (at === 'choose') {
      const cur = c.db.pePick || (top.length === 1 ? top[0] : ''),
        why = cur && all && !top.includes(cur)
      return page([
        `<div class="pe-top">${state(cur ? `${peTi(cur, peRo(BOOK[cur].t))}<br>정할까요?` : `투표가 끝났어요.<br>${u('어느 책으로 할까요?')}`)}<p class="lead">${top.length === 1 ? `${PE_N[all]} 표가 모였고, ${peBk(top[0])}${peJosa(BOOK[top[0]].t, '이', '가')} 가장 많아요. 다른 책을 골라도 돼요.` : !all ? '모인 표가 없어요. 책을 눌러 직접 골라 주세요.' : `${PE_N[all]} 표가 모였고, ${PE_N[top.length]} 권이 표가 같아요. 책을 눌러 골라 주세요.`}</p></div>`,
        bad,
        ballot(list, { count: 1, pick: cur || '-' }),
        `<section class="pe-decide ${why ? '' : 'bare'}">${why ? field('표가 더 많은 책이 있어요. 왜 이 책인가요?', { area: 1, rows: 2, val: c.db.peWhy || '', ph: '예: 지난번에 미뤄 둔 책이라 이번에 먼저 읽고 싶어요.', act: 'peWhy', bad: c.db.peWhyNo ? '고른 이유를 적어 주세요.' : '', hint: '정한 책과 함께 멤버에게 보여요.' }) : ''}<div class="btns">${btn('이 책으로 정하기', { kind: 'red', act: 'peToDecide', off: !cur })}</div></section>`,
      ])
    }
    const b = next9(c).b,
      x = list.find((y) => y.b === b),
      rest = list.filter((y) => y.b !== b).sort((p, q) => q.n - p.n),
      made = at === 'made'
    return page([
      `<section class="pe-won"><div>${state(`아홉 번째 책은<br>${peTi(b, peJosa(BOOK[b].t, '이에요', '예요'))}.`)}<p class="lead">${made ? `${next9(c).date} 저녁 8시에 만나요.` : '멤버 화면에 바로 보여요. 알림은 저절로 나가지 않아요.'}</p>${c.db.peWhy ? `<p class="pe-why">“${esc(c.db.peWhy)}”</p>` : ''}
      <div class="btns">${made ? (c.db.askedAll ? btn('아홉 번째 모임 보기', { next: 1, go: 'h-home' }) + mark('done', '참석할 수 있는지 물었어요') : btn('참석할 수 있는지 묻기', { kind: 'red', icon: 'letter', act: 'peAskNine' }) + link('아홉 번째 모임 보기', { go: 'h-home' })) : c.db.draft9 ? btn('초안 이어서 고치기', { kind: 'red', next: 1, go: 'h-info' }) : btn('이 책으로 모임 만들기', { kind: 'red', next: 1, go: 'h-new' })}</div></div>
      <div class="pe-podium ${rest.length > 3 ? 'two' : ''}"><div class="pe-win">${x ? ballotN(x) : ''}${cover(b, { w: 300, mw: 176, alt: '' })}</div>${rest.map((y) => `<div class="pe-lost">${ballotN(y)}<span class="ballot-on">${cover(y.b, { w: 128, mw: 78, alt: '' })}</span><span class="pe-mini">${esc(BOOK[y.b].t)}</span></div>`).join('')}</div></section>
      <p class="pe-foot">${link('열 번째 책도 투표로 고르기', { act: 'peNextPoll' })}</p>`,
    ])
  },
})
Object.assign(ACTS, {
  peDropBook: (c, v) => {
    if (v.startsWith('peAdd')) c.db.peAdds = c.db.peAdds.filter((_, n) => n !== +v.slice(5))
    else c.db.peDrop = `${c.db.peDrop || ''} ${v}`
  },
  peBookT: (c, v) => {
    c.db.peBT = v.slice(0, 255)
    c.db.peBNo = ''
  },
  peBookA: (c, v) => {
    c.db.peBA = v.slice(0, 255)
    c.db.peBNo = ''
  },
  peBookAdd: (c) => {
    const t = (c.db.peBT || '').trim(),
      a = (c.db.peBA || '').trim(),
      bare = (s) => s.replace(/\s/g, '')
    c.db.peBNo = !t ? 't' : !a ? 'a' : peCands(c).some((x) => bare(BOOK[x.b].t) === bare(t)) ? 'dup' : ''
    if (c.db.peBNo) {
      setTimeout(() => c.A.el.querySelector('.dialog .field.bad input')?.focus())
      return
    }
    if (pePollAt(c) === 'draft' || c.db.sugT) c.db.peAdds = [...(c.db.peAdds || []), { t, a }]
    else Object.assign(c.db, { sugT: t, sugA: a })
    Object.assign(c.db, {
      peBT: '',
      peBA: '',
      layer: null,
      toast: `《${esc(t)}》${peJosa(t, '을', '를')} 후보에 올렸어요`,
    })
  },
  peDayPick: (c, v) => {
    const [k, d] = v.split('+')
    c.db[k === 'end' ? 'peEndAt' : 'peReadAt'] = `1.${d}`
    const e = +(c.db.peEndAt || '1.8').slice(2),
      r = +(c.db.peReadAt || '1.27').slice(2)
    if (r <= e) c.db.peReadAt = `1.${Math.min(31, e + 14)}`
    c.db.layer = null
  },
  pePollOpen: (c) => {
    c.db.pollBad = 0
    c.db.pollOn = 1
  },
  peVote: (c, v) => {
    const cur = peCands(c).find((x) => x.mine)?.b
    c.db.peMyVote = cur === v ? '' : v
  },
  pePollEnd: (c) => {
    c.db.pollEnd = 1
    c.db.layer = null
  },
  pePickBook: (c, v) => {
    c.db.pePick = v
    c.db.peWhyNo = 0
    c.db.pollBad = 0
  },
  peWhy: (c, v) => {
    c.db.peWhy = v.slice(0, 300)
    c.db.peWhyNo = 0
  },
  peToDecide: (c) => {
    const l = peCands(c),
      top = peTop(l),
      cur = c.db.pePick || top[0]
    if (top.length && !top.includes(cur) && !(c.db.peWhy || '').trim()) {
      c.db.peWhyNo = 1
      setTimeout(() => c.A.el.querySelector('.pe-decide textarea')?.focus())
      return
    }
    if (top.includes(cur)) c.db.peWhy = ''
    c.db.layer = ['peDecide']
  },
  pePollPick: (c) => {
    c.db.pick = c.db.pePick || peTop(peCands(c))[0]
    c.db.picked = 1
    c.db.layer = null
  },
  peAskNine: (c) => {
    Object.assign(c.db, { peMeet: 9, peKind: 'ask', peAud: '' })
    c.go('h-notice')
  },
  peNextPoll: (c) => {
    Object.assign(c.db, { peNext: 1, peAdds: [], peDrop: '', pollBad: 0, peEndAt: '1.29', peReadAt: '1.31' })
  },
})
LAYER.peBook = (c) => {
  const no = c.db.peBNo
  return dialog(
    '어떤 책을 올릴까요?',
    [
      field('책 제목', {
        val: c.db.peBT || '',
        act: 'peBookT',
        bad: no === 't' ? '책 제목을 적어 주세요.' : no === 'dup' ? '이미 후보에 있는 책이에요.' : '',
      }),
      field('지은이', { val: c.db.peBA || '', act: 'peBookA', bad: no === 'a' ? '지은이를 적어 주세요.' : '' }),
      pePollAt(c) === 'draft'
        ? ''
        : '<p class="meta" style="margin-top:22px">이미 받은 표는 그대로예요. 올린 책은 고치거나 뺄 수 없어요.</p>',
    ],
    [btn('그만두기', { act: 'close' }), btn('후보에 올리기', { kind: 'red', act: 'peBookAdd' })],
  )
}
LAYER.peDay = (c, k) => {
  const e = +(c.db.peEndAt || '1.8').slice(2),
    r = +(c.db.peReadAt || '1.27').slice(2)
  return dialog(k === 'end' ? '언제까지 투표할까요?' : '언제까지 읽을까요?', [
    cal(2027, 1, k === 'end' ? e : r, { min: k === 'end' ? 1 : e + 1, act: 'peDayPick' }).replace(
      /data-v="(\d+)"/g,
      `data-v="${k}+$1"`,
    ),
    `<p class="meta" style="margin-top:14px">${k === 'end' ? '그날 밤 12시까지 받아요.' : '투표가 끝난 다음 날부터 고를 수 있어요.'}</p>`,
  ])
}
LAYER.peEnd = (c) => {
  const all = peCands(c).reduce((a, x) => a + x.n, 0),
    left = peCrew(c).length - all
  return dialog(
    '투표를 지금 마칠까요?',
    effects([
      [
        'time',
        left > 0 ? `${left === 1 ? '한' : PE_N[left]} 명이 아직 고르지 않았어요` : '모두 골랐어요',
        left > 0 ? '마치면 더 고르거나 추천할 수 없어요.' : '더 기다리지 않아도 돼요.',
      ],
      ['lock', '누가 골랐는지는 지우고 표 수만 남겨요', '다시 열 수 없어요.'],
      ['pen', '마친 다음 책을 직접 정해요', '표가 가장 많은 책이 아니어도 돼요.'],
    ]),
    [btn('더 기다리기', { act: 'close' }), btn('투표 마치기', { kind: 'red', act: 'pePollEnd' })],
  )
}
LAYER.peDecide = (c) => {
  const b = c.db.pePick || peTop(peCands(c))[0]
  return dialog(
    `${peBk(b)}${peRo(BOOK[b].t)}<br>정할까요?`,
    [
      `<div class="pe-sure">${cover(b, { w: 116, mw: 92, alt: '' })}${effects([
        ['lock', '정한 책은 바꿀 수 없어요'],
        ['people', '멤버 화면에 바로 보여요', c.db.peWhy ? '적은 이유도 함께 보여요.' : ''],
        ['', '알림은 저절로 나가지 않아요'],
      ])}</div>`,
    ],
    [btn('더 생각할게요', { act: 'close' }), btn('이 책으로 정하기', { kind: 'red', act: 'pePollPick' })],
  )
}
