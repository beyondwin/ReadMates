// 내가 쓴 글: 책마다 한 장. 한줄평이 그 장의 제목이 되고 질문과 서평이 뒤따른다.
screen('m-writings', {
  role: 'member',
  tab: 'me',
  name: '내가 쓴 글',
  path: '/app/me/records',
  times: ['prep', 'done', 'first'],
  states: [
    ['모든 글', 'prep'],
    ['질문만 볼 때', 'prep', 'wrTab=q'],
    ['서평만 볼 때', 'prep', 'wrTab=r'],
    ['전달한 뒤', 'done'],
    ['첫 글을 쓰기 전', 'first'],
  ],
  view(c) {
    const n = recCount(c),
      a = recAll(c),
      t = c.db.wrTab || 'all',
      show = (k) => t === 'all' || t === k,
      top = recBack(c, 'm-me')
    if (!n.all)
      return `<div class="in">${top}${onePage('girlpen', `아직 남긴 글이<br>${u('없어요.')}`, ...(meNew(c) && !meOut(c) && c.time === 'prep' ? ['이번 모임의 질문 두 개로 시작해요. 쓴 글은 책마다 여기에 모여요.', btn('질문 쓰기', { kind: 'red', icon: 'pen', go: 'm-write' })] : ['모임이 열리면 질문 두 개로 시작해요. 쓴 글은 책마다 여기에 모여요.', btn('이번 모임으로', { kind: 'red', next: 1, go: 'm-now' })]))}</div>`
    const list = a.filter((x) => (show('q') && x.q.length) || (show('l') && x.l) || (show('r') && x.r))
    const one = (x) => {
      const now = x.b === 'fish' && c.time === 'prep',
        line = show('l') && x.l,
        qs2 = show('q') ? x.q : [],
        rev = show('r') && x.r,
        all = t === 'all'
      return `<article class="mrw-book${now ? ' now' : ''}"><button type="button" class="mrw-cover"${on(now ? { go: 'm-now' } : { act: 'recOpen', v: x.b })}>${cover(x.b, { w: 168, mw: 74, alt: '' })}<span><span class="t3">${BOOK[x.b].t}</span><span class="meta">${now ? '이번 모임' : `${recOrd(x.b)} 모임`}</span><span class="meta">${recDay(x.b, recYear(x.b) !== 2026)}</span></span></button>
        <div class="mrw-body">${line ? `<blockquote class="mrw-line">${x.l.t}</blockquote>` : all && !now ? `<p class="mrw-line none">한줄평을 비워 두었어요.</p>` : ''}
          ${qs2.length ? `<ul class="mrw-qs">${qs2.map((q) => `<li><button type="button"${on(now ? { go: 'm-write' } : { act: 'recQOpen', v: `${x.b}:${q.at}` })}><span class="mrw-at num">${parseInt(q.at) || ''}<small>쪽</small></span><span class="mrw-q">${q.t}${q.th ? `<span class="body">${q.th}</span>` : ''}</span>${i(now ? 'pen' : 'next')}</button></li>`).join('')}</ul>` : ''}
          ${rev ? `<div class="mrw-rev"><div class="prose">${x.r.t.map((p) => `<p>${p}</p>`).join('')}</div>${link('서평 고치기', { icon: 'pen', act: 'layer', v: `recWrite+rev:${x.b}` })}</div>` : ''}
          ${all && now ? `<div class="btns mrw-act">${x.q.length < 2 ? btn('질문 쓰기', { kind: 'red', icon: 'pen', go: 'm-write' }) : ''}<span class="meta">29일까지 적어 주세요</span></div>` : all && !now ? `<div class="btns mrw-act">${x.l ? '' : link('한줄평 쓰기', { icon: 'pen', act: 'layer', v: `recWrite+line:${x.b}` })}${x.r ? '' : link('서평 쓰기', { icon: 'pen', act: 'layer', v: `recWrite+rev:${x.b}` })}</div>` : ''}</div></article>`
    }
    return `<div class="in">${top}<section class="mrw-top"><div>${state(`${recNum(n.books)} 권을 읽으며<br>${u(`${recNum(n.all)} 번`)} 적었어요.`)}</div><img src="${ART.girlpen}" alt=""></section>
      ${tabs(
        [
          ['all', '모두', n.all],
          ['q', '질문', n.q],
          ['l', '한줄평', n.l],
          ['r', '서평', n.r],
        ].map(([k, l, x]) => [k, l, { act: 'recWr', v: k, n: x }]),
        t,
      )}
      <div class="mrw-list ${t}">${list.map(one).join('')}</div>
      <p class="mrw-end">${link('파일로 내려받기', { icon: 'download', act: 'layer', v: 'recDownload' })}</p></div>`
  },
})
ACTS.recWr = (c, v) => {
  c.db.wrTab = v
}

// 내 밑줄: 줄 친 공책. 왼쪽 여백에 쪽수를 크게 적고, 문장마다 손으로 그은 선이 있다.
const recPg = (x) => `<span class="mrl-pg num">${x.pg}<small>쪽</small></span>`
screen('m-lines', {
  role: 'member',
  tab: 'me',
  name: '내 밑줄',
  path: '/app/me/reading',
  times: ['prep', 'done', 'first'],
  states: [
    ['모든 책', 'prep'],
    ['한 권만 볼 때', 'prep', 'lnBook=goethe'],
    ['질문을 다섯 개 다 썼을 때', 'prep', 'q=5,layer=recFull'],
    ['전달한 뒤', 'done'],
    ['첫 밑줄 전', 'first'],
    ['저장하지 못했을 때', 'prep', 'layer=recLineEdit+3,lnBad=1'],
  ],
  view(c) {
    const all =
        c.time === 'first'
          ? (c.db.pass || []).map((x, k) => ({ id: `n${k}`, b: 'fish', pg: parseInt(x.at) || 0, t: x.t }))
          : recPass(c),
      top = recBack(c, 'm-me'),
      open = c.time === 'prep',
      add = open || c.time === 'first'
    if (!all.length)
      return `<div class="in">${top}${onePage('glasses', `다시 펼칠 문장을<br>${u('적어 두세요.')}`, '읽다가 멈춘 곳을 옮겨 적으면 책마다 여기에 모여요. 나만 볼 수 있어요.', btn('밑줄 남기기', { kind: 'red', icon: 'plus', act: 'layer', v: 'passage' }))}</div>`
    const order = ['fish', ...recBooks(c)].filter((b, k, l) => l.indexOf(b) === k && all.some((x) => x.b === b)),
      sel = order.includes(c.db.lnBook) ? c.db.lnBook : '',
      newest = all.find((x) => x.b === order[0])
    return `<div class="in">${top}<section class="mrl-top"><div>${state(`${recNum(all.length)} 문장에<br>${u('밑줄을 그었어요.')}`)}<p class="mrl-only">${mark('lock', '나만 볼 수 있어요')}</p></div>${add ? btn('밑줄 남기기', { kind: 'red', icon: 'plus', act: 'layer', v: 'passage' }) : ''}</section>
      ${order.length > 1 ? `<nav class="mrl-pick scroll" aria-label="책 고르기"><button type="button" class="all" aria-pressed="${!sel}"${on({ act: 'recLnBook', v: '' })}>모든 책</button>${order.map((b) => `<button type="button" aria-pressed="${sel === b}" aria-label="${esc(BOOK[b].t)}, ${all.filter((x) => x.b === b).length}개"${on({ act: 'recLnBook', v: b })}><i style="background:var(--c-${BOOK[b].c})"></i>${BOOK[b].t}</button>`).join('')}</nav>` : ''}
      <div class="mrl-note">${order
        .filter((b) => !sel || b === sel)
        .map((b) => {
          const now = b === 'fish' && open
          return `<section aria-label="${esc(BOOK[b].t)}"><h2><button type="button"${on(now ? { go: 'm-now' } : { act: 'recOpen', v: b })}>${BOOK[b].t}<span class="meta">${now ? '이번 모임' : `${recOrd(b)} 모임`}</span></button></h2>${all
            .filter((x) => x.b === b)
            .sort((x, y) => x.pg - y.pg)
            .map(
              (x) =>
                `<div class="mrl-1">${recPg(x)}<p>${recUnderline(esc(x.t), x.id === newest.id && now)}</p><div class="mrl-act">${now ? link('질문으로 옮기기', { next: false, act: 'recToQ', v: x.id }) : ''}<button type="button" class="mrl-pen" aria-label="${x.pg}쪽 밑줄 고치기"${on({ act: 'layer', v: `recLineEdit+${x.id}` })}>${i('pen')}</button></div></div>`,
            )
            .join('')}</section>`
        })
        .join('')}</div>
      <p class="mrw-end">${link('파일로 내려받기', { icon: 'download', act: 'layer', v: 'recDownload' })}</p></div>`
  },
})
const recLineOf = (c, id) => recPass(c).find((x) => x.id === String(id))
LAYER.recLineEdit = (c, id) => {
  const x = recLineOf(c, id)
  if (!x) return ''
  const pg = c.db.lnPg ?? String(x.pg),
    t = c.db.lnT ?? x.t,
    bad = !+pg ? '쪽수를 적어 주세요.' : !t.trim() ? '문장을 적어 주세요.' : ''
  return dialog(
    '밑줄 고치기',
    [
      `<p class="body ps-only">${i('lock')}《${BOOK[x.b].t}》에 그은 밑줄이에요. 나만 볼 수 있어요.</p>`,
      `<label class="ps-pg"><span class="sr">쪽수</span><input inputmode="numeric" maxlength="5" value="${esc(pg)}"${on({ act: 'recLnPg' })}>쪽에서</label>`,
      `<div class="ruled ps"><textarea class="lined" rows="3" maxlength="1000" aria-label="밑줄 그은 문장"${on({ act: 'recLnT' })}>${esc(t)}</textarea></div>`,
      bad ? `<p class="hint bad">${i('incident')}${bad}</p>` : '',
      c.db.lnBad ? alertLine('밑줄을 저장하지 못했어요.', '적은 문장은 그대로 있어요. 다시 저장해 주세요.') : '',
    ],
    [
      link('밑줄 지우기', { next: false, act: 'layer', v: `recLineDel+${id}` }),
      btn('그만두기', { act: 'recLnOff' }),
      btn('저장', { kind: 'red', act: 'recLnSave', v: id, off: !!bad }),
    ],
    { wide: 1 },
  )
}
LAYER.recLineDel = (c, id) => {
  const x = recLineOf(c, id)
  return x
    ? dialog(
        '이 밑줄을 지울까요?',
        `<p class="mrl-del">${recUnderline(esc(x.t))}</p><p class="body" style="margin-top:14px">《${BOOK[x.b].t}》 ${x.pg}쪽. 되돌릴 수 없어요.</p>`,
        [btn('그대로 두기', { act: 'recLnOff' }), btn('밑줄 지우기', { kind: 'red', act: 'recLnDrop', v: id })],
      )
    : ''
}
LAYER.recFull = () =>
  dialog(
    '질문을 다섯 개 다 썼어요',
    '<p class="body">하나를 고치거나 지우면 이 문장을 옮길 수 있어요. 밑줄은 그대로 있어요.</p>',
    [btn('그만두기', { act: 'close' }), btn('내 질문 보기', { kind: 'red', next: 1, go: 'm-write' })],
  )
const recLnClear = (c) => {
  c.db.lnPg = undefined
  c.db.lnT = undefined
  c.db.lnBad = 0
  c.db.layer = null
}
Object.assign(ACTS, {
  recLnBook: (c, v) => {
    c.db.lnBook = v || ''
  },
  recLnPg: (c, v) => {
    c.db.lnPg = v.replace(/\D/g, '')
  },
  recLnT: (c, v) => {
    c.db.lnT = v
  },
  recLnOff: recLnClear,
  recLnSave: (c, id) => {
    const x = recLineOf(c, id)
    if (!x) return
    recPassSet(c, String(id), { pg: +(c.db.lnPg ?? x.pg), t: (c.db.lnT ?? x.t).trim() })
    recLnClear(c)
    c.db.toast = '밑줄을 고쳤어요'
  },
  recLnDrop: (c, id) => {
    recPassSet(c, String(id), null)
    recLnClear(c)
    c.db.toast = '밑줄을 지웠어요'
  },
  recToQ: (c, id) => {
    const x = recLineOf(c, id)
    if (!x) return
    if (mtMine(c).length > 4) {
      c.db.layer = ['recFull']
      return
    }
    if (mtMine(c).length > 1) c.db.ed = mtMine(c).length
    c.db.draft = `“${x.t}” ` + (c.db.draft || '')
    c.db.draftAt = String(x.pg)
    c.db.nextToast = '질문 칸에 옮겨 적었어요'
    c.go('m-write')
  },
})
