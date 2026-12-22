/* ───────── 검토판: 시안을 보는 도구. 제품 화면이 아니다 ───────── */
const root = document.getElementById('root'),
  $ = (s, e = root) => e.querySelector(s),
  $$ = (s, e = root) => [...e.querySelectorAll(s)]
const BD = { page: 'look', time: 'prep', id: 'h-home', st: 0, size: 'both', cmp: false, role: 'all', need: false }
const RO = new ResizeObserver((es) => es.forEach((e) => fit(e.target)))
const IO = new IntersectionObserver(
  (es) =>
    es.forEach((e) => {
      if (e.isIntersecting) {
        IO.unobserve(e.target)
        e.target.boot?.()
      }
    }),
  { rootMargin: '500px 0px' },
)
const fit = (f) => {
  const vp = f.firstElementChild,
    W = +f.dataset.w,
    k = f.clientWidth / W
  if (!k) return
  vp.style.transform = `scale(${k})`
  if (f.dataset.h) {
    f.style.height = f.dataset.h * k + 'px'
  } else {
    f.style.height = vp.offsetHeight * k + 'px'
  }
}
/* 화면 액자: size d|m, h가 있으면 그 높이의 창, 없으면 화면 전체 길이 */
const frame = (o) => {
  const W = o.size === 'm' ? 390 : 1360,
    f = document.createElement('div'),
    vp = document.createElement('div')
  f.className = `fr ${o.size} ${o.h ? '' : 'long'} ${o.still ? 'still' : ''}`
  f.dataset.w = W
  if (o.h) f.dataset.h = o.h
  vp.className = 'vp'
  vp.style.width = W + 'px'
  if (o.h) vp.style.height = o.h + 'px'
  if (o.still) vp.inert = true
  f.append(vp)
  f.style.height = (o.h || 900) * (o.size === 'm' ? 0.7 : 0.5) + 'px'
  f.boot = () => {
    const db = o.db || Object.assign(fresh(), { time: o.time || 'prep' })
    f.app = mount(vp, o.id, setKV(db, o.kv), {
      box: o.h ? vp : null,
      onGo: o.onGo,
      onDraw: () => requestAnimationFrame(() => fit(f)),
    })
    fit(f)
  }
  RO.observe(f)
  IO.observe(f)
  return f
}
const put = (sel, ...els) => {
  const e = $(sel)
  e.replaceChildren(...els)
}
const drop = () => {
  for (const a of [...LIVE]) if (!a.el.closest('.fr')?.hasAttribute('data-keep')) LIVE.delete(a)
}
const roleName = { host: '호스트', member: '멤버' }
const statesOf = (s) => s.states || (s.times || ['prep']).map((t) => [TIMES.find((x) => x[0] === t)[1], t, ''])
/* 탭 하나가 한 묶음: 맨 앞이 탭을 누르면 나오는 화면, 나머지는 거기서 들어가는 상세 */
const TABS = {
  host: [
    ['모임 운영', ['h-home', 'h-notice', 'h-auto', 'h-sent', 'h-poll', 'h-settings']],
    ['회차', ['h-sessions', 'h-new', 'h-info', 'h-round', 'h-attend', 'h-review', 'h-record', 'h-send', 'h-history']],
    ['멤버', ['h-members', 'h-member', 'h-invite']],
    ['마감·기록', ['h-closing']],
  ],
  member: [
    ['홈', ['m-home', 'm-viewer']],
    ['이번 모임', ['m-now', 'm-write', 'm-questions', 'm-round', 'm-line', 'm-poll']],
    ['노트', ['m-notes']],
    ['모임 기록', ['m-shelf', 'm-archive', 'm-session', 'm-feedback']],
    ['내 공간', ['m-me', 'm-profile', 'm-writings', 'm-lines', 'm-year', 'm-change', 'm-notify', 'm-account']],
    ['어디서나', ['m-inbox', 'm-clubs', 'm-wait']],
  ],
}
/* 지금 화면을 찍은 그림은 저장소에 없다. 그림을 넣고 묶었을 때만 비교를 보여 준다 */
const SHOTS = Object.keys(WASD).length > 0
const shown = () => {
  const seq = Object.values(TABS)
    .flat()
    .flatMap((t) => t[1])
  return [...seq.filter((id) => SCREENS[id]), ...ORDER.filter((id) => !seq.includes(id) && !SCREENS[id].hidden)]
}
const bi = (n) => i(n)
/* 휴대폰에서는 탭 한 줄, 그 탭의 화면 한 줄로 고른다 */
const pick = (id) => {
  const r = SCREENS[id].role,
    tab = TABS[r].find((t) => t[1].includes(id)) || TABS[r][0],
    at = (on) => (on ? ' aria-current="page"' : '')
  return `<nav class="idx-m" aria-label="화면 고르기"><div>${['host', 'member'].map((x) => `<span>${roleName[x]}</span>${TABS[x].map((t) => `<a href="#screen/${t[1][0]}"${at(t === tab)}>${t[0]}</a>`).join('')}`).join('')}</div>${
    tab[1].length > 1
      ? `<div>${tab[1]
          .filter((k) => SCREENS[k])
          .map((k) => `<a href="#screen/${k}"${at(k === id)}>${SCREENS[k].name}</a>`)
          .join('')}</div>`
      : ''
  }</nav>`
}

/* 시점 줄 */
const clock = () =>
  `<nav class="clock" aria-label="시점">${TIMES.map(([k, l, d]) => `<button type="button" data-time="${k}" aria-pressed="${k === BD.time}"><b>${l}</b><span>${d}</span></button>`).join('')}</nav>`

/* 시점마다 두 사람이 보는 화면과 하는 일 */
const STORY = {
  first: {
    h: ['h-home'],
    m: ['m-home'],
    hs: '책과 날짜를 정해 첫 모임을 연다.',
    ms: '초상을 고르고 첫 모임을 기다린다.',
    link: '모임을 열면 멤버 홈이 바로 바뀐다.',
  },
  prep: {
    h: ['h-home', 'h-info'],
    m: ['m-home', 'm-now', 'm-write'],
    hs: '답이 없는 한 사람에게 다시 묻고, 비어 있는 링크를 채운다.',
    ms: '참석을 정하고 두 번째 질문을 적는다.',
    link: '멤버가 동그라미 친 답이 호스트의 탁자에 앉는다.',
  },
  day: {
    h: ['h-home', 'h-round'],
    m: ['m-home', 'm-round'],
    hs: '질문을 하나씩 넘기며 진행한다.',
    ms: '같은 질문을 자기 화면에서 함께 본다.',
    link: '호스트가 넘기면 멤버 화면도 함께 넘어간다.',
  },
  after: {
    h: ['h-home', 'h-attend'],
    m: ['m-home', 'm-line'],
    hs: '온 사람에게 도장을 찍고 모임을 마감한다.',
    ms: '한줄평 한 문장을 남긴다.',
    link: '도장이 찍힌 사람에게 피드백 소식이 간다.',
  },
  record: {
    h: ['h-home', 'h-review', 'h-record'],
    m: ['m-home', 'm-session'],
    hs: '초안의 근거를 확인하고 고친 뒤 승인한다.',
    ms: '다른 사람의 한줄평을 읽으며 기다린다.',
    link: '승인하기 전에는 멤버에게 아무것도 보이지 않는다.',
  },
  done: {
    h: ['h-home', 'h-send', 'h-poll'],
    m: ['m-home', 'm-feedback', 'm-poll'],
    hs: '읽을 사람을 정해 전달하고, 다음 책 투표를 본다.',
    ms: '피드백을 읽고 다음 책에 표를 준다.',
    link: '전달하면 편지가 되어 나간다.',
  },
}
const first = (ids) => ids.find((id) => SCREENS[id])
/* 한 회차 밖에서 생기는 일 */
const TRIPS = [
  [
    '첫 모임을 열 때',
    '아직 아무도 없는 클럽에서 책 한 권으로 시작해요.',
    [
      ['h-new', '첫 모임', '호스트', '책과 날짜만 적으면 열 수 있다.'],
      ['h-home', '첫 모임을 연 뒤', '호스트', '다음 할 일은 함께 읽을 사람을 부르는 것 하나다.'],
      ['h-invite', '첫 모임을 연 뒤의 초대장', '호스트', '건네는 편지에 첫 책이 함께 적힌다.'],
      ['m-now', '첫 모임이 열렸을 때', '첫 멤버', '들어오면 책과 날짜를 보고 참석을 정한다.'],
    ],
  ],
  [
    '새 사람이 들어올 때',
    '받아 주는 사람과 기다리는 사람이 서로 무엇을 보는지 이어 봤어요.',
    [
      ['h-invite', '초대장이 나왔어요', '호스트', '이름과 이메일을 적으면 건넬 링크가 나온다.'],
      ['m-viewer', '', '기다리는 사람', '답을 기다리는 동안 이번 질문과 지난 기록을 읽는다.'],
      ['h-members', '기다리는 사람이 있어요', '호스트', '신청한 사람을 확인하고 언제부터 함께할지 정한다.'],
      ['m-now', '막 들어온 멤버', '새 멤버', '처음 할 일은 참석을 정하는 것 하나다.'],
    ],
  ],
  [
    '다음 책으로 이어질 때',
    '한 표가 다음 모임이 될 때까지 같은 자리에서 이어져요.',
    [
      ['m-poll', '고른 뒤', '멤버', '마음에 드는 책에 한 표를 준다.'],
      ['h-poll', '책을 고를 때', '호스트', '모인 표를 보고 읽을 책을 정한다.'],
      ['h-new', '투표에서 고른 책', '호스트', '정한 책이 이미 적혀 있어 날짜만 고르면 된다.'],
      ['m-now', '새 모임이 열렸을 때', '멤버', '이번 모임 자리에서 새 책과 참석 의사를 만난다.'],
    ],
  ],
  [
    '일이 꼬였을 때',
    '쓰던 글은 남고, 다시 할 일은 하나만 보여요.',
    [
      ['m-write', '올리지 못했을 때', '멤버', '쓰던 질문을 그대로 두고 다시 올린다.'],
      ['h-sent', '한 통이 나가지 않았어요', '호스트', '못 간 한 사람에게만 다시 보낸다.'],
      ['m-round', '연결이 끊겼을 때', '멤버', '화상 모임은 그대로 두고 한 번 눌러 다시 잇는다.'],
      ['h-record', '다른 화면에서 고쳤어요', '호스트', '두 화면에서 고쳐도 어느 쪽도 말없이 덮지 않는다.'],
    ],
  ],
]

const PAGES = {
  look: {
    name: '한눈에',
    html: () => `<section class="open"><h1>회차 하나를,<br>두 사람의 화면으로.</h1><p>호스트가 연 모임이 멤버에게 닿고, 멤버의 답이 다시 호스트에게 돌아와요. 시점을 옮겨 보세요. 두 화면은 서로 이어져 있어서 직접 눌러 볼 수 있어요.</p></section>
      ${clock()}<section class="duo"><div class="duo-h"><p class="cap" id="hs"></p><div id="dh"></div></div><div class="duo-m"><p class="cap" id="ms"></p><div id="dm"></div></div></section>
      <section class="things"><h2>탁자 위의 다섯 가지</h2><p class="bd-lead">정보마다 모양이 정해져 있어요. 처음 보는 화면에서도 무엇인지 바로 알 수 있게요.</p><div id="things"></div></section>
      ${SHOTS ? '<section><h2>가장 많이 바뀐 화면</h2><div class="pairs" id="pairs"></div></section>' : ''}
      <section><h2>모든 화면</h2><div id="wall"></div></section>`,
    run() {
      const db = Object.assign(fresh(), { time: BD.time }),
        s = STORY[BD.time]
      put('#dh', frame({ id: first(s.h) || 'h-home', size: 'd', h: 900, db }))
      put('#dm', frame({ id: first(s.m) || 'm-home', size: 'm', h: 800, db }))
      $('#hs').innerHTML = `<b>호스트 김서우</b> ${s.hs}`
      $('#ms').innerHTML = `<b>멤버 안도윤</b> ${s.ms}`
      $('#things').innerHTML = things()
      if (SHOTS) put('#pairs', ...PAIRS.filter((p) => SCREENS[p[1]]).map(pair))
      put(
        '#wall',
        ...['host', 'member'].map((r) => {
          const g = document.createElement('div')
          g.className = 'wall'
          g.innerHTML = `<h3>${roleName[r]}</h3>`
          TABS[r].forEach(([n, ids]) => {
            const q = document.createElement('section'),
              w = document.createElement('div')
            q.className = 'wall-tab'
            q.innerHTML = `<h4>${n}</h4>`
            w.className = 'wall-in'
            ids.filter((id) => SCREENS[id]).forEach((id) => w.append(tile(id)))
            q.append(w)
            g.append(q)
          })
          return g
        }),
      )
    },
  },
  flow: {
    name: '흐름',
    html: () => `<section class="open"><h1>한 회차가 지나가는 동안</h1><p>위는 호스트, 아래는 멤버예요. 가운데 문장은 두 화면이 이어지는 지점이에요.</p></section><div class="lanes" tabindex="0" role="region" aria-label="회차 흐름">${TIMES.map(([k, l, d]) => `<article class="lane"><header><h2>${l}</h2><p>${d}</p></header><p class="cap">${STORY[k].hs}</p><div class="shots" data-r="h" data-k="${k}"></div><p class="knot">${STORY[k].link}</p><div class="shots" data-r="m" data-k="${k}"></div><p class="cap">${STORY[k].ms}</p></article>`).join('')}</div>
      ${TRIPS.map(([h, d], k) => `<section class="trip"><h2>${h}</h2><p class="bd-lead">${d}</p><div class="trip-in" data-t="${k}"></div></section>`).join('')}
      <section><h2>메뉴는 이렇게 정리했어요</h2><div class="moves">${MOVES.map(([a, b, w]) => `<div><p class="from">${a}</p>${bi('next')}<p class="to">${b}</p><p class="why">${w}</p></div>`).join('')}</div></section>`,
    run() {
      $$('.shots').forEach((e) => {
        const s = STORY[e.dataset.k],
          ids = (e.dataset.r === 'h' ? s.h : s.m).filter((id) => SCREENS[id])
        e.replaceChildren(...ids.map((id) => tile(id, { time: e.dataset.k, size: 'm', h: 700 })))
      })
      $$('.trip-in').forEach((e) =>
        e.replaceChildren(
          ...TRIPS[e.dataset.t][2]
            .filter((x) => SCREENS[x[0]])
            .map(([id, label, who, say]) => {
              const st = statesOf(SCREENS[id]),
                k = Math.max(
                  0,
                  st.findIndex((x) => x[0] === label),
                ),
                d = document.createElement('div')
              d.innerHTML = `<h3>${who}</h3><p class="cap">${say}</p>`
              d.append(tile(id, { size: 'm', h: 760, st: k }))
              return d
            }),
        ),
      )
    },
  },
  screen: {
    name: '화면',
    html: () => {
      const s = SCREENS[BD.id],
        st = statesOf(s)
      return `<div class="book">${pick(BD.id)}<nav class="idx" aria-label="화면 목록">${['host', 'member']
        .map(
          (r) =>
            `<h2>${roleName[r]}</h2>${TABS[r]
              .map(
                ([n, ids], x) =>
                  (n === '어디서나' ? '<p>어디서나</p>' : '') +
                  ids
                    .filter((id) => SCREENS[id])
                    .map(
                      (id, k) =>
                        `<a class="${k || n === '어디서나' ? 'sub' : 'tab'}" href="#screen/${id}"${id === BD.id ? ' aria-current="page"' : ''}>${SCREENS[id].name}</a>`,
                    )
                    .join(''),
              )
              .join('')}`,
        )
        .join('')}</nav>
      <div class="leaf"><header class="lead-row"><div><h1>${s.name}</h1><p class="cap">${roleName[s.role]} 화면${s.path ? `, 지금 주소 ${wbr(s.path)}` : ''}</p></div><div class="ctl"><div class="seg" role="group" aria-label="화면 크기">${[
        ['both', '함께'],
        ['d', '데스크톱'],
        ['m', '모바일'],
      ]
        .map(([k, l]) => `<button type="button" data-size="${k}" aria-pressed="${BD.size === k}">${l}</button>`)
        .join(
          '',
        )}</div>${wasOf(BD.id).length ? `<button type="button" class="tg" data-cmp aria-pressed="${BD.cmp}">지금 화면과 비교</button>` : ''}<a class="tg solid" href="#play/${BD.id}/${st[BD.st]?.[1] || 'prep'}/${BD.size === 'm' ? 'm' : 'd'}/${st[BD.st]?.[2] || ''}">직접 써 보기</a></div></header>
      ${st.length > 1 ? `<div class="chips" role="group" aria-label="상태">${st.map((x, k) => `<button type="button" data-st="${k}" aria-pressed="${k === BD.st}">${x[0]}</button>`).join('')}</div>` : ''}<div class="stage-row ${BD.size}" id="stage"></div>${notes(BD.id)}</div></div>`
    },
    run() {
      const s = SCREENS[BD.id],
        st = statesOf(s)[BD.st] || statesOf(s)[0],
        db = Object.assign(fresh(), { time: st[1] })
      const mk = (size) =>
        frame({
          id: BD.id,
          size,
          time: st[1],
          kv: st[2],
          db,
          onGo: (a) => {
            if (a.id !== BD.id) history.replaceState(null, '', '#screen/' + a.id)
          },
        })
      const out = []
      if (BD.cmp && wasOf(BD.id).length) {
        const all = wasOf(BD.id),
          w = all.includes(BD.pair) ? BD.pair : all[0]
        out.push(wasShot(w, BD.size === 'm' ? 'm' : 'd'), mk(BD.size === 'm' ? 'm' : 'd'))
        if (BD.size === 'both') out.push(wasShot(w, 'm'), mk('m'))
      } else {
        if (BD.size !== 'm') out.push(mk('d'))
        if (BD.size !== 'd') out.push(mk('m'))
      }
      $('#stage').classList.toggle('cmp', BD.cmp)
      put('#stage', ...out)
      $$('.idx-m [aria-current]').forEach((a) => {
        const d = a.parentElement
        d.scrollLeft = a.offsetLeft - (d.clientWidth - a.offsetWidth) / 2
      })
    },
  },
  parts: {
    name: '부품',
    html: () => partsHTML(),
    run() {
      partsRun()
    },
  },
  audit: {
    name: '조사표',
    html: () => {
      const gs = auditGroups(),
        n = (r) => AUDIT.filter((a) => (!r || a.role === r) && (!BD.need || a.need)).length
      return `<section class="open"><h1>지금 화면 ${AUDIT.length}곳을<br>하나씩 봤어요.</h1><p>무엇이 문제였고 시안에서 어떻게 바꿨는지 적었어요.${SHOTS ? ' 그림을 누르면 지금 화면과 시안을 나란히 봐요.' : ''}</p></section>
      <div class="book"><nav class="idx" aria-label="탭으로 가기">${gs.map((g, k) => `${k && gs[k - 1].r === g.r ? '' : `<h2>${roleName[g.r]}</h2>`}<button type="button" data-jump="${k}">${g.n} <span>${g.rows.length}</span></button>`).join('')}</nav>
      <div class="aud${SHOTS ? '' : ' text'}"><div class="a-pick"><div class="seg" role="group" aria-label="역할">${[
        ['all', '모두', n()],
        ['host', '호스트', n('host')],
        ['member', '멤버', n('member')],
      ]
        .map(([k, l, c]) => `<button type="button" data-role="${k}" aria-pressed="${BD.role === k}">${l} ${c}</button>`)
        .join(
          '',
        )}</div><button type="button" class="tg" data-need aria-pressed="${BD.need}">서버를 바꿔야 하는 것 ${AUDIT.filter((a) => a.need && (BD.role === 'all' || a.role === BD.role)).length}</button></div>
      ${gs.map((g, k) => `<section class="a-tab" id="aud-${k}"><h2>${roleName[g.r]}, ${g.n}</h2>${g.rows.map(auditRow).join('')}</section>`).join('')}</div></div>`
    },
    run() {
      $$('[data-was]').forEach((m) => {
        m.src = WAS[m.dataset.was]
      })
      $$('[data-jump]').forEach((x) => {
        x.onclick = () => {
          const g = $('#aud-' + x.dataset.jump)
          g.scrollIntoView({ block: 'start' })
          g.querySelector('h2').tabIndex = -1
          g.querySelector('h2').focus({ preventScroll: true })
        }
      })
      $$('[data-pair]').forEach((x) => {
        x.onclick = () => {
          BD.cmp = true
          BD.pair = x.dataset.pair
          BD.size = 'd'
        }
      })
    },
  },
}
/* 조사표의 줄을 탭 차례로 묶는다. 줄의 자리는 첫 번째 시안 화면이 정한다 */
const plainEnd = (x) => x.replace(/\.$/, '')
const auditGroups = () =>
  ['host', 'member']
    .filter((r) => BD.role === 'all' || BD.role === r)
    .flatMap((r) =>
      TABS[r].map(([n, ids]) => ({
        r,
        n,
        rows: AUDIT.filter((a) => a.role === r && ids.includes(a.to[0]) && (!BD.need || a.need)).sort(
          (a, z) => ids.indexOf(a.to[0]) - ids.indexOf(z.to[0]),
        ),
      })),
    )
    .filter((g) => g.rows.length)
const wbr = (p) => p.replace(/([/?&=])(?=[^/?&=])/g, '$1<wbr>')
const auditRow = (a) =>
  `<article>${SHOTS ? `<div class="a-was">${WASD[a.was + '-d'] ? `<a href="#screen/${(a.to || []).find((id) => SCREENS[id]) || 'h-home'}" data-pair="${a.was}" aria-label="${a.now}, 지금 화면과 시안 비교"><img loading="lazy" data-was="${a.was}-d"${a.at ? ` class="at" style="--x:${a.at[0]};--y:${a.at[1]};--z:${a.at[2] || 100}%"` : ''} alt="지금의 ${a.now} 화면"></a>` : ''}</div>` : ''}<div><h3>${a.now}</h3>${a.path ? `<p class="cap">${wbr(a.path)}</p>` : ''}</div><div><h4>문제</h4><ul>${a.find.map((x) => `<li>${plainEnd(x)}</li>`).join('')}</ul></div><div><h4>시안</h4><ul>${a.fix.map((x) => `<li>${plainEnd(x)}</li>`).join('')}</ul>${a.need ? `<p class="need">${bi('incident')}${a.need}</p>` : ''}<p class="to">${(
    a.to || []
  )
    .filter((id) => SCREENS[id])
    .map((id) => `<a href="#screen/${id}">${SCREENS[id].name}${bi('next')}</a>`)
    .join('')}</p></div></article>`
const wasOf = (id) => {
  const near = (a) => (a.to[0] === id ? 0 : 2) + (a.path === SCREENS[id].path ? 0 : 1)
  return [
    ...new Set(
      AUDIT.filter((a) => (a.to || []).includes(id) && WASD[a.was + '-d'])
        .sort((a, b) => near(a) - near(b))
        .map((a) => a.was),
    ),
  ]
}
const wasShot = (k, size) => {
  const f = document.createElement('figure')
  f.className = `was ${size}`
  f.innerHTML = `<figcaption>지금</figcaption><img src="${WAS[`${k}-${size}`] || WAS[`${k}-d`]}" alt="지금 화면">`
  return f
}
const notes = (id) => {
  const a = AUDIT.filter((x) => (x.to || []).includes(id))
  return a.length
    ? `<section class="notes"><h2>무엇을 바꿨나</h2>${a.map((x) => `<div><h3>${x.now}</h3><ul>${x.fix.map((t) => `<li>${plainEnd(t)}</li>`).join('')}</ul>${x.need ? `<p class="need">${bi('incident')}${x.need}</p>` : ''}</div>`).join('')}</section>`
    : ''
}
const tile = (id, o = {}) => {
  const s = SCREENS[id],
    a = document.createElement('a'),
    st = statesOf(s)[o.st || 0]
  a.className = `tile ${o.size || 'd'}`
  a.href = `#screen/${id}${o.st ? '/' + o.st : ''}`
  a.append(frame({ id, size: o.size || 'd', h: o.h || 860, time: o.time || st[1], kv: o.time ? '' : st[2], still: 1 }))
  const n = document.createElement('span')
  n.textContent = s.name
  a.append(n)
  return a
}
const PAIRS = [
  ['h-dash', 'h-home', '모임 운영'],
  ['34', 'm-now', '이번 모임'],
  ['59', 'h-sessions', '회차'],
  ['67', 'h-notice', '모임 공지'],
  ['h-edit-att', 'h-attend', '출석 확인'],
  ['48', 'm-me', '내 공간'],
]
const pair = ([w, id, l]) => {
  const d = document.createElement('div')
  d.className = 'pair'
  d.innerHTML = `<h3>${l}</h3>`
  const r = document.createElement('div')
  r.className = 'pair-in'
  const wk = WASD[w + '-d'] ? w : wasOf(id)[0]
  if (wk) {
    const f = document.createElement('figure')
    f.className = 'was d crop'
    f.innerHTML = `<figcaption>지금</figcaption><img src="${WAS[wk + '-d']}" alt="지금의 ${l} 화면">`
    r.append(f)
  }
  const t = tile(id, { h: 1000 })
  t.querySelector('span').textContent = '시안'
  r.append(t)
  d.append(r)
  return d
}
const MOVES = [
  [
    '모임 운영 안에 대시보드 두 개',
    '모임 운영 한 장',
    '같은 숫자가 네 번 나왔어요. 지금 할 일, 사람, 질문만 남겼어요.',
  ],
  ['편집 탭, 마감 단계, 다음 작업 단추', '회차 여섯 단계 한 줄', '열기부터 전달까지 어디서든 같은 줄로 오가요.'],
  ['이번 모임 아래에 펼쳐지던 옛 화면', '이번 모임 한 면', '참석, 읽기, 질문, 밑줄을 한 번씩만 보여요.'],
  ['AI 모델, 클럽 소개가 있던 운영 홈', '클럽 설정', '회차마다 쓰지 않는 것은 한곳에 모았어요.'],
  ['내 공간과 노트에 흩어진 내 글', '내 공간의 내가 쓴 글', '책별로 묶고 들어가는 길을 하나로 줄였어요.'],
  ['이름 없는 책 아이콘', '멤버 화면 단추', '호스트가 멤버 화면으로 가는 길에 이름을 붙였어요.'],
]
const things = () => `<div class="app five"><div class="five-in">
  <div class="fv"><div class="ob">${cover('fish', { w: 128, tilt: 1 })}</div><h3 class="t3">책</h3><p class="meta">회차는 책이에요. 화면의 색은 책에서만 와요.</p></div>
  <div class="fv w"><div class="ob">${table(['seowoo', 'doyun', 'yujin'], { f: 92, mf: 76 })}</div><h3 class="t3">얼굴</h3><p class="meta">사람은 초상과 이름으로 불러요. 온다고 하면 먹선 위에 앉아요.</p></div>
  <div class="fv w"><div class="ob">${slip(Q[2])}</div><h3 class="t3">쪽지</h3><p class="meta">누가 쓴 말이에요. 이름과 쪽수가 늘 함께 있어요.</p></div>
  <div class="fv"><div class="ob"><div class="mini-letter"><span class="post" style="background:var(--c-mint)"><img src="${ART.crowmail}" alt=""></span><b>안도윤 님께</b><i></i><i></i></div></div><h3 class="t3">편지</h3><p class="meta">초대, 공지, 피드백처럼 보내고 받는 일이에요.</p></div>
  <div class="fv"><div class="ob pencil"><b class="u t2">지금</b>${mark('done', '끝')}${tally(3)}</div><h3 class="t3">연필</h3><p class="meta">붓 밑줄은 지금, 체크는 끝, 바를 정 자는 표예요.</p></div></div></div>`

const draw = () => {
  drop()
  const [p = 'look', a, b, c, d] = location.hash.slice(1).split('/')
  if (p === 'bare') return bare(a, b, c)
  if (p === 'play') return play(a, b, c, d)
  BD.page = PAGES[p] ? p : 'look'
  if (p === 'screen' && SCREENS[a]) {
    if (BD.id !== a) BD.st = 0
    BD.id = a
    if (b) BD.st = +b
  }
  const P0 = PAGES[BD.page]
  document.title = `ReadMates 화면 시안, ${P0.name}`
  root.className = 'bd ' + BD.page
  root.innerHTML = `<header class="bar"><a class="who" href="#look" aria-label="첫 화면">${LOGO}</a><nav aria-label="시안 목차">${Object.entries(
    PAGES,
  )
    .map(
      ([k, v]) =>
        `<a href="#${k}${k === 'screen' ? '/' + BD.id : ''}"${k === BD.page ? ' aria-current="page"' : ''}>${v.name}</a>`,
    )
    .join('')}</nav><p>로컬 시안</p></header><main>${P0.html()}</main>`
  P0.run?.()
}
const bare = (id, time, extra) => {
  const db = fresh()
  if (time) db.time = time
  root.className = 'bare'
  root.innerHTML = ''
  mount(root, id, setKV(db, extra))
}
const play = (id, time = 'prep', size = 'd', extra = '') => {
  root.className = 'play'
  root.innerHTML = `<div class="pbar"><a href="#screen/${id}">${i('prev')}시안으로</a>${clock().replace('class="clock"', 'class="clock mini"')}<div class="seg">${[
    ['d', '데스크톱'],
    ['m', '모바일'],
  ]
    .map(([k, l]) => `<button type="button" data-psize="${k}" aria-pressed="${size === k}">${l}</button>`)
    .join('')}</div></div><div class="pv ${size}"></div>`
  BD.time = time
  $$('[data-time]').forEach((x) => x.setAttribute('aria-pressed', x.dataset.time === time))
  const box = $('.pv'),
    db = Object.assign(fresh(), { time }),
    A = mount(box, id, setKV(db, extra), {
      box,
      onGo: (a) => history.replaceState(null, '', `#play/${a.id}/${db.time}/${size}`),
    })
  root.onclick = (e) => {
    const t = e.target.closest('[data-time],[data-psize]')
    if (!t) return
    if (t.dataset.time) {
      db.time = t.dataset.time
      BD.time = db.time
      $$('[data-time]').forEach((x) => x.setAttribute('aria-pressed', x === t))
      A.sync()
      history.replaceState(null, '', `#play/${A.id}/${db.time}/${size}`)
    } else location.hash = `#play/${A.id}/${db.time}/${t.dataset.psize}`
  }
}
root.addEventListener('click', (e) => {
  if (root.classList.contains('play')) return
  const t = e.target.closest('[data-time],[data-size],[data-cmp],[data-st],[data-role],[data-need]')
  if (!t || t.closest('.app')) return
  const y = scrollY
  if (t.dataset.time) BD.time = t.dataset.time
  else if (t.dataset.size) BD.size = t.dataset.size
  else if (t.dataset.st) BD.st = +t.dataset.st
  else if (t.dataset.role) BD.role = t.dataset.role
  else if ('need' in t.dataset) BD.need = !BD.need
  else BD.cmp = !BD.cmp
  if (t.dataset.time && BD.page === 'look') {
    $$('.clock button').forEach((x) => x.setAttribute('aria-pressed', x === t))
    for (const f of $$('.duo .fr')) LIVE.delete(f.app)
    const s = STORY[BD.time],
      db = Object.assign(fresh(), { time: BD.time })
    put('#dh', frame({ id: first(s.h) || 'h-home', size: 'd', h: 900, db }))
    put('#dm', frame({ id: first(s.m) || 'm-home', size: 'm', h: 800, db }))
    $('#hs').innerHTML = `<b>호스트 김서우</b> ${s.hs}`
    $('#ms').innerHTML = `<b>멤버 안도윤</b> ${s.ms}`
    return
  }
  const sel = [...t.attributes]
    .filter((a) => a.name.startsWith('data-'))
    .map((a) => `[${a.name}="${a.value}"]`)
    .join('')
  draw()
  scrollTo(0, y)
  $(sel)?.focus({ preventScroll: true })
})
addEventListener('hashchange', () => {
  root.onclick = null
  draw()
  if (!location.hash.startsWith('#play')) scrollTo(0, 0)
})
