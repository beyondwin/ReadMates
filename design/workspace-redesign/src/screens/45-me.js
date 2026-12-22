// 내 공간: 책장 한 귀퉁이가 내 자리다. 내가 간 날의 책만 꽂혀 있고, 못 간 날은 비어 있다.
const recSpines = (c, y) => {
  const list = recBooks(c).filter((b) => !y || recYear(b) === y)
  return list
    .map((b) =>
      recCame(b)
        ? spine(b, {
            act: 'recOpen',
            v: b,
            h: 236 + ((BOOK[b].t.length * 17) % 52),
            icon: recDoc(c, b) ? 'letter' : 'book',
          })
        : `<button type="button" class="spine slot" style="--h:240px"${on({ act: 'recOpen', v: b })} aria-label="${BOOK[b].n}번째 ${esc(BOOK[b].t)}, 못 간 모임"><b>${BOOK[b].n}</b><span class="ti">못 간 날</span></button>`,
    )
    .join('')
}
const RECME = {
  w: (c) => {
    const n = recCount(c),
      a = recAll(c)[0],
      t = a.l || a.q[0]
    return {
      h: '내가 쓴 글',
      say: t.t,
      s: `《${BOOK[a.b].t}》${a.l ? '' : `, ${t.at}`}`,
      go: 'm-writings',
      more: `${recNum(n.all)} 개 모두 보기`,
    }
  },
  f: (c) => {
    const b = recLinked(c)[0]
    return b
      ? {
          h: '받은 피드백',
          say: recPlain(RECFB[b].who.doyun.h),
          s: `${recOrd(b)} 모임`,
          act: 'recFb',
          v: b,
          more: '피드백 읽기',
          red: b === 'fish',
        }
      : { h: '받은 피드백', say: '내가 한 말을 이어 두면 여기에 모여요.', s: '', go: 'm-shelf', more: '책장에서 보기' }
  },
  l: (c) => {
    const l = recPass(c),
      x = l.find((z) => z.b === 'fish') || l[0]
    return x
      ? {
          h: '내 밑줄',
          lock: 1,
          say: esc(x.t),
          line: 1,
          s: `《${BOOK[x.b].t}》, ${x.pg}쪽`,
          go: 'm-lines',
          more: `${recNum(l.length)} 개 모두 보기`,
        }
      : {
          h: '내 밑줄',
          lock: 1,
          say: '다시 펼치고 싶은 문장을 남겨 보세요.',
          s: '',
          go: 'm-lines',
          more: '밑줄 남기기',
        }
  },
  y: (c) => {
    const y = recYearOf(c, 2026),
      n = y.bs.length
    return {
      h: '올해 결산',
      say: `올해는 ${recNum(n)} 권을 읽었어요.`,
      s: y.all.length ? `그 가운데 ${recNum(y.all.length)} 권은 끝까지 읽었어요` : '',
      go: 'm-year',
      more: '한 해 펼쳐 보기',
    }
  },
}
screen('m-me', {
  role: 'member',
  tab: 'me',
  name: '내 공간',
  path: '/app/me',
  times: ['prep', 'record', 'done', 'first'],
  states: [
    ['여섯 번 함께한 뒤', 'prep'],
    ['피드백이 온 날', 'done'],
    ['막 들어온 멤버', 'prep', 'me=bom,joined=now,rsvp=,q=0,read=0'],
    ['첫 모임 전', 'first'],
    ['한 구획만 실패', 'prep', 'meBad=1'],
  ],
  view(c) {
    const p = P[c.db.me],
      list = recBooks(c),
      n = recMineBooks(c).length,
      who = `<p class="mrm-who"><span class="t2">${p.name}</span><span class="meta">${n ? '2025년 11월부터 읽는사이와 함께' : meNew(c) ? '12월 22일에 읽는사이에 들어왔어요' : '읽는사이의 첫 모임을 기다리고 있어요'}</span>${link('초상과 이름 고치기', { icon: 'pen', go: 'm-profile' })}</p>`
    const end = `<nav class="mrm-end" aria-label="설정">${link('알림 설정', { icon: 'bell', go: 'm-notify' })}${link('계정 설정', { icon: 'person', go: 'm-account' })}${n ? link('내 기록 내려받기', { icon: 'download', act: 'layer', v: 'recDownload' }) : ''}</nav>`
    if (!n)
      return `<div class="in"><section class="mrm-spot"><div class="mrm-say">${state(`내 자리가<br>${u('생겼어요.')}`)}</div><div class="mrm-me"><img src="${ART[p.art]}" alt=""></div><div class="shelf scroll mrm-shelf">${[
        1, 2, 3,
      ]
        .map((k) => k + list.length)
        .map((k) => `<span class="spine slot" style="--h:240px"><b>${k}</b></span>`)
        .join(
          '',
        )}</div></section><section class="mrm-under">${who}<p class="lead">모임에 다녀올 때마다 그날의 책이 여기에 꽂혀요. 내가 쓴 질문과 밑줄도 함께 모여요.</p>${meNew(c) && !meOut(c) && c.time === 'prep' ? `<div class="btns">${btn('이번 모임 준비하기', { kind: 'red', next: 1, go: 'm-now' })}</div>` : ''}</section>${end}</div>`
    const lead = c.time === 'done' ? 'f' : 'w',
      L = RECME[lead](c),
      rest = ['w', 'f', 'l', 'y'].filter((k) => k !== lead)
    /* 대화의 변화로 가는 문은 견줄 모임이 둘이 된 다음에만 연다 */
    const say = (x) => (x.line ? recUnderline(x.say) : x.say),
      two = recLinked(c).length > 1
    return `<div class="in"><section class="mrm-spot"><div class="mrm-say">${state(`${recNum(n)} 번<br>${u('함께 읽었어요.')}`)}</div><div class="mrm-me"><img src="${ART[p.art]}" alt=""></div><div class="shelf scroll mrm-shelf" aria-label="내 책장">${recSpines(c)}</div></section>
      <section class="mrm-under">${who}</section>
      <section class="mrm-open"><div class="mrm-l"><h2 class="t3">${L.h}</h2><blockquote>${say(L)}</blockquote><p class="meta">${L.s}</p><div class="btns">${L.red ? btn(L.more, { kind: 'red', next: 1, act: L.act, v: L.v }) : btn(L.more, { next: 1, go: L.go, act: L.act, v: L.v })}${lead === 'f' && two ? link('대화의 변화', { go: 'm-change' }) : ''}</div></div>
      <div class="mrm-r">${rest
        .map((k) => {
          if (c.db.meBad && k === 'f')
            return `<div class="mrm-one bad"><h2 class="t3">받은 피드백</h2>${alertLine('피드백을 불러오지 못했어요.', '나머지는 그대로 볼 수 있어요.', btn('다시 불러오기', { sm: 1, act: 'recMeFix' }))}</div>`
          const x = RECME[k](c)
          if (k === 'f' && two)
            return `<div class="mrm-one"><h2 class="t3">${x.h}</h2><p class="mrm-q">${x.say}</p><p class="mrm-m"><span class="meta">${x.s}</span>${link('대화의 변화', { next: false, go: 'm-change' })}${link(x.more, { act: x.act, v: x.v })}</p></div>`
          return `<button type="button" class="mrm-one"${on({ go: x.go, act: x.act, v: x.v })}><span class="mrm-h"><span class="t3">${x.h}</span>${x.lock ? `<span class="meta">${i('lock')}나만 봐요</span>` : ''}</span><span class="mrm-q">${say(x)}</span><span class="mrm-m"><span class="meta">${x.s}</span><span class="link"><span>${x.more}</span>${i('next')}</span></span></button>`
        })
        .join('')}</div></section>
      ${end}</div>`
  },
})
ACTS.recMeFix = (c) => {
  c.db.meBad = 0
}
/* 파일 하나에 무엇이 들어가고 무엇이 빠지는지 먼저 말한다 */
LAYER.recDownload = (c) => {
  const n = recCount(c),
    l = recPass(c).length,
    on1 = (k, t, s) => row({ lead: i(k), t, s })
  return dialog(
    '내 기록을 파일 하나로 받아요',
    `<div class="rows mrm-dl">${on1('tick', [n.q && `질문 ${recNum(n.q)} 개`, n.l && `한줄평 ${recNum(n.l)} 개`, n.r && `서평 ${recNum(n.r)} 편`].filter(Boolean).join(', '))}${l ? on1('tick', `밑줄 ${recNum(l)} 개`) : ''}${on1('tick', '모임에 간 날과 읽은 만큼')}${on1('close', '회고와 질문에 덧붙인 생각은 빠져요')}</div><p class="body" style="margin-top:16px">해마다 나누지 않고 모두 담아요. 나만 보던 밑줄도 있으니 안전한 곳에 두세요.</p>${c.db.dlBad ? alertLine('파일을 받지 못했어요.', '연결을 확인하고 다시 눌러 주세요.') : ''}`,
    [btn('그만두기', { act: 'close' }), btn('내려받기', { kind: 'red', icon: 'download', act: 'recGet' })],
  )
}
ACTS.recGet = (c) => {
  c.db.layer = null
  c.db.dlBad = 0
  c.db.toast = '내 기록을 파일로 저장했어요'
}

/* 초상과 이름: 고른 얼굴이 자리에 앉은 모습을 바로 본다 */
const RECFACE = [
  ['headphones', '헤드폰'],
  ['glasses', '숨은 독자'],
  ['catstack', '고양이'],
  ['crowpen', '까마귀'],
  ['curly', '책 읽는 독자'],
  ['loupe', '돋보기'],
]
const recRo = (w) => {
  const k = (w.charCodeAt(w.length - 1) - 0xac00) % 28
  return `${u(w)}${k && k !== 8 ? '으로' : '로'}`
}
const recNameBad = (c) => {
  const t = String(c.db.meName ?? P[c.db.me].name).trim()
  return !t
    ? '이름을 적어 주세요.'
    : [...t].length > 20
      ? '이름은 스무 글자까지 쓸 수 있어요.'
      : /[<>&"'\\]/.test(t)
        ? '이름에 쓸 수 없는 글자가 있어요.'
        : CAST.some((p) => p !== c.db.me && P[p].name === t)
          ? '클럽에 같은 이름을 쓰는 사람이 있어요.'
          : ''
}
const recDirty = (c) =>
  (c.db.mePick && c.db.mePick !== P[c.db.me].art) || (c.db.meName != null && c.db.meName.trim() !== P[c.db.me].name)
const recFrom = (c) => {
  const p = recPrev(c)
  return p && p !== 'm-profile' && SCREENS[p]?.role === 'member' ? p : 'm-me'
}
screen('m-profile', {
  role: 'member',
  tab: 'me',
  name: '초상과 이름',
  path: '/app/me?edit=avatar',
  times: ['prep', 'first'],
  states: [
    ['지금 모습', 'prep'],
    ['다른 초상을 골랐을 때', 'prep', 'mePick=headphones'],
    ['이름이 겹칠 때', 'prep', 'meName=최유진'],
    ['저장하지 못했을 때', 'prep', 'mePick=headphones,meFail=1'],
    ['고치다 나갈 때', 'prep', 'mePick=headphones,layer=recDrop'],
  ],
  view(c) {
    const me = P[c.db.me],
      cur = c.db.mePick || me.art,
      cap = RECFACE.find((f) => f[0] === cur)?.[1],
      now = cur === me.art,
      bad = recNameBad(c),
      name = String(c.db.meName ?? me.name),
      dirty = recDirty(c),
      from = recFrom(c)
    const seat = (art, n, me) =>
      `<span class="face${me ? ' me' : ''}" style="--df:${me ? 190 : 124}px;--mf:${me ? 104 : 72}px"><span class="pic"><img src="${ART[art]}" alt=""></span><span>${esc(n)}</span></span>`
    return `<div class="in"><button type="button" class="link back"${on({ act: 'recMeOut', v: from })}>${i('prev')}<span>${RECFROM[from] || SCREENS[from].name}</span></button>
      <section class="mrp"><div class="mrp-l">${state(!cap ? `어떤 모습으로<br>${u('앉아 볼까요?')}` : now ? `지금은 ${recRo(cap)}<br>앉아 있어요.` : `이번에는 ${recRo(cap)}<br>앉아 볼까요?`)}
        <div class="mrp-six" role="radiogroup" aria-label="초상" data-arrows>${RECFACE.map(([a, l]) => `<button type="button" role="radio" aria-checked="${a === cur}"${on({ act: 'recMePick', v: a })}><img src="${ART[a]}" alt=""><span>${l}</span></button>`).join('')}</div></div>
      <div class="mrp-r"><div class="mrp-seat" aria-label="모임 자리에서 보이는 모습">${seat(P.seowoo.art, P.seowoo.name)}${seat(cur, name.trim() || '이름', 1)}${seat(P.yujin.art, P.yujin.name)}</div>
        <div class="mrp-slip"><span class="av" style="--df:56px;--mf:48px"><img src="${ART[cur]}" alt=""></span><p class="who">${esc(name.trim() || '이름')} <span>72쪽</span></p><p class="say">${meNew(c) ? '질문을 쓰면 이렇게 보여요.' : Q[1].t}</p></div>
        ${field('클럽에서 쓰는 이름', { val: name, act: 'recMeName', bad, hint: '읽는사이에서만 바뀌어요. 다른 클럽의 이름은 그대로예요.' })}
        ${c.db.meFail ? alertLine('저장하지 못했어요.', '고른 초상과 이름은 이 화면에 그대로 있어요.') : ''}
        <div class="btns">${btn(c.db.meFail ? '다시 저장' : '이 모습으로 저장', { kind: 'red', act: 'recMeSave', v: from, off: !!bad || !dirty })}${dirty ? btn('그만두기', { act: 'recMeOut', v: from }) : ''}</div></div></section></div>`
  },
})
LAYER.recDrop = (c, to) =>
  dialog(
    '바꾼 모습을 저장하지 않고 나갈까요?',
    '<p class="body">고른 초상과 이름은 사라지고 지금 모습이 그대로 남아요.</p>',
    [btn('계속 고치기', { act: 'close' }), btn('저장하지 않기', { kind: 'red', act: 'recMeDrop', v: to || 'm-me' })],
  )
const recMeClear = (c) => {
  c.db.mePick = ''
  c.db.meName = undefined
  c.db.meFail = 0
}
Object.assign(ACTS, {
  recMePick: (c, v) => {
    c.db.mePick = v
  },
  recMeName: (c, v) => {
    c.db.meName = v
  },
  recMeOut: (c, to) => {
    if (recDirty(c)) c.db.layer = ['recDrop', to]
    else c.go(to)
  },
  recMeDrop: (c, to) => {
    recMeClear(c)
    c.go(to)
  },
  recMeSave: (c, to) => {
    if (recNameBad(c)) return
    if (c.db.mePick) P[c.db.me].art = c.db.mePick
    if (c.db.meName != null) P[c.db.me].name = c.db.meName.trim()
    recMeClear(c)
    c.db.nextToast = '새 모습을 저장했어요'
    c.go(to)
  },
})
