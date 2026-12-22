// 시안용 작은 렌더러와 공통 부품. 부품 이름은 컴포넌트 장의 이름과 같다.
const f1 = (v) => (Array.isArray(v) ? v.map(f1).join('') : v === false || v == null || v === true ? '' : String(v))
const h = (s, ...v) => s.reduce((a, x, i) => a + x + (i < v.length ? f1(v[i]) : ''), '')
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const at = (o = {}) =>
  Object.entries(o)
    .map(([k, v]) => (v == null || v === false ? '' : ` ${k}="${esc(v === true ? '' : v)}"`))
    .join('')
/* 이동은 go, 동작은 act 하나로만 */
const on = (o) => at({ 'data-go': o.go, 'data-act': o.act, 'data-v': o.v })

const INK = {
  video:
    'M2 5Q2 4 4 4H15Q17 4 17 6V9L23 5V19L17 15V18Q17 20 15 20H4Q2 20 2 18ZM4.5 6.5V17.5H14.6V6.5ZM17 11.5V12.5L21 15V9Z',
  incident: 'M12 1L23.6 21.5H.4ZM12 5L4 19.5H20ZM10.8 9H13.2L13 14.2H11ZM10.9 15.6H13.1V17.8H10.9Z',
  people:
    'M8 3C1 3 1 13 8 13C15 13 15 3 8 3ZM8 5C12 5 12 11 8 11C4 11 4 5 8 5ZM1 21C1 12 15 12 15 21H12.6C12.6 15 3.4 15 3.4 21ZM14 3Q22 1 22 8Q21 14 14 13L15 11Q20 11 19.5 7Q19 4 15.5 5ZM15 14Q23 13 23 21H20.5Q20.3 16 16 16Z',
  library:
    'M1 3L5.4 2L5.8 21L1 21.8ZM7.4 5L11.6 5.3L11.3 21H7ZM13 3.2L17.6 2L23 20L18.3 21.7ZM16.6 10L17 11.6L19.1 11L18.6 9.5Z',
  ribbon: 'M4 22L4.8 3L20 2.4L19.8 22.1L12.1 17ZM7 5L6.6 17.4L12 14L17.4 17.6L17.6 4.9Z',
  letter: 'M1 5L22.6 3.3L23 19L1.5 20.5ZM5 6.8L12 11.3L19 5.8ZM3.4 8.5L4 18L20.7 16.9L20.3 7.8L12.2 14.4Z',
  quote:
    'M1 20Q10 18 23 19L20 21L2 22ZM3 14L3.5 8Q4 3 11 2L11 5Q6 6 7 9L10 9L9 15ZM13 14L14 8Q15 3 22 2L22 5Q17 6 18 9L21 9L20 15Z',
  menu: 'M2 8Q9 6.9 22 7.6L21.6 9.1L1.6 10ZM2 15L22 14.7L21 16.8L2.5 17.5Z',
  pen: 'M1.5 22.6L3 16.8L14.8 5L19.4 9.3L7.6 21.1ZM3.6 20.4L6.2 19.8L4.1 17.8ZM16 3.9L18.7 1.4Q19.7.6 21.6 2.7Q23.5 4.6 22.6 5.7L20.4 8.2ZM11 21.5Q15 19.9 23 21L21.1 22.6Z',
  next: 'M2 11.7Q7 10.6 19.2 11L12.4 4.4L14.3 3.8L23.3 12L13.9 21L12.5 19L19 12.8L1.3 13.8Z',
  prev: 'M22 11.7Q17 10.6 4.8 11L11.6 4.4L9.7 3.8L.7 12L10.1 21L11.5 19L5 12.8L22.7 13.8Z',
  more: 'M3 8L5 7.4L12 14.1L19.4 7L21 8.6L12.2 17.1Z',
  tick: 'M1 13L3 11.7L9 16L21.7 3.9L22.6 6.5L9.4 20Z',
  close: 'M3 4L5.4 3L12.2 10.3L19 2.5L21.5 4.4L13.7 12L21 19.7L19 21L12 13.6L4.8 21L3 19.8L10.4 12.2Z',
  bookmark: 'M4 22L4.8 3L20 2.4L19.8 22.1L12.1 17Z',
  bell: 'M1 19Q4 16 4.5 10Q5 5 10 4L10.6 1L13.7 1.4L14 4Q19 4 19.8 11Q20 15 23 18.4ZM7 10Q7 14 5 16.7L19 16.3Q18 15 17.2 10C16 4.5 8 5 7 10M9 20Q12 26 15.5 20Z',
  book: 'M2 4Q8 3 12 6Q16 3 22.5 3L22 20Q16 19 12 22Q7 19 1.5 20ZM4 6L3.9 17.5Q8 17 11 19L10.9 8Q9 6 4 6M13.1 8L13 19Q16 17 20 17.4L20.2 5.4Q16 5 13.1 8',
  talk: 'M1 3Q10 1 23 3L22 17Q18 19 12 19L5 23L5.7 19L2 18ZM3.6 5L4 16L8 16.5L7.8 19L11 16.8Q18 16.7 20 15.5L20.5 5ZM6 8L18 7L17 9L6 10ZM6.5 12L14 11.7L13 14L6 14Z',
  list: 'M2 4H5L4 7H1ZM8 4L23 3L22 6L7 6.5ZM2 11H5L4 14H1ZM8 11L22 10L21 13L7 13.5ZM2 18H5L4 21H1ZM8 18L23 17L22 20L7 20.5Z',
  plus: 'M2 11L11 10.5L10.7 2L13.2 1.7L13.6 10.6L22 10L21.7 13L13.5 13.4L13 22L10.5 21.5L10.7 13.6L2 14Z',
  calendar:
    'M2 5L6 4.7L6.4 1H9V4.3L15 4V1H18V4L22 3.6L22.5 21L2 22ZM4.5 10V19.6L20 19L19.6 9.5ZM7 13H10V16H7ZM13 13L16.5 12L16 16H13Z',
  search: 'M14 17C3 23-5 7 6 2Q18-2 19 10Q19 13 16 15L23 21L20 23ZM9 4C1 6 2 17 11 15.8C19 14 18 3 9 4Z',
  time: 'M1 12C1-2 23-3 23 12C23 27 1 27 1 12ZM3.6 12C3 24 21 23 20.5 12C20 0 4 1 3.6 12ZM11 6L13 5L13 11L17 14L15 16L10 12Z',
  star: 'M12 0L15 9L24 8L17 14L20 23L12 18L4 23L7 14L0 9L9 9Z',
  lock: 'M3 10L6 10C5-1 19-2 18 9L21 9L21 21L3 22ZM8.5 10L15.5 9.4C16 1 7.7 3 8.5 10ZM10.5 14L11 18H13L14 13Z',
  person: 'M6 7C6 0 18-1 18 7C18 15 6 15 6 7ZM2 22Q2 14 12 14Q22 14 22 21Z',
  download: 'M10.5 2L13.7 1.6L13.3 12L18 7.5L20 9.2L12 17L4 10L5.8 8L10.7 12.2ZM2 18.5L22 18L21 21L2.4 21.5Z',
}
const i = (n) =>
  `<svg class="i i-${n}" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${INK[n]}"/></svg>`
const LOGO = __LOGO__
const logo = () => `<a class="logo" data-go="@home" tabindex="0" role="link" aria-label="ReadMates 홈">${LOGO}</a>`

/* 글자 */
const u = (s) => `<em class="u">${s}</em>` // 붓 밑줄
const state = (s, tag = 'h1') => `<${tag} class="state">${s}</${tag}>`

/* 단추와 링크 */
const btn = (label, o = {}) =>
  `<button type="button" class="btn ${o.kind || ''} ${o.sm ? 'sm' : ''}"${on(o)}${o.off ? ' disabled' : ''}>${o.icon ? i(o.icon) : ''}<span>${label}</span>${o.next ? i('next') : ''}</button>`
const link = (label, o = {}) =>
  `<button type="button" class="link ${o.cls || ''}"${on(o)}>${o.icon ? i(o.icon) : ''}<span>${label}</span>${o.next === false || o.icon ? '' : i(o.back ? 'prev' : 'next')}</button>`
const back = (label, go) =>
  `<button type="button" class="link back"${on({ go })}>${i('prev')}<span>${label}</span></button>`

/* 표시: 색이 아니라 표식과 말로 */
const MARK = {
  done: ['tick', ''],
  now: ['pen', 'now'],
  wait: ['time', 'off'],
  warn: ['incident', 'now'],
  lock: ['lock', 'off'],
  off: ['', 'off'],
}
const mark = (k, label) => `<span class="mark ${MARK[k][1]}">${MARK[k][0] ? i(MARK[k][0]) : ''}${label}</span>`

/* 얼굴 */
const sz = (d, m, k) => ` style="${d ? `--d${k}:${d}px;` : ''}${m ? `--m${k}:${m}px;` : ''}"`
const av = (p, f, m) => `<span class="av"${sz(f, m, 'f')}><img src="${ART[P[p].art]}" alt=""></span>`
const face = (p, o = {}) =>
  `<${o.act || o.go ? 'button type="button"' : 'span'} class="face ${o.on ? 'on' : ''} ${o.wait ? 'wait' : ''}" style="--df:${o.f || 72}px;${o.mf ? `--mf:${o.mf}px` : ''}"${on(o)}${o.pressed != null ? ` aria-pressed="${o.pressed}"` : ''}><span class="pic"><img src="${ART[P[p].art]}" alt="">${o.on ? `<i style="--m:url(${MASK(P[p].art)})"></i>` : ''}${o.stamp ? `<span class="stamp">${o.stamp}</span>` : ''}</span><span>${o.label || P[p].name}</span></${o.act || o.go ? 'button' : 'span'}>`
const table = (ps, o = {}) =>
  `<div class="table ${o.away ? 'away' : ''}">${ps.map((p) => face(p, { f: o.f || 84, mf: o.mf || 66, wait: o.wait, act: o.act, v: p, on: o.on === p, stamp: o.stamp && o.stamp(p), pressed: o.pressed && o.pressed(p) })).join('')}</div>`
const pile = (ps) => `<span class="pile" aria-hidden="true">${ps.map((p) => av(p)).join('')}</span>`

/* 책 */
const cover = (b, o = {}) => {
  const k = BOOK[b],
    w = `--dw:${o.w || 220}px;${o.mw ? `--mw:${o.mw}px` : ''}`
  if (COVER[k.img] && !o.type)
    return `<span class="cover ${o.tilt ? 'tilt' : ''} ${o.cls || ''}" style="${w};--ar:${k.ar || 0.68}"><img src="${COVER[k.img]}" alt="${o.alt === '' ? '' : esc(k.t) + ' 표지'}"></span>`
  return `<span class="cover type ${o.tilt ? 'tilt' : ''} ${o.cls || ''}" style="${w};background:var(--c-${k.c});color:${LIGHT[k.c] ? 'var(--paper)' : 'var(--ink)'}"><span>${k.t}</span>${k.art && (o.w || 220) > 110 ? `<img src="${ART[k.art]}" alt="">` : ''}<small>${k.a}</small></span>`
}
const LIGHT = { forest: 1, brick: 1, plum: 1, denim: 1 }

/* 쪽지 */
const slip = (q, o = {}) =>
  `<div class="slip">${av(q.p, o.f)}<p class="who">${P[q.p].name}${q.at ? ` <span>${q.at}</span>` : ''}</p><p class="say">${q.t}</p>${o.acts ? `<div class="acts btns">${f1(o.acts)}</div>` : ''}</div>`

/* 회차 여섯 단계: 홈과 회차 상세가 같은 줄을 쓴다 */
const STEPS = [
  ['open', '열기'],
  ['prep', '준비'],
  ['meet', '모임'],
  ['close', '마감'],
  ['record', '기록'],
  ['send', '전달'],
]
/* 회차 여섯 단계. now는 회차가 와 있는 단계, here는 보고 있는 화면. 보고 있는 곳은 붓 밑줄, 와 있는 곳은 연필이다 */
const rail = (now, here = now, still) => {
  const n = STEPS.findIndex((s) => s[0] === now),
    all = now === 'end'
  return `<nav class="rail" aria-label="이번 회차 단계">${STEPS.map(([k, l], x) => {
    const done = all || x < n,
      at = x === n && k !== here
    return `<a class="${done ? 'done' : ''}${at ? ' at' : ''}"${still ? '' : ` role="link" tabindex="0"${on({ go: `host-step-${k}` })}`}${k === here ? ` aria-current="${k === now ? 'step' : 'page'}"` : ''}>${done ? i('tick') : at ? i('pen') : ''}<span>${l}</span>${done ? '<span class="sr">끝남</span>' : at ? '<span class="sr">지금 단계</span>' : ''}</a>`
  }).join('')}</nav>`
}

/* 구획, 줄, 분류 */
const sec = (title, body, o = {}) =>
  `<section class="sec ${o.cls || ''}"><header><h2 class="t2">${title}</h2>${o.end || ''}</header>${f1(body)}</section>`
const row = (o) =>
  `<${o.go || o.act ? 'button type="button"' : 'div'} class="row"${on(o)}>${o.lead || ''}<span class="grow"><span class="t3" style="display:block">${o.t}</span>${o.s ? `<span class="meta" style="display:block">${o.s}</span>` : ''}</span><span class="end">${f1(o.end)}${o.go || o.act ? i(o.icon || 'next') : ''}</span></${o.go || o.act ? 'button' : 'div'}>`
const rows = (...r) => `<div class="rows">${f1(r)}</div>`
const tabs = (list, cur) =>
  `<div class="tabs" role="tablist">${list.map(([k, l, o = {}]) => `<button type="button" role="tab" aria-selected="${k === cur}"${on(o)}>${l}${o.n != null ? `<small>${o.n}</small>` : ''}</button>`).join('')}</div>`

/* 입력 */
const field = (label, o = {}) =>
  `<label class="field ${o.bad ? 'bad' : ''} ${o.cls || ''}"><span>${label}${o.sub ? `<small>${o.sub}</small>` : ''}</span>${o.pick ? `<button type="button" class="pick"${on(o)}><span style="flex:1">${o.pick}</span>${i(o.icon || 'more')}</button>` : o.area ? `<textarea rows="${o.rows || 3}" placeholder="${esc(o.ph || '')}"${o.bad ? ' aria-invalid="true"' : ''}${on(o)}>${esc(o.val || '')}</textarea>` : `<input value="${esc(o.val || '')}" placeholder="${esc(o.ph || '')}"${o.bad ? ' aria-invalid="true"' : ''}${on(o)}>`}${o.bad ? `<p class="hint bad">${i('incident')}${o.bad}</p>` : o.hint ? `<p class="hint">${o.hint}</p>` : ''}</label>`
const opt = (label, o = {}) =>
  `<button type="button" role="${o.sq ? 'checkbox' : 'radio'}" aria-checked="${!!o.on}" class="opt ${o.sq ? 'sq' : ''}"${on(o)}><span class="box"></span><span><span class="t3" style="display:block">${label}</span>${o.s ? `<span class="meta" style="display:block">${o.s}</span>` : ''}</span></button>`
const sw = (v, o = {}) =>
  `<span class="switch" role="group" aria-label="${o.label || ''}"><button type="button" aria-pressed="${!!v}"${on({ ...o, v: '1' })}>켬</button><button type="button" aria-pressed="${!v}"${on({ ...o, v: '0' })}>끔</button></span>`
const circle = (list, cur, act) =>
  `<div class="circle" role="group" aria-label="참석 의사">${list.map(([k, l]) => `<button type="button" aria-pressed="${k === cur}"${on({ act, v: k })}>${l}</button>`).join('')}</div>`
const read = (v) => `<div class="read" style="--v:${v}" role="img" aria-label="${v}퍼센트 읽음"><i></i><b></b></div>`

/* 바를 정: 표와 횟수 */
const JUNG = ['M5 6Q20 4 35 6', 'M20 6Q21 18 20 34', 'M21 19Q28 18 33 18', 'M10 19Q11 27 10 34', 'M3 35Q20 32 38 35']
const tally = (n) => {
  let s = ''
  for (let k = 0; k < n; k += 5)
    s += `<svg viewBox="0 0 41 40" aria-hidden="true">${JUNG.slice(0, Math.min(5, n - k))
      .map((d) => `<path d="${d}"/>`)
      .join('')}</svg>`
  return `<span class="tally" role="img" aria-label="${n}표">${s}</span>`
}

/* 책장 */
const spine = (b, o = {}) => {
  const k = BOOK[b]
  return `<button type="button" class="spine ${o.cls || ''}" style="--h:${o.h || 340 + ((k.t.length * 23) % 70)}px;background:var(--c-${k.c});color:${LIGHT[k.c] ? 'var(--paper)' : 'var(--ink)'}"${on(o)} aria-label="${k.n}번째 ${esc(k.t)}"><b>${k.n}</b><span class="ti">${k.t}</span>${i(o.icon || 'book')}</button>`
}
/* 달력 */
const cal = (y, m, day, o = {}) => {
  const first = new Date(y, m - 1, 1).getDay(),
    n = new Date(y, m, 0).getDate()
  return `<div class="cal"><header><button type="button" aria-label="이전 달">${i('prev')}</button>${y}년 ${m}월<button type="button" aria-label="다음 달">${i('next')}</button></header><div class="grid">${[...'일월화수목금토'].map((d) => `<span>${d}</span>`).join('')}${'<i></i>'.repeat(first)}${Array.from(
    { length: n },
    (_, x) => x + 1,
  )
    .map(
      (d) =>
        `<button type="button"${on({ act: o.act, v: d })} aria-pressed="${d === day}"${d < (o.min || 0) ? ' disabled' : ''}>${d}</button>`,
    )
    .join('')}</div></div>`
}
/* 편지 */
const letter = (o) =>
  `<article class="letter ${o.cls || ''}"><span class="post" style="background:var(--c-${o.c || 'mint'})"><img src="${ART[o.art || 'crowmail']}" alt=""></span>${o.to ? `<p class="t3">${o.to}</p>` : ''}${f1(o.body)}${o.from ? `<p class="from">${o.from}</p>` : ''}</article>`
const alertLine = (t, s, act) =>
  `<div class="alert" role="alert">${i('incident')}<span class="grow">${t}<span class="meta">${s}</span></span>${act || ''}</div>`
const saved = (s) => `<span class="saved">${i('tick')}${s}</span>`

/* 창과 알림 줄 */
const dialog = (title, body, foot, o = {}) =>
  `<div class="veil" data-act="close"><div class="region"><div class="dialog ${o.wide ? 'wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title.replace(/<[^>]+>/g, ''))}"><header><h2 class="t2">${title}</h2><button type="button" data-act="close" aria-label="닫기">${i('close')}</button></header>${f1(body)}${foot ? `<footer>${f1(foot)}</footer>` : ''}</div></div></div>`
const toast = (s) => `<div class="toast" role="status"><span>${i('tick')}${s}</span></div>`
const empty = (art, title, body, action) =>
  `<div class="empty"><img src="${ART[art]}" alt=""><div><p class="t2">${title}</p>${body ? `<p class="body" style="margin-top:8px">${body}</p>` : ''}${action ? `<div class="btns" style="margin-top:20px">${f1(action)}</div>` : ''}</div></div>`

/* 껍데기 */
const NAV = {
  member: [
    ['home', '홈', 'talk', 'm-home'],
    ['now', '이번 모임', 'book', 'm-now'],
    ['notes', '노트', 'quote', 'm-notes'],
    ['archive', '모임 기록', 'library', 'm-shelf'],
    ['me', '내 공간', 'person', 'm-me'],
  ],
  host: [
    ['home', '모임 운영', 'calendar', 'h-home'],
    ['sessions', '회차', 'book', 'h-sessions'],
    ['members', '멤버', 'people', 'h-members'],
    ['closing', '마감·기록', 'library', 'h-closing'],
  ],
}
const unread = (c) => mtNew(c).length
const shell = (s, body, c) => {
  const role = s.role,
    me = s.me || (role === 'host' ? 'seowoo' : c.db.me),
    plain = typeof s.plain === 'function' ? s.plain(c) : s.plain,
    vis = s.viewer || (role === 'member' && meVis(c)),
    nav = plain ? [] : vis ? NAV.member.slice(0, 4) : NAV[role]
  const items = (dock) =>
    nav
      .map(
        ([k, l, ic, go]) =>
          `<a role="link"${on({ go })}${k === s.tab ? ' aria-current="page"' : ''} tabindex="0">${dock ? i(ic) : ''}<span>${l}</span></a>`,
      )
      .join('')
  return `<div class="scope"><header class="top"><div class="in">${logo()}<nav class="nav" aria-label="${role === 'host' ? '운영' : '멤버'} 메뉴">${items()}</nav><div class="tools">${
    role === 'host'
      ? `<button type="button" class="swap"${on({ go: 'm-home' })}>멤버 화면</button>`
      : plain || vis
        ? ''
        : `<button type="button" class="bell" aria-label="받은 알림${unread(c) ? `, 새 알림 ${unread(c)}개` : ''}"${on({ go: 'm-inbox' })}>${i('bell')}${unread(c) ? `<b>${unread(c)}</b>` : ''}</button>`
  }<button type="button" data-act="account" aria-haspopup="dialog" aria-label="${P[me].name} 계정 메뉴">${role === 'host' ? `<span class="av" style="--df:36px;background:var(--paper);border-radius:50%;padding:3px"><img src="${ART[P[me].art]}" alt=""></span>` : av(me, 38)}<span class="name">${P[me].name}</span>${i('more')}</button></div></div></header><main>${body}</main>${plain ? '' : `<nav class="dock" aria-label="아래 메뉴">${items(1)}</nav>`}${c.db.layer && (!c.db.by || c.db.by === role) ? LAYER[c.db.layer[0]](c, c.db.layer[1]) : ''}${c.db.toast && (!c.db.by || c.db.by === role) ? toast(c.db.toast) : ''}</div>`
}
const SCREENS = {},
  ORDER = [],
  ACTS = {},
  LAYER = {}
const screen = (id, o) => {
  SCREENS[id] = { id, ...o }
  ORDER.push(id)
}
const AUDIT = []
