// 전달과 마감·기록: 읽을 수 있는 사람은 먹선 위에 앉는다. 전달에서는 사람을 고르고, 마감·기록에서는 그 선 위에 책이 꽂힌다.
const HS_REACH = {
  host: { t: '호스트만', s: '초안과 고친 내용은 여기까지만 보여요', who: ['curly'] },
  member: {
    t: '정식 멤버',
    s: '요약부터 피드백까지 모두 읽어요',
    who: ['curly', 'crowpen', 'glasses', 'catstack', 'headphones', 'loupe'],
  },
  guest: {
    t: '게스트 앱',
    s: '요약, 하이라이트, 질문, 공개한 한줄평까지 보여요. 피드백과 장소는 보이지 않아요',
    who: ['r12', 'r9', 'r4'],
  },
  site: {
    t: '공개 사이트',
    s: '누구나 요약, 하이라이트, 공개한 한줄평을 읽어요',
    who: ['r1', 'r10', 'r3', 'r6', 'r7', 'r2', 'r11', 'r8'],
  },
}
const HS_LEVEL = ['host', 'member', 'guest', 'site']
const hsFar = (a, b) => HS_LEVEL.indexOf(a) - HS_LEVEL.indexOf(b)
const hsReachOf = (c, b) =>
  c.db.reach?.[b] ||
  (b === 'fish'
    ? c.time === 'done'
      ? 'member'
      : 'host'
    : (LEDGER.find((l) => l[0] === b) || [])[2] === '공개 사이트'
      ? 'site'
      : 'member')
/* 멤버가 더 많아도 여섯 명까지만 앉힌다. 몇 명인지는 글자로 말한다 */
const hsSit = (k) =>
  `<span class="hs-sit ${k}" aria-hidden="true">${(k === 'member' ? CAST.slice(0, 6).map((p) => P[p].art) : HS_REACH[k].who).map((a) => `<img src="${ART[a]}" alt="">`).join('')}</span>`
/* 읽을 사람 사다리: 고른 칸까지 먹선이 이어지고, 그 아래는 점선으로 남는다 */
const hsLadder = (cur, act, o = {}) =>
  `<div class="hs-ladder" role="radiogroup" aria-label="누가 읽나요" data-arrows>${HS_LEVEL.map((k) => {
    const inn = hsFar(k, cur) <= 0,
      body = `<span class="hs-rung-say"><span class="t2">${HS_REACH[k].t}${k === 'member' ? ` ${HS_CNT[CAST.length]} 명` : ''}</span><span class="meta">${k === 'host' && o.host ? '지금은 여기까지예요' : k === 'member' && o.member ? o.member : HS_REACH[k].s}</span></span>`
    return k === 'host'
      ? `<div class="hs-rung in first"><span class="hs-rung-now">${i(o.host ? 'pen' : 'tick')}</span>${body}${hsSit(k)}</div>`
      : `<button type="button" role="radio" aria-checked="${k === cur}" class="opt hs-rung ${inn ? 'in' : ''}"${on({ act, v: k })}><span class="box"></span>${body}${hsSit(k)}</button>`
  }).join('')}</div>`
const HS_READS = {
  get member() {
    return `정식 멤버 ${HS_CNT[CAST.length]} 명`
  },
  guest: '게스트',
  site: '누구나',
}
/* 공지 화면에서 보내는 피드백 편지와 같은 문안이다 */
const hsMail = (to) =>
  letter({
    cls: 'hs-mail',
    to: `${to} 님께`,
    art: 'crowmail',
    c: 'clay',
    from: '<b>읽는사이</b>에서',
    body: '<h3 class="t1">여덟 번째 모임의<br>피드백이 올라왔어요.</h3><p class="body">그날 나눈 이야기를 한 사람씩 정리했어요.</p><p class="hs-cta"><span class="btn sm" aria-hidden="true">피드백 읽기</span></p>',
  })

screen('h-send', {
  role: 'host',
  tab: 'sessions',
  name: '전달',
  path: '/app/host/sessions/:id/edit#record-publication',
  times: ['record', 'done', 'after', 'prep'],
  states: [
    ['전할 준비가 됐어요', 'record', 'approved=1'],
    ['누구나 읽게 할 때', 'record', 'approved=1,sreach=site'],
    ['편지는 보내지 않을 때', 'record', 'approved=1,quiet=1'],
    ['전하기 전 확인', 'record', 'approved=1,layer=hsSend'],
    ['피드백이 남았어요', 'record'],
    ['그사이 기록이 바뀌었어요', 'record', 'approved=1,sconf=1'],
    ['전한 뒤', 'done'],
    ['한 통이 나가지 않았어요', 'done', 'sbad=stop'],
    ['나갔는지 알 수 없어요', 'done', 'sbad=lost'],
    ['공개만 되고 편지가 멈췄어요', 'done', 'sbad=all'],
    ['읽을 사람을 바꿀 때', 'done', 'sreach=guest'],
    ['마감 전', 'after'],
  ],
  view(c) {
    const sent = c.time === 'done',
      open = !sent && c.time !== 'record' && !c.db.closed,
      ready = c.db.approved,
      now = hsReachOf(c, 'fish'),
      to = c.db.sreach || (sent ? now : 'member'),
      mail = !c.db.quiet,
      came = HS_FIVE,
      moved = sent && to !== now,
      bad = sent && c.db.sbad
    if (open)
      return `<div class="in">${hsRail(c, 'send')}${onePage('crowmail', `모임을 마감한 뒤에<br>${u('전할 수 있어요.')}`, c.time === 'after' ? '누가 왔는지 확인하고 마감하면 기록을 정리할 수 있어요.' : '지금은 모임을 준비할 때예요.', c.time === 'after' ? btn('출석 확인하고 마감', { kind: 'red', next: 1, go: 'h-attend' }) : btn('모임 운영으로', { go: 'h-home' }))}</div>`
    const say = moved
      ? `${u(`${HS_READS[to]}${to === 'guest' ? '도' : to === 'site' ? '' : '만'}`)}<br>읽게 할까요?`
      : sent
        ? bad === 'all'
          ? `기록은 전했는데<br>${u('편지가 멈췄어요.')}`
          : bad === 'stop'
            ? `이메일 ${u('한&nbsp;통이')}<br>나가지 않았어요.`
            : bad === 'lost'
              ? `한 통은 ${u('나갔는지')}<br>알 수 없어요.`
              : `여덟 번째 기록을<br>${u('전했어요.')}`
        : ready
          ? `${u(`${HS_READS[to]}${to === 'member' ? '이' : to === 'guest' ? '도' : ''}`)}<br>읽게 돼요.`
          : `피드백만 검토하면<br>${u('전할 수 있어요.')}`
    const sub = moved
      ? hsFar(to, now) > 0
        ? '바꾸는 대로 보여요. 편지는 다시 나가지 않아요.'
        : '이미 읽던 사람의 화면에서도 사라져요.'
      : sent
        ? {
            all: '멤버는 이미 읽을 수 있어요. 편지만 다시 보내면 돼요.',
            stop: '최유진 님에게 보낸 이메일이에요. 앱에는 알렸어요.',
            lost: '송윤서 님에게 보낸 이메일이에요. 두 번 갈 수 있어서 다시 보내지 않아요.',
          }[bad] ||
          (mail
            ? '1월 3일 일요일 오전 10시에, 함께한 다섯 분에게 알렸어요.'
            : '읽을 수 있게만 했어요. 편지는 보내지 않았어요.')
        : ready
          ? mail
            ? '모임에 온 다섯 분에게는 편지로도 알려요.'
            : '편지는 보내지 않아요. 나중에 따로 알릴 수 있어요.'
          : '누가 읽을지는 미리 골라 둘 수 있어요.'
    const acts = moved
      ? [
          btn('이렇게 바꾸기', { kind: 'red', act: 'layer', v: 'hsWiden' }),
          link('그대로 두기', { next: false, act: 'hs-reach', v: '' }),
        ]
      : sent
        ? [
            bad === 'all'
              ? btn('편지 다시 보내기', { kind: 'red', icon: 'letter', act: 'hs-resend' })
              : bad === 'stop'
                ? btn('이메일 다시 보내기', { kind: 'red', icon: 'letter', act: 'hs-resend' })
                : bad === 'lost'
                  ? btn('다시 확인하기', { act: 'hs-resend', v: 'look' })
                  : btn('멤버가 보는 기록', { act: 'recOpen', v: 'fish' }),
            !bad && !mail ? btn('편지 보내기', { icon: 'letter', act: 'hs-letter', v: '1' }) : '',
          ]
        : ready
          ? [btn('전달하기', { kind: 'red', icon: mail ? 'letter' : '', act: 'layer', v: 'hsSend', off: c.db.sconf })]
          : [btn('피드백 검토하기', { kind: 'red', next: 1, go: 'h-review' })]
    const lines = hsLines(c).filter((l) => l.t).length
    const parts =
      ready || sent
        ? ''
        : sec(
            '전하려면 필요한 것',
            rows(
              row({ t: '요약', s: '세 문장', end: mark('done', '썼어요'), go: 'h-record' }),
              row({ t: '하이라이트', s: '한 문장부터 여섯 문장까지', end: mark('done', '세 문장'), go: 'h-record' }),
              row({
                t: '한줄평',
                s: '한 사람만 있어도 돼요. 나머지는 나중에 더할 수 있어요',
                end: mark('done', `${HS_CNT[lines]} 사람`),
                go: 'h-record',
              }),
              row({ t: '피드백', s: '다섯 사람과 모임 전체', end: mark('now', '검토할 차례'), go: 'h-review' }),
            ),
          )
    const post =
      sent && mail
        ? [
            `<div class="hs-post-who">${table(came, { f: 62, mf: 50, on: bad === 'stop' ? 'yujin' : bad === 'lost' ? 'yunseo' : '' })}${bad === 'all' ? mark('warn', '아직 아무에게도 나가지 않았어요') : bad ? mark('warn', bad === 'stop' ? '이메일 한 통이 나가지 않았어요' : '이메일 한 통은 알 수 없어요') : mark('done', '앱과 이메일 모두 나갔어요')}</div>`,
            hsMail('안도윤'),
            `<p class="hs-post-more">${bad === 'all' ? link('받는 사람 바꾸기', { act: 'hs-letter', v: 'to' }) : link('보낸 편지 보기', { go: 'h-sent' })}</p>`,
          ]
        : mail
          ? [
              `<div class="hs-post-who">${table(came, { f: 62, mf: 50 })}<p class="meta">출석 도장이 찍힌 다섯 분이에요. 이수현 님은 편지 없이도 읽을 수 있어요.</p></div>`,
              hsMail('안도윤'),
              `<p class="hs-post-more">${link('받는 사람 바꾸기', { act: 'hs-letter', v: 'to' })}</p>`,
            ]
          : `<div class="hs-post-off"><img src="${ART.catsleep}" alt=""><p class="body">멤버가 앱에 들어오면 새 기록을 볼 수 있어요.</p></div>`
    return `<div class="in">${hsRail(c, 'send')}<section class="hs-send-top"><div>${state(say)}<p class="lead">${sub}</p><div class="btns">${f1(acts)}</div></div>${cover('fish', { w: 168, mw: 92, tilt: 1 })}</section>
      ${c.db.sconf ? alertLine('그사이 기록이 바뀌어 전하지 않았어요.', '바뀐 글을 한 번 확인하면 다시 전할 수 있어요.', btn('바뀐 글 보기', { sm: 1, act: 'hs-seen' })) : ''}${parts}
      <div class="hs-send">${sec('누가 읽나요', hsLadder(to, 'hs-reach', { host: !sent, member: '요약부터 피드백까지 모두 읽어요. 오지 못한 이수현 님도 함께 읽어요' }))}
      ${sec(bad === 'all' ? '나가지 않은 편지' : sent && mail ? '보낸 편지' : '알리는 편지', `<div class="hs-post">${f1(post)}</div>`, { end: sent ? '' : sw(mail, { act: 'hs-letter', label: '편지로 알리기' }) })}</div></div>`
  },
})
ACTS['hs-reach'] = (c, k) => {
  c.db.sreach = k
}
ACTS['hs-letter'] = (c, v) => {
  if (v === 'to' || (v === '1' && c.time === 'done')) {
    ACTS['hs-notice'](c, 'feed')
    return
  }
  c.db.quiet = v === '1' ? 0 : 1
}
ACTS['hs-seen'] = (c) => {
  c.db.sconf = 0
  c.go('h-record')
}
ACTS['hs-send'] = (c) => {
  c.db.reach = { ...(c.db.reach || {}), fish: c.db.sreach || 'member' }
  c.db.sent = 1
  c.db.sreach = ''
  c.db.layer = null
  c.db.time = 'done'
  c.db.toast = c.db.quiet ? '기록을 전했어요. 편지는 보내지 않았어요' : '기록을 전하고 다섯 분에게 알렸어요'
}
ACTS['hs-resend'] = (c, v) => {
  const b = c.db.sbad
  c.db.sbad = ''
  c.db.toast =
    v === 'look'
      ? '송윤서 님의 이메일도 나간 것을 확인했어요'
      : b === 'all'
        ? '다섯 분에게 알렸어요'
        : '최유진 님에게 다시 보냈어요'
}
ACTS['hs-widen'] = (c, b) => {
  const k = b || 'fish',
    to = c.db.sreach || c.db.clTo
  c.db.reach = { ...(c.db.reach || {}), [k]: to }
  c.db.sreach = ''
  c.db.clTo = ''
  c.db.clBook = k
  c.db.layer = null
  c.db.toast =
    to === 'member'
      ? '이제 정식 멤버만 읽어요'
      : to === 'guest'
        ? '이제 게스트도 읽을 수 있어요'
        : '이제 누구나 읽을 수 있어요'
}
/* 넓히고 좁힐 때 무엇이 달라지는지 */
const hsShift = (b, from, to) => {
  const by = (REC[b]?.hl || []).map((x) => x.p).filter((p, x, a) => a.indexOf(p) === x)
  return hsFar(to, from) > 0
    ? [
        ['pen', to === 'site' ? '누구나 볼 수 있는 공개 사이트에 실려요.' : '게스트와 둘러보기 멤버도 읽을 수 있어요.'],
        ['pen', `하이라이트에 나온 ${hsKo(by)} 님의 이름과 말도 보여요.`],
        ['', '피드백과 모임 장소는 보이지 않아요.'],
      ]
    : [
        ['pen', from === 'site' ? '공개 사이트에서 바로 내려가요.' : '게스트의 화면에서 바로 사라져요.'],
        ['', '정식 멤버는 그대로 읽을 수 있어요.'],
        ['', '언제든 다시 넓힐 수 있어요.'],
      ]
}
LAYER.hsSend = (c) => {
  const to = c.db.sreach || 'member',
    mail = !c.db.quiet
  return dialog(
    '여덟 번째 기록을 전할까요?',
    effects([
      [
        'pen',
        to === 'member'
          ? '정식 멤버 여섯 명이 요약, 하이라이트, 한줄평과 피드백을 읽어요.'
          : `${to === 'guest' ? '게스트도' : '누구나'} 요약과 하이라이트, 공개한 한줄평을 읽어요.`,
      ],
      ...(to === 'member' ? [] : [['pen', '하이라이트에 나온 송윤서, 안도윤, 최유진 님의 이름과 말도 보여요.']]),
      mail
        ? ['letter', `${hsKo(HS_FIVE)} 님에게 앱과 이메일로 알려요. 보낸 편지는 거둘 수 없어요.`]
        : ['', '편지는 보내지 않아요.'],
      ['', to === 'member' ? '게스트와 공개 사이트에는 보이지 않아요.' : '피드백은 정식 멤버만 읽어요.'],
    ]),
    [btn('조금 더 볼게요', { act: 'close' }), btn('전달하기', { kind: 'red', act: 'hs-send' })],
  )
}
LAYER.hsWiden = (c) =>
  dialog('읽을 사람을 바꿀까요?', effects(hsShift('fish', hsReachOf(c, 'fish'), c.db.sreach || 'member')), [
    btn('그대로 두기', { act: 'close' }),
    btn('바꾸기', { kind: 'red', act: 'hs-widen', v: 'fish' }),
  ])

/* 마감·기록: 읽을 수 있는 사람이 같은 책끼리 한 선반에 꽂힌다 */
const hsPast = (c) => LEDGER.map((l) => l[0])
const hsShelfBooks = (c) =>
  c.time === 'first'
    ? []
    : [...(['record', 'done'].includes(c.time) || c.time === 'after' ? ['fish'] : []), ...hsPast(c)]
const hsNeed = (c, b) =>
  b === 'zidae' && !c.db.zidaeOk
    ? 'draft'
    : b !== 'fish'
      ? ''
      : c.time === 'after'
        ? c.db.closed
          ? 'write'
          : 'close'
        : c.time === 'record'
          ? c.db.approved
            ? 'send'
            : 'review'
          : c.db.rdirty
            ? 'draft'
            : ''
const HS_NEED = {
  close: ['아직 마감하지 않았어요.', '출석 확인하고 마감', 'h-attend'],
  write: ['기록이 아직 비어 있어요.', '기록 쓰기', 'h-record'],
  review: ['피드백을 검토하면 전할 수 있어요.', '피드백 검토하기', 'h-review'],
  send: ['전할 준비가 됐어요.', '전달하러 가기', 'h-send'],
}
screen('h-closing', {
  role: 'host',
  tab: 'closing',
  name: '마감·기록',
  path: '/app/host/sessions/:id/closing',
  times: ['done', 'prep', 'after', 'record', 'first'],
  states: [
    ['전한 뒤', 'done'],
    ['고치던 초안이 있을 때', 'prep'],
    ['마감한 직후', 'after', 'closed=1'],
    ['기록 정리 중', 'record'],
    ['공개한 책을 골랐을 때', 'done', 'clBook=charlie'],
    ['읽을 사람 바꾸기', 'done', 'clBook=charlie,layer=hsReach+charlie'],
    ['바꾸지 못했어요', 'done', 'clBook=charlie,clFail=1'],
    ['첫 모임 전', 'first'],
  ],
  view(c) {
    const all = hsShelfBooks(c)
    if (!all.length)
      return `<div class="in">${onePage('catsleep', `아직 꽂힌 책이<br>${u('없어요.')}`, '첫 모임을 마감하면 여기에 꽂히고, 누가 읽을지 정할 수 있어요.', btn('첫 모임 만들기', { kind: 'red', next: 1, go: 'h-new' }))}</div>`
    const need = all.find((b) => hsNeed(c, b)),
      cur = all.includes(c.db.clBook) ? c.db.clBook : c.time === 'done' ? 'fish' : need || all[0],
      of = (k) => all.filter((b) => hsReachOf(c, b) === k),
      site = of('site').length,
      me = of('host').length
    const say =
      me && c.time === 'after' && !c.db.closed
        ? `여덟 번째 모임을<br>${u('마감할 차례예요.')}`
        : me
          ? `여덟 번째 기록은<br>${u('아직 나만 읽어요.')}`
          : `${HS_CNT[all.length]} 권 가운데<br>${HS_CNT[site]} 권을 ${u('누구나')} 읽어요.`
    const shelf = (k) => {
      const bs = of(k)
      if (!bs.length) return ''
      return `<section class="hs-shelf ${k}"><header><h2 class="t2">${HS_REACH[k].t}</h2><p class="meta">${HS_REACH[k].s}</p></header><div class="hs-plank"><div class="hs-books scroll ${bs.length > 9 ? 'many' : ''}">${bs
        .map((b) => {
          const w = hsNeed(c, b)
          return `<button type="button" style="--bw:${b === cur ? 146 : 112}px;--bm:${b === cur ? 104 : 78}px" class="hs-book ${w ? 'need' : ''}" aria-pressed="${b === cur}" aria-label="${BOOK[b].n}번째 ${esc(BOOK[b].t)}${w ? ', 할 일이 있어요' : ''}"${on({ act: 'hs-book', v: b })}>${cover(b, { w: 146, mw: 104, alt: '' })}<b>${BOOK[b].n}</b></button>`
        })
        .join('')}</div>${hsSit(k)}</div>${bs.includes(cur) ? pull(cur, k) : ''}</section>`
    }
    const pull = (b, k) => {
      const w = hsNeed(c, b),
        r = REC[b],
        n = w && HS_NEED[w],
        mine = b === 'fish' && c.time === 'done'
      const what =
        w === 'draft'
          ? '고치던 초안이 있어요. 멤버에게는 아직 이전 기록이 보여요.'
          : n
            ? n[0]
            : `${k === 'site' ? '누구나' : k === 'guest' ? '게스트도' : '정식 멤버가'} 요약, 하이라이트 ${HS_CNT[r.hl.length]} 문장, 한줄평 ${HS_CNT[(mine ? hsLines(c).filter((l) => l.t) : r.l).length]} 개를 읽어요.${r.doc ? (k === 'member' ? ' 피드백도 함께 읽어요.' : ' 피드백은 정식 멤버만 읽어요.') : ''}`
      const acts =
        w === 'draft'
          ? [
              btn('이어서 고치기', { kind: 'red', next: 1, act: 'hs-fix', v: b }),
              link('멤버가 보는 기록', { act: 'recOpen', v: b }),
            ]
          : n
            ? [btn(n[1], { kind: 'red', next: 1, go: n[2] })]
            : [
                btn('읽을 사람 바꾸기', { act: 'layer', v: `hsReach+${b}` }),
                k === 'site'
                  ? link('공개 사이트에서 보기', { act: 'toast', v: '공개 사이트를 새 창으로 열었어요' })
                  : link('멤버가 보는 기록', { act: 'recOpen', v: b }),
                link('기록 고치기', { icon: 'pen', act: 'hs-fix', v: b }),
              ]
      return `<div class="hs-pull">${c.db.clFail ? alertLine('읽을 사람을 바꾸지 못했어요.', '지금은 누구나 읽을 수 있는 그대로예요.', btn('다시 하기', { sm: 1, act: 'hs-widen-again' })) : ''}<div><h3 class="t1">${BOOK[b].t}</h3><p class="meta">${HS_NTH[BOOK[b].n]} 번째 모임,&#32;${recDay(b, 1)}</p></div><div><p class="body">${what}</p><div class="btns">${f1(acts)}</div></div></div>`
    }
    return `<div class="in"><section class="hs-cl-top">${state(say)}</section>${HS_LEVEL.map(shelf).join('')}</div>`
  },
})
ACTS['hs-book'] = (c, b) => {
  c.db.clBook = b
  c.db.clFail = 0
  if (c.id !== 'h-closing') c.go('h-closing')
}
ACTS['hs-fix'] = (c, b) => {
  c.db.recOf = b === 'fish' ? '' : b
  c.db.recSet = 1
  c.db.hiEdit = ''
  c.go('h-record')
}
ACTS['hs-cl-to'] = (c, k) => {
  c.db.clTo = k
}
ACTS['hs-widen-again'] = (c) => {
  c.db.clFail = 0
  c.db.layer = ['hsReach', c.db.clBook]
}
LAYER.hsReach = (c, b) => {
  const now = hsReachOf(c, b),
    to = c.db.clTo || now
  return dialog(
    `《${esc(BOOK[b].t)}》를<br>누가 읽을까요?`,
    [
      `<div class="hs-reach" role="radiogroup" aria-label="읽을 사람" data-arrows>${['member', 'guest', 'site'].map((k) => opt(HS_REACH[k].t, { on: k === to, s: HS_REACH[k].s, act: 'hs-cl-to', v: k })).join('')}</div>`,
      to !== now ? `<div class="hs-reach-then">${effects(hsShift(b, now, to))}</div>` : '',
    ],
    [btn('그대로 두기', { act: 'close' }), btn('바꾸기', { kind: 'red', act: 'hs-widen', v: b, off: to === now })],
  )
}
