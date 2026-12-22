// 홈: 한 사람의 질문을 크게 읽는다. 얼굴은 먹선 위에 앉고, 선 아래에는 이번 모임과 내 준비만 둔다.
const homeSay = (c) => {
  const r = roundOf(c),
    list = mtQs(c)
  if (r === 'live') {
    const q = list[c.db.rk] || list[0]
    return { tab: 'q', live: 1, items: [q], none: () => '' }
  }
  if (c.db.homeTab === 'line' || (!c.db.homeTab && (c.time === 'after' || c.time === 'record' || r === 'over')))
    return {
      tab: 'line',
      items: LINES.map((l) => ({ ...l, a: l.t })),
      none: (p) => `${P[p].name} 님은 아직 한줄평을 쓰지 않았어요.`,
    }
  return { tab: 'q', items: list, none: (p) => `${P[p].name} 님은 아직 질문을 쓰지 않았어요.` }
}
const hb = (t, m, x) =>
    `<div class="hb"><h2 class="t2">${t}</h2>${m ? `<p class="meta">${m}</p>` : ''}${x || ''}</div>`,
  hbtn = (b) => `<div class="btns">${b}</div>`
/* 사람이 많으면 줄을 나눠 앉는다. 한 줄에 데스크톱은 여덟, 휴대폰은 일곱까지 */
const benchOf = (n) => {
  const per = (max, w) => (n <= max ? n : Math.ceil(n / Math.ceil(n / w)))
  return { cls: `${n > 8 ? ' rows' : ''}${n > 7 ? ' rows-m' : ''}`, at: `--n:${per(8, 8)};--nm:${per(7, 6)}` }
}
const enter = () =>
    btn('모임 들어가기', { kind: 'red', icon: 'video', act: 'toast', v: '화상 모임을 새 창으로 열었어요' }),
  RECNOTE = '음성만 녹음해요. 원하지 않으면 언제든 말해 주세요.'
const nineIs = (b, nth = '아홉 번째') => `${nth} 책은<br>《${esc(BOOK[b].t)}》\u2060${mtYeyo(BOOK[b].t)}.`
const HOMEBAND = {
  prep: (c) => {
    const x = mtMeet(c),
      v = c.db.hs8,
      left = Math.round((new Date(v?.y || 2026, (v?.m || 12) - 1, x.d) - new Date(2026, 11, 22)) / 864e5)
    return [
      hb(
        `${x.day.replace(/^12월 /, '')}<br>${x.from}에 만나요.`,
        `${left}일 남았어요. ${x.on ? '온라인이에요.' : `${x.spot}에서 만나요.`}`,
        circle(RSVPL, c.db.rsvp, 'rsvp'),
      ),
      c.db.q > 1
        ? hb(
            '내 질문 두 개를<br>모두 적었어요.',
            '모임이 마감되기 전까지 고칠 수 있어요.',
            hbtn(btn('내 질문 보기', { go: 'm-write' })),
          )
        : hb(
            mtMine(c).length ? '내 질문 하나를<br>더 적어 주세요.' : '내 질문 두 개를<br>적어 주세요.',
            `${x.due}일까지 받아요.`,
            hbtn(btn('질문 쓰기', { kind: 'red', icon: 'pen', go: 'm-write' })),
          ),
    ]
  },
  day: (c) =>
    ({
      '': [
        hb(`오늘 ${mtMeet(c).from}에<br>만나요.`, RECNOTE, hbtn(enter())),
        hb(
          '질문 여덟 개가<br>모였어요.',
          '모임이 시작되면 지금 나누는 질문이 여기에 떠요.',
          hbtn(btn('모두 읽기', { go: 'm-questions' })),
        ),
      ],
      live: [
        hb(
          '질문을 하나씩<br>나누고 있어요.',
          '다음 질문으로 넘어가면 이 화면도 바뀌어요.',
          hbtn(btn('크게 보기', { kind: 'red', next: 1, go: 'm-round' })),
        ),
        hb(
          '화상 모임에<br>아직이라면',
          RECNOTE,
          hbtn(btn('모임 들어가기', { icon: 'video', act: 'toast', v: '화상 모임을 새 창으로 열었어요' })),
        ),
      ],
      over: [
        hb(
          '오늘 이야기는<br>어땠나요?',
          '한 문장이면 충분해요.',
          hbtn(btn('한줄평 쓰기', { kind: 'red', icon: 'pen', go: 'm-line' })),
        ),
        hb(
          '나누지 못한<br>질문도 있어요.',
          '여덟 개를 모두 다시 읽을 수 있어요.',
          hbtn(btn('모두 읽기', { go: 'm-questions' })),
        ),
      ],
    })[roundOf(c)],
  after: () => [
    hb(
      '어제 모임은<br>어땠나요?',
      '한 문장이면 충분해요.',
      hbtn(btn('한줄평 쓰기', { kind: 'red', icon: 'pen', go: 'm-line' })),
    ),
    hb('김서우 님이 기록을<br>정리하고 있어요.', '다 되면 모임 기록에서 읽을 수 있어요.'),
  ],
  done: (c) => {
    const n = next9(c)
    return [
      hb(
        '여덟 번째 모임의<br>피드백이 도착했어요.',
        '나에게 남긴 말도 있어요.',
        hbtn(btn('피드백 읽기', { kind: 'red', icon: 'letter', go: 'm-feedback' })),
      ),
      c.db.made
        ? hb(nineIs(n.b), `${mtMeet(c, 1).day} ${mtMeet(c, 1).from}에 만나요.`, circle(RSVPL, c.db.rsvp9, 'rsvp9'))
        : c.db.picked
          ? hb(
              nineIs(n.b),
              '모임이 열리면 여기에서 참석 의사를 알려 주세요.',
              hbtn(btn('투표 결과 보기', { go: 'm-poll' })),
            )
          : c.db.pollEnd
            ? hb(
                '투표가 끝났어요.<br>곧 책을 정해요.',
                '김서우 님이 결과를 보고 읽을 책을 골라요.',
                hbtn(btn('투표 결과 보기', { go: 'm-poll' })),
              )
            : c.db.vote
              ? hb(
                  `${esc(BOOK[c.db.vote].t)}에<br>한 표를 줬어요.`,
                  `${mtTill(c)} 바꿀 수 있어요.`,
                  hbtn(btn('투표 보기', { go: 'm-poll' })),
                )
              : hb(
                  '다음에는<br>무엇을 읽을까요?',
                  `${mtTill(c)} 골라 주세요.`,
                  hbtn(btn('책 고르기', { go: 'm-poll' })),
                ),
    ]
  },
}
screen('m-home', {
  role: 'member',
  tab: 'home',
  name: '홈',
  path: '/app',
  times: ['prep', 'day', 'after', 'done', 'first'],
  states: [
    ['8일 전', 'prep'],
    ['질문을 다 썼을 때', 'prep', 'q=2'],
    ['아직 안 쓴 사람', 'prep', 'who=suhyun'],
    ['막 들어온 멤버', 'prep', 'me=bom,joined=now,rsvp=,q=0,read=0'],
    ['모임 날', 'day'],
    ['모임 중', 'day', 'rk=2'],
    ['질문을 다 나눴을 때', 'day', 'rk=7,roundOver=1'],
    ['다음 날', 'after'],
    ['전달한 뒤', 'done'],
    ['다음 책이 정해졌을 때', 'done', 'picked=1'],
    ['새 모임이 열렸을 때', 'done', 'made=1'],
    ['첫 모임 전', 'first'],
  ],
  view(c) {
    if (c.db.hsGone)
      return `<div class="in">${onePage('catsleep', `지금은 열린<br>${u('모임이 없어요.')}`, '김서우 님이 새 모임을 열면 여기에 질문이 다시 모여요.', btn('지난 모임의 말 읽기', { go: 'm-notes' }))}</div>`
    if (c.time === 'first') {
      const m = c.db.made,
        x = mtMeet(c, 1)
      return `<div class="in"><section class="first"><div>${state(m ? `첫 책은<br>${u(esc(x.t))}${mtYeyo(x.t)}.` : `첫 책을<br>${u('고르는 중이에요.')}`)}<p class="lead" style="margin-top:18px">${m ? `${x.day} ${x.from}에 만나요.` : '김서우 님이 모임을 열면 여기에서 바로 질문을 쓸 수 있어요.'}</p><div class="btns" style="margin-top:30px">${m ? (c.db.rsvp9 ? btn('이번 모임 보기', { kind: 'red', next: 1, go: 'm-now' }) + mark('done', { go: '참석한다고 알렸어요', maybe: '아직 모른다고 알렸어요', no: '못 온다고 알렸어요' }[c.db.rsvp9]) : circle(RSVPL, '', 'rsvp9')) : btn('내 초상 고르기', { kind: 'red', go: 'm-profile' })}</div></div><img src="${ART.ensemble}" alt=""></section></div>`
    }
    const s = homeSay(c),
      seat = benchOf(meCrew(c).length),
      who = s.live ? s.items[0].p : c.db.who || s.items[c.db.qi || 0]?.p || 'yujin',
      mine = s.items.filter((x) => x.p === who),
      it = mine[c.db.qk || 0] || mine[0],
      b = (HOMEBAND[c.time] || HOMEBAND.after)(c)
    const by = !it
      ? ''
      : s.live
        ? `지금 나누는 질문, ${P[who].name} 님`
        : `${P[who].name} 님의 ${s.tab === 'q' ? `질문${it.at ? `, ${it.at}` : ''}` : '한줄평'}`
    return `<div class="in home"><section class="ask"><header><p class="t3">${BOOK.fish.t}</p>${
      s.live
        ? ''
        : tabs(
            [
              ['q', '모임 질문', { act: 'homeTab', v: 'q' }],
              ['line', '한줄평', { act: 'homeTab', v: 'line' }],
            ],
            s.tab,
          )
    }</header>
      <div class="say-row">${s.live ? '<span class="arrow"></span>' : `<button type="button" class="arrow"${on({ act: 'homeStep', v: '-1' })} aria-label="이전 사람">${i('prev')}</button>`}<h1 class="state"${s.live ? ' aria-live="polite"' : ''}><span>${it ? (it.b ? `${u(it.a)}<br>${it.b}` : u(it.t)) : s.none(who)}</span></h1>${s.live ? '<span class="arrow"></span>' : `<button type="button" class="arrow"${on({ act: 'homeStep', v: '1' })} aria-label="다음 사람">${i('next')}</button>`}</div>
      <p class="by">${by}${!s.live && mine.length > 1 ? link('다른 질문도 있어요', { act: 'homeMore' }) : ''}</p></section>
      <div class="bench${seat.cls} ${s.live ? 'live' : ''}" ${s.live ? '' : 'data-arrows'} style="${seat.at}">${meCrew(
        c,
      )
        .map((p) =>
          face(p, {
            f: 128,
            mf: 50,
            act: s.live ? '' : 'homeWho',
            v: p,
            on: p === who && !!it,
            wait: !s.live && !s.items.some((x) => x.p === p),
            pressed: s.live ? null : p === who,
          }),
        )
        .join('')}</div>
      <section class="band">${b[0]}${b[1]}<div class="hb last"><button type="button" class="recent"${on({ go: 'm-session' })}>${cover(c.time === 'done' ? 'fish' : 'goethe', { w: 96, mw: 72, alt: '' })}<span><span class="meta">${c.time === 'done' ? '여덟 번째 기록' : '지난 모임'}</span><span class="t3">${BOOK[c.time === 'done' ? 'fish' : 'goethe'].t}</span><span class="link"><span>기록 읽기</span>${i('next')}</span></span></button></div></section></div>`
  },
})
Object.assign(ACTS, {
  homeTab: (c, v) => {
    c.db.homeTab = v
    c.db.who = ''
    c.db.qi = 0
    c.db.qk = 0
  },
  homeWho: (c, v) => {
    c.db.who = v
    c.db.qk = 0
  },
  homeMore: (c) => {
    c.db.qk = c.db.qk ? 0 : 1
  },
  homeStep: (c, v) => {
    const it = homeSay(c).items,
      now = c.db.who || it[c.db.qi || 0]?.p,
      ps = meCrew(c),
      k = ps.indexOf(now)
    c.db.who = ps[(k + +v + ps.length) % ps.length]
    c.db.qk = 0
  },
  rsvp9: (c, v) => {
    c.db.rsvp9 = v
  },
})
