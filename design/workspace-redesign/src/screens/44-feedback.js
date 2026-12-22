// 피드백: 천천히 읽는 편지 한 통. 나에게 온 장이 먼저, 모임 이야기가 그다음이다. 밑줄 친 말을 누르면 그때 한 말이 곁에 펼쳐진다.
const RECSTAMP = { fish: 'mint', goethe: 'clay', charlie: 'mustard', zidae: 'mint' }
const recEv = (c, d, t) =>
  t.replace(/\[\[(\w)\|(.+?)\]\]/g, (_, k, x) =>
    d.ev?.[k]
      ? `<a href="#" class="mrf-ev"${on({ act: 'recEvOpen', v: k })} aria-expanded="${c.db.fe === k}">${x}</a>`
      : x,
  )
/* 근거: 열린 것 하나만. 넓은 화면에서는 편지 옆 여백에, 좁은 화면에서는 바로 아래에 놓인다 */
const recNoteOf = (c, d, ...ts) => {
  const k = c.db.fe,
    e = k && d.ev?.[k],
    t = ts.join(' ')
  return e && t.includes(`[[${k}|`)
    ? `<aside class="mrf-note" aria-label="그때 한 말"><p class="meta">${e[0]}</p><blockquote>“${e[1]}”</blockquote><p class="body">${e[2]}</p></aside>`
    : ''
}
/* 닫힌 근거는 여백에 시각만 남긴다. 편지 옆이 그날의 시계가 된다 */
const recPara = (c, d, t) => {
  const k = (t.match(/\[\[(\w)\|/) || [])[1],
    n = recNoteOf(c, d, t)
  return `<div class="mrf-p"><p>${recEv(c, d, t)}</p>${n || (k && d.ev?.[k] ? `<button type="button" class="mrf-at" tabindex="-1" aria-hidden="true"${on({ act: 'recEvOpen', v: k })}>${d.ev[k][0]}</button>` : '')}</div>`
}
const recPages = (c, d) => `${d.p.map((t) => recPara(c, d, t)).join('')}
  ${d.did ? `<section class="mrf-did"><h2>지난번에 해 보기로 한 일</h2><p class="t2"><span class="mrf-tick"></span>${d.did[0]}</p>${recPara(c, d, d.did[1])}</section>` : ''}
  ${d.think ? `<section class="mrf-think"><h2>한 번 더 생각해 볼 점</h2><p class="t2">${d.think[0]}</p>${recPara(c, d, d.think[1])}</section>` : ''}
  <section class="mrf-next"><h2>다음 모임에서 해 볼 일</h2><ol>${d.next.map((t) => `<li class="t2">${t}</li>`).join('')}</ol></section>`
/* 모임 이야기: 편지가 아니라 함께 펼쳐 보는 장이라 종이 위에 바로 쓴다 */
const recClub = (c, b, tag = 'h2') => {
  const d = RECFB[b].club,
    line = ([n, t]) => `<div><dt>${n}</dt><dd>${t}</dd></div>`
  return `<section class="mrf-memo"><div class="prose">${d.p.map((t) => `<p>${t}</p>`).join('')}</div>${d.facts ? `<dl class="mrf-facts">${d.facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : ''}</section>
  ${d.scenes ? sec('이날의 장면', `<div class="mrf-scenes">${d.scenes.map((s) => `<article><h3 class="t2">${s.t}</h3><p class="meta">${s.at}</p><dl>${s.d.map(line).join('')}</dl><p class="body">${s.why}</p></article>`).join('')}</div>`) : ''}
  ${d.good ? `<section class="mrf-two"><div><h2 class="t2">잘된 점</h2>${d.good.map(([t, s]) => `<p class="mrf-say">${t}</p><p class="body">${s}</p>`).join('')}</div><div><h2 class="t2">아쉬운 점</h2>${d.bad.map(([t, s]) => `<p class="mrf-say">${t}</p><p class="body">${s}</p>`).join('')}</div></section>` : ''}
  ${d.share ? sec('누가 얼마나 말했나요', `<div class="mrf-share">${d.share.map(([n, v]) => `<div><span>${n}</span><i style="--v:${v / d.share[0][1]}"></i><b class="num">${v}%</b></div>`).join('')}</div><p class="hint">녹음을 글로 옮긴 양으로 셌어요. 많이 말한 순서일 뿐, 잘한 순서가 아니에요.</p>`) : ''}
  ${d.steps ? sec('여덟 번을 지나오며', `<div class="mrf-steps">${d.steps.map(([w, t]) => `<div><p class="mrf-say">${t}</p><p class="meta">${w}</p></div>`).join('')}</div><h3 class="t3 mrf-h3">회차마다 함께한 사람</h3><div class="mrf-came">${d.came.map((n, k) => `<div>${tally(n).replace(`${n}표`, `${k + 1}회 ${n}명`)}<span class="num">${k + 1}회</span></div>`).join('')}</div><h3 class="t3 mrf-h3">되풀이되는 일</h3><div class="rows">${d.again.map(([t, s, k]) => row({ t, end: mark(k, s) })).join('')}</div>`) : ''}
  ${d.next ? `<section class="mrf-two"><div><h2 class="t2">다음 모임에 해 보면 좋을 일</h2><ol class="mrf-ol">${d.next.map((t) => `<li>${t}</li>`).join('')}</ol></div><div><h2 class="t2">이어 갈 질문</h2><ol class="mrf-ol">${d.cont.map((t) => `<li>${t}</li>`).join('')}</ol></div></section>` : ''}`
}
const recSheets = (c, b) => {
  const d = RECFB[b],
    k = d.club,
    ps = recSpeak(b),
    all = [...(k.scenes ? [0, 1] : [0]), ...ps],
    n = all.length,
    head = (x) => `<header><span>읽는사이 ${recOrd(b)} 모임</span><span class="num">${x + 1} / ${n}</span></header>`,
    quote = (e) => `<blockquote>“${e[1]}” <span>${e[0]}</span></blockquote>`
  return all
    .map(
      (p, x) =>
        `<article class="mrf-sheet">${head(x)}${
          p === 0
            ? `<h2>${recPlain(k.h)}</h2>${k.p.map((t) => `<p>${t}</p>`).join('')}${(k.scenes || []).map((s) => `<h3>${s.t}</h3>${s.d.map(([w, t]) => `<p class="ln"><b>${w}</b> ${t}</p>`).join('')}`).join('')}`
            : p === 1
              ? `<h2>${k.good[0][0]}.</h2><p>${k.good[0][1]}</p><h3>${k.bad[0][0]}</h3><p>${k.bad[0][1]}</p><h3>누가 얼마나 말했나요</h3><p>${k.share.map(([w, v]) => `${w} ${v}%`).join(', ')}</p><h3>다음 모임에 해 보면 좋을 일</h3>${k.next.map((t) => `<p>${t}</p>`).join('')}<h3>이어 갈 질문</h3>${k.cont.map((t) => `<p>${t}</p>`).join('')}`
              : `<p class="to">${P[p].name}</p><h2>${recPlain(d.who[p].h)}</h2>${d.who[p].p.map((t) => `<p>${t.replace(/\[\[\w\|(.+?)\]\]/g, '$1')}</p>`).join('')}${Object.values(d.who[p].ev).slice(0, 2).map(quote).join('')}${d.who[p].think ? `<h3>${d.who[p].think[0]}</h3><p>${d.who[p].think[1].replace(/\[\[\w\|(.+?)\]\]/g, '$1')}</p>` : ''}<h3>다음 모임에서 해 볼 일</h3>${d.who[p].next.map((t) => `<p>${t}</p>`).join('')}`
        }</article>`,
    )
    .join('')
}
const recOthers = (c, b) => {
  const l = recBooks(c).filter((x) => x !== b && recDoc(c, x))
  return l.length
    ? sec(
        '다른 모임의 피드백',
        `<div class="mrf-more">${l.map((x) => `<button type="button"${on({ act: 'recFb', v: x })}>${cover(x, { w: 128, mw: 84, alt: '' })}<span><span class="t3">${BOOK[x].t}</span><span class="meta">${recOrd(x)} 모임</span></span></button>`).join('')}</div>`,
      )
    : ''
}

screen('m-feedback', {
  role: 'member',
  tab: 'archive',
  name: '피드백',
  path: '/app/feedback/:id',
  times: ['done', 'prep', 'record'],
  plain: (c) => !!c.db.print,
  states: [
    ['나에게 온 피드백', 'done'],
    ['모임 이야기', 'done', 'fbWho=club'],
    ['다른 사람에게 온 피드백', 'done', 'fbWho=yunseo'],
    ['내 말인지 확인할 때', 'done', 'fbLink=ask'],
    ['내 말을 잇지 않았을 때', 'done', 'fbLink=off'],
    ['예전 형식의 짧은 피드백', 'prep', 'sess=charlie'],
    ['인쇄할 때', 'done', 'print=1'],
    ['정리하는 동안', 'record'],
    ['피드백이 없는 모임', 'prep', 'sess=inside'],
    ['글을 열 수 없을 때', 'done', 'fbDoc=bad'],
    ['둘러보기 멤버', 'done', 'me=bom'],
  ],
  view(c) {
    const b = recSess(c),
      top = recBack(c, 'm-session'),
      page = (...a) => `<div class="in">${top}${onePage(...a)}</div>`
    if (recViewer(c))
      return page(
        'crowmail',
        `피드백은<br>${u('정식 멤버')}가 함께 읽어요.`,
        `${P.seowoo.name} 님이 받아들이면 열려요. 그동안 질문과 한줄평을 읽어 보세요.`,
        btn('이날의 기록 읽기', { kind: 'red', next: 1, act: 'recOpen', v: b }),
      )
    if (!b || recRaw(c, b))
      return page(
        'crowpen',
        `피드백을<br>${u('정리하고 있어요.')}`,
        `${P.seowoo.name} 님이 확인하면 이 자리에서 읽을 수 있어요.`,
        btn('이날의 질문 읽기', { next: 1, act: 'recOpen', v: b }),
      )
    if (!recDoc(c, b))
      return page(
        'catsleep',
        `이 모임에는<br>${u('피드백이 없어요.')}`,
        `《${BOOK[b].t}》를 읽은 날에는 대화를 녹음하지 않았어요. 질문과 하이라이트는 남아 있어요.`,
        btn('이날의 기록 읽기', { next: 1, act: 'recOpen', v: b }),
      )
    if (c.db.fbDoc === 'bad')
      return page(
        'loupe',
        `피드백을<br>${u('펼치지 못했어요.')}`,
        `글의 형식이 맞지 않아요. ${P.seowoo.name} 님이 고치면 다시 열 수 있어요.`,
        [btn('다시 불러오기', { kind: 'red', act: 'recDocFix' }), link('이날의 기록 읽기', { act: 'recOpen', v: b })],
      )
    const d = RECFB[b],
      ps = recSpeak(b),
      lk = recLinkOf(c, b),
      mine = lk === 'on' && d.who.doyun,
      w = ps.includes(c.db.fbWho) || c.db.fbWho === 'club' ? c.db.fbWho : mine ? 'doyun' : 'club',
      me = mine && w === 'doyun',
      x = d.who[w]
    if (c.db.fe == null) c.db.fe = 'a'
    if (c.db.print) {
      const n = ps.length + (d.club.scenes ? 2 : 1)
      return `<div class="in mrf-print"><button type="button" class="link back"${on({ act: 'recPrint', v: '' })}>${i('prev')}<span>피드백</span></button><section class="mrf-ptop"><div>${state(`${recNum(n)} 장으로<br>${u('인쇄돼요.')}`)}<p class="lead">모두에게 온 글과 근거가 된 말이 함께 나와요. 내 말을 이어 둔 표시와 회고는 나오지 않아요.</p></div>${btn('인쇄하기', { kind: 'red', act: 'toast', v: '시안에서는 인쇄 창을 열지 않아요' })}</section><div class="mrf-sheets">${recSheets(c, b)}</div></div>`
    }
    const list = [
      ...(mine ? [['doyun', '안도윤 님께']] : []),
      ['club', '모임 이야기'],
      ...ps.filter((p) => !mine || p !== 'doyun').map((p) => [p, P[p].name]),
    ].map(([k, l]) => [k, l, { act: 'recWho', v: k }])
    const ask = lk === 'ask' && (!c.db.fbWho || c.db.fbWho === 'club'),
      e = d.who.doyun?.ev.a
    const stand = `<div class="mrf-stand${me ? ' me' : ''}">${me ? `<img src="${ART[P.doyun.art]}" alt="">` : w === 'club' && !ask ? `<img class="all" src="${ART.ensemble}" alt="">` : ''}${cover(b, { w: me ? 132 : 206, mw: me ? 66 : 92, alt: '' })}</div>`
    const hero = ask
      ? `<section class="mrf-hero ask"><div><h1 class="t1">이 말을 한 사람이<br>${u('안도윤 님인가요?')}</h1><blockquote>“${e[1]}”</blockquote><p class="meta">${recOrd(b)} 모임, ${e[0]}</p><div class="btns">${btn('제가 한 말이에요', { kind: 'red', act: 'recLink', v: `${b}:on` })}${btn('아니에요', { act: 'recLink', v: `${b}:off` })}</div><p class="hint">${P.seowoo.name} 님이 물었어요. ${d.until || ''} 답할 수 있고, 다른 멤버에게는 보이지 않아요.</p></div>${stand}</section>`
      : `<section class="mrf-hero"><div>${state((w === 'club' ? d.club : x).h)}<p class="meta mrf-of">${w === 'club' || me ? '' : `<b>${P[w].name}</b> 님에게 온 피드백, `}${recOrd(b)} 모임, 《${BOOK[b].t}》</p></div>${stand}</section>`
    const say = !me && w !== 'club' ? `<blockquote class="big-quote">“${Object.values(x.ev)[0][1]}”</blockquote>` : ''
    return `<div class="in">${top}${hero}${tabs(list, w)}
      ${
        w === 'club'
          ? `${ask ? `<h2 class="t1 mrf-clubh">${recPlain(d.club.h)}</h2>` : ''}<div class="mrf-club">${recClub(c, b)}</div>`
          : `<article class="letter mrf-letter"><span class="post" style="background:var(--c-${RECSTAMP[b]})"><img src="${ART.crowmail}" alt=""></span><p class="t3">${P[w].name} 님께</p><p class="meta">${d.sent}</p>${say}<div class="mrf-text">${recPages(c, x)}</div></article>`
      }
      <section class="mrf-foot"><p class="body">AI가 대화를 정리하고 ${P.seowoo.name} 님이 확인했어요. 기억하는 것과 다를 수 있어요. 정식 멤버와 호스트가 같은 글을 읽어요.</p><div class="btns">${me && recLinked(c).length > 1 ? link('지난 모임과 견주어 보기', { go: 'm-change' }) : ''}${link('이날의 기록', { act: 'recOpen', v: b })}${link('인쇄하기', { next: false, act: 'recPrint', v: '1' })}</div>
        ${me ? `<p class="mrf-link">${mark('lock', '내가 한 말로 이어 두었어요. 나만 볼 수 있어요.')}${link('연결 끊기', { next: false, act: 'layer', v: `recUnlink+${b}` })}</p>` : !mine && !ask && !recSee(c) && d.who.doyun ? `<p class="mrf-link meta">내가 한 말을 이어 두면 내 이야기부터 펼쳐지고, 지난 모임과 견주어 볼 수 있어요. ${P.seowoo.name} 님에게 알려 주세요.</p>` : ''}</section>
      ${recOthers(c, b)}</div>`
  },
})
LAYER.recUnlink = (c, b) =>
  dialog(
    '내가 한 말로 이어 둔 것을 끊을까요?',
    `<div class="rows">${row({ lead: i('close'), t: '이 모임으로 쓴 회고도 지워져요', s: '되돌릴 수 없어요' })}${row({ lead: i('letter'), t: '피드백은 그대로 남아요', s: '다른 멤버에게는 아무것도 바뀌지 않아요' })}</div>`,
    [btn('그대로 두기', { act: 'close' }), btn('연결 끊기', { kind: 'red', act: 'recLink', v: `${b}:cut` })],
  )
Object.assign(ACTS, {
  recWho: (c, v) => {
    c.db.fbWho = v
    c.db.fe = 'a'
  },
  recEvOpen: (c, v) => {
    c.db.fe = c.db.fe === v ? '' : v
  },
  recPrint: (c, v) => {
    c.db.print = v ? 1 : 0
    ;(c.A.box || c.A.o.scroller)?.scrollTo?.(0, 0)
  },
  recDocFix: (c) => {
    c.db.fbDoc = ''
  },
  recLink: (c, a) => {
    const [b, v] = a.split(':')
    c.db.recLinks = { ...c.db.recLinks, [b]: v === 'on' ? 'on' : 'off' }
    c.db.layer = null
    c.db.fbWho = ''
    c.db.fe = 'a'
    if (v === 'cut')
      c.db.recRefl = Object.fromEntries(Object.entries(recRefl(c)).filter(([k]) => !k.split('+').includes(b)))
    c.db.toast =
      v === 'on'
        ? '내가 한 말로 이어 두었어요'
        : v === 'cut'
          ? '연결을 끊었어요'
          : '알려 줘서 고마워요. 이어 두지 않을게요'
  },
})
/* 나만의 회고: 두 모임의 짝마다 한 편 */
const recRefl = (c) =>
  c.db.recRefl ||
  (c.db.recRefl = {
    'charlie+goethe':
      '예전에는 질문을 잘 준비하면 된다고 생각했어요. 지금은 앞 사람의 말이 끝나기를 기다리는 쪽이 더 어렵고, 더 재미있어요.',
  })
