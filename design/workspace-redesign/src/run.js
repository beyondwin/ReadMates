// 시안 실행부: 화면 하나를 띄우고, 누르면 이동하거나 상태를 바꾼다. 같은 db를 쓰는 화면끼리는 함께 바뀐다.
const LIVE = new Set()
const fallback = (id) =>
  id.startsWith('host-step-')
    ? { open: 'h-info', prep: 'h-home', meet: 'h-round', close: 'h-attend', record: 'h-record', send: 'h-send' }[
        id.slice(10)
      ]
    : id
/* 옆으로 미는 줄: 고른 것이 줄 밖에 있으면 보이는 곳까지 옆으로만 민다 */
const SLIDE = '.tabs,.shelf,.scroll,.hs-rv-seats,.hs-books'
const slide = (el) =>
  el.querySelectorAll(SLIDE).forEach((x) => {
    const t =
      x.scrollWidth > x.clientWidth + 2 && x.querySelector('[aria-selected=true],[aria-pressed=true],[aria-current]')
    if (!t) return
    const a = t.getBoundingClientRect(),
      b = x.getBoundingClientRect(),
      z = b.width / x.offsetWidth || 1,
      l = (a.left - b.left) / z,
      r = l + a.width / z
    if (r > x.clientWidth - 8) x.scrollLeft += r - x.clientWidth + 40
    else if (l < 8) x.scrollLeft += l - 40
  })
/* 첫 모임이 없으면 볼 것이 없는 화면들. 모임을 만들면 열린다 */
const EARLY = {
  'h-info': 1,
  'h-attend': 1,
  'h-round': 1,
  'h-record': 1,
  'h-review': 1,
  'h-send': 1,
  'h-history': 1,
  'h-member': 1,
  'm-write': 1,
  'm-questions': 1,
  'm-line': 1,
  'm-round': 1,
  'm-session': 1,
  'm-feedback': 1,
  'm-change': 1,
  'm-archive': 1,
}
const early = (c) =>
  c.time !== 'first' ||
  !EARLY[c.id] ||
  (c.id === 'h-info' && (c.db.made || c.db.draft9)) ||
  (c.id === 'm-write' && c.db.made)
    ? ''
    : `<div class="in">${
        c.id[0] === 'h'
          ? onePage(
              'catsleep',
              c.id === 'h-member' ? `아직 다른<br>${u('멤버가 없어요.')}` : `첫 모임을 열면<br>${u('볼 수 있어요.')}`,
              c.id === 'h-member'
                ? '초대를 받아들인 사람이 생기면 여기에서 만나요.'
                : '책과 날짜만 정하면 시작할 수 있어요.',
              c.id === 'h-member'
                ? btn('첫 사람 초대하기', { kind: 'red', icon: 'letter', go: 'h-invite' })
                : btn('첫 모임 만들기', { kind: 'red', next: 1, go: 'h-new' }),
            )
          : onePage(
              'catsleep',
              `첫 모임이 열리면<br>${u('볼 수 있어요.')}`,
              '김서우 님이 책과 날짜를 정하면 이번 모임에 바로 보여요.',
              btn('이번 모임으로', { go: 'm-now' }),
            )
      }</div>`
/* 바뀐 곳만 갱신한다. 쓰고 있는 입력칸은 건드리지 않아 한글 조합이 끊기지 않고, 움직임은 새로 생긴 요소에서만 재생된다 */
const morph = (a, b) => {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) {
    b.classList?.add('just')
    a.replaceWith(b)
    return
  }
  if (a.nodeType !== 1) {
    if (a.data !== b.data) a.data = b.data
    return
  }
  for (const { name } of [...a.attributes])
    if (!b.hasAttribute(name) && !(name === 'open' && a.nodeName === 'DETAILS')) a.removeAttribute(name)
  for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value)
  if (a.nodeName === 'INPUT' || a.nodeName === 'TEXTAREA') {
    const v = a.nodeName === 'INPUT' ? b.getAttribute('value') || '' : b.textContent
    if (a !== document.activeElement && a.value !== v) a.value = v
    return
  }
  const x = [...a.childNodes],
    y = [...b.childNodes]
  y.forEach((n, k) => {
    if (x[k]) morph(x[k], n)
    else {
      n.classList?.add('just')
      a.append(n)
    }
  })
  x.slice(y.length).forEach((n) => n.remove())
}
const mount = (host, id, db, o = {}) => {
  const el = document.createElement('div')
  el.className = 'app'
  host.append(el)
  const A = { el, id, db, was: [], o, box: o.box || null }
  const ctx = () => ({
    db: A.db,
    id: A.id,
    get time() {
      return A.db.time
    },
    go: A.go,
    A,
  })
  A.place = () => {
    const H = el.scrollHeight,
      wide = el.clientWidth > 760
    let at, vh
    if (A.box) {
      at = A.box.scrollTop
      vh = A.box.clientHeight
    } else {
      vh = wide ? 880 : 800
      at = Math.max(0, Math.min((A.y || 0) - vh * 0.5, H - vh))
    }
    el.style.setProperty('--at', at + 'px')
    el.style.setProperty('--vh', vh + 'px')
  }
  A.draw = () => {
    A.place()
    const s = o.raw ? { role: o.role || 'member' } : SCREENS[A.id]
    if (!s) return
    const f = document.activeElement,
      keep =
        f && el.contains(f)
          ? { act: f.dataset.act, v: f.dataset.v, go: f.dataset.go, a: f.selectionStart, b: f.selectionEnd }
          : null
    const side = [...el.querySelectorAll(SLIDE)].map((x) => x.scrollLeft)
    const c = ctx()
    el.dataset.role = s.role
    const html = o.raw
        ? `<div class="scope">${f1(o.raw(c))}${A.db.layer ? LAYER[A.db.layer[0]](c, A.db.layer[1]) : ''}${A.db.toast ? toast(A.db.toast) : ''}</div>`
        : shell(s, early(c) || f1(s.view(c)), c),
      key = `${A.id}/${A.db.time}`
    if (A.key === key && el.firstElementChild) {
      const t = document.createElement('template')
      t.innerHTML = html
      morph(el.firstElementChild, t.content.firstElementChild)
      ;[...el.querySelectorAll(SLIDE)].forEach((x, k) => {
        if (side[k]) x.scrollLeft = side[k]
      })
    } else {
      el.innerHTML = html
      A.key = key
      slide(el)
    }
    const dlg = el.querySelector('[role=dialog]')
    if (dlg && !A.box) {
      const need = dlg.offsetHeight + 80,
        H = el.clientHeight
      if (H < need) el.style.minHeight = need + 'px'
    } else if (!dlg) el.style.minHeight = ''
    if (keep && document.activeElement !== f) {
      const n = [...el.querySelectorAll('[data-act],[data-go]')].find(
        (x) => x.dataset.act === keep.act && x.dataset.v === keep.v && x.dataset.go === keep.go,
      )
      if (n && (!dlg || dlg.contains(n))) {
        n.focus({ preventScroll: true })
        if (keep.a != null && n.setSelectionRange)
          try {
            n.setSelectionRange(keep.a, keep.b)
          } catch {}
      } else if (dlg) dlg.querySelector('input,textarea,[aria-checked],button')?.focus({ preventScroll: true })
    }
    o.onDraw?.(A)
  }
  A.own = () => {
    if (!o.raw) A.db.by = SCREENS[A.id].role
  }
  A.sync = () => {
    for (const B of LIVE) if (B === A || B.db === A.db) B.draw()
  }
  A.go = (to) => {
    if (to === '@home') to = SCREENS[A.id].role === 'host' ? 'h-home' : 'm-home'
    to = fallback(to)
    if (to === 'm-home' && meVis({ db: A.db })) to = 'm-viewer'
    if (!SCREENS[to]) {
      A.say('이 시안에는 없는 화면이에요')
      return
    }
    delete el.dataset.live
    if (to !== A.id) A.was.push(A.id)
    A.id = to
    A.db.by = SCREENS[to].role
    A.db.layer = null
    A.db.toast = A.db.nextToast || ''
    A.db.nextToast = ''
    A.sync()
    ;(A.box || o.scroller)?.scrollTo?.(0, 0)
    o.onGo?.(A)
    if (A.db.toast) A.fade()
  }
  A.say = (t) => {
    A.own()
    A.db.toast = t
    A.sync()
    A.fade()
  }
  A.fade = () => {
    clearTimeout(A.t)
    A.t = setTimeout(() => {
      A.db.toast = ''
      A.sync()
    }, 2600)
  }
  const act = (name, v, target) => {
    A.own()
    if (name === 'layer') {
      A.db.layer = v.split('+')
      A.from = target
      A.sync()
      el.querySelector('[role=dialog] :is(input,textarea,[role=radio],button)')?.focus({ preventScroll: true })
      return
    }
    if (name === 'close') {
      A.db.layer = null
      A.sync()
      if (A.from?.isConnected) A.from.focus({ preventScroll: true })
      return
    }
    if (name === 'toast') {
      if (v) A.say(v)
      return
    }
    if (name === 'account') {
      A.db.layer = A.db.layer ? null : ['account']
      A.from = target
      A.sync()
      el.querySelector('[role=dialog] button')?.focus({ preventScroll: true })
      return
    }
    if (!ACTS[name]) return
    const had = A.db.toast,
      open = A.db.layer
    el.dataset.live = 1
    ACTS[name](ctx(), v, target)
    A.sync()
    if (A.db.toast && A.db.toast !== had) A.fade()
    /* 창이 새로 열리면 초점을 안으로, 닫히면 눌렀던 단추로 */
    if (A.db.layer && !open) {
      A.from = target
      el.querySelector('[role=dialog] :is(input,textarea,[role=radio],button)')?.focus({ preventScroll: true })
    } else if (open && !A.db.layer && A.from?.isConnected) A.from.focus({ preventScroll: true })
  }
  const mark = (t) => {
    const a = t.getBoundingClientRect(),
      b = el.getBoundingClientRect()
    A.y = (a.top - b.top) * (el.offsetWidth / b.width)
  }
  el.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-act]')
    if (!t || !el.contains(t) || t.matches('input,textarea')) return
    if (t.classList.contains('veil') && e.target !== t) return
    mark(t)
    e.preventDefault()
    t.dataset.go ? A.go(t.dataset.go) : act(t.dataset.act, t.dataset.v, t)
  })
  el.addEventListener('input', (e) => {
    const t = e.target
    if (t.dataset.act) act(t.dataset.act, t.value, t)
  })
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && A.db.layer) {
      act('close')
      e.stopPropagation()
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('a[data-go]')) {
      e.preventDefault()
      e.target.click()
    }
    if (e.key === 'Tab' && A.db.layer) {
      const f = [...el.querySelectorAll('[role=dialog] :is(button,input,textarea,a[tabindex])')].filter(
        (x) => !x.disabled,
      )
      if (!f.length) return
      const first = f[0],
        last = f.at(-1)
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    const g = e.target.closest('[role=tablist],[role=radiogroup],[data-arrows]')
    if (g && (g.matches('[role=radiogroup]') ? /^Arrow/ : /^Arrow(Left|Right)$/).test(e.key)) {
      const all = [...g.querySelectorAll('button')].filter((x) => !x.disabled),
        k = all.indexOf(e.target)
      if (k > -1) {
        e.preventDefault()
        const n = all[(k + (/Right|Down/.test(e.key) ? 1 : -1) + all.length) % all.length]
        n.focus()
        n.click()
      }
    }
  })
  LIVE.add(A)
  A.draw()
  A.drop = () => {
    LIVE.delete(A)
    el.remove()
  }
  return A
}
const setKV = (db, extra) => {
  if (extra)
    for (const kv of extra.split(',')) {
      const [k, v] = kv.split('=')
      db[k] = k === 'layer' ? v.split('+') : v === '' ? '' : isNaN(v) ? decodeURIComponent(v) : +v
    }
  return db
}
