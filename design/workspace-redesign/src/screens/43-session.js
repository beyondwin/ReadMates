// 지난 모임: 책과 그날 온 사람들이 같은 먹선 위에 선다. 접힌 곳 없이 차례로 읽힌다.
const recQuote = (h, big, v) =>
  `<figure class="${big ? 'big' : ''}">${av(h.p, big ? 132 : 84, big ? 84 : 60)}<blockquote>${h.t}</blockquote><figcaption>${P[h.p].name}${recMe(h.p, v)}</figcaption></figure>`
const recNear = (c, b, go) => {
  const l = recBooks(c),
    k = l.indexOf(b),
    one = (x, w) =>
      x
        ? `<button type="button" class="mrs-near ${w}"${on({ act: go, v: x })}>${w === 'old' ? i('prev') : ''}${cover(x, { w: 62, mw: 54, alt: '' })}<span><span class="meta">${recOrd(x)} 모임</span><span class="t3">${BOOK[x].t}</span></span>${w === 'new' ? i('next') : ''}</button>`
        : '<span></span>'
  return `<nav class="mrs-nears" aria-label="앞뒤 모임">${one(l[k + 1], 'old')}${one(l[k - 1], 'new')}</nav>`
}
screen('m-session', {
  role: 'member',
  tab: 'archive',
  name: '지난 모임',
  path: '/app/sessions/:id',
  times: ['prep', 'record', 'done'],
  states: [
    ['지난 모임', 'prep'],
    ['내 한줄평이 비었을 때', 'done'],
    ['기록을 정리하는 동안', 'record'],
    ['내가 못 간 모임', 'prep', 'sess=inside'],
    ['내 질문을 눌러 들어왔을 때', 'prep', 'qHit=163쪽'],
    ['떠난 멤버가 있을 때', 'prep', 'sess=fact'],
    ['둘러보기 멤버', 'prep', 'me=bom'],
    ['찾을 수 없음', 'prep', 'sessLost=1'],
  ],
  view(c) {
    if (c.db.sessLost)
      return `<div class="in">${recBack(c, 'm-shelf')}${onePage('loupe', `이 기록을<br>${u('찾을 수 없어요.')}`, '주소가 바뀌었거나, 지금은 읽을 수 없는 모임이에요.', btn('책장에서 찾기', { kind: 'red', next: 1, act: 'recFound' }))}</div>`
    const b = recSess(c),
      r = REC[b],
      raw = recRaw(c, b),
      vis = recViewer(c),
      v = recSee(c),
      mine = !v && r.came.includes('doyun'),
      line = recLine(c, b),
      rev = recRev(c, b),
      ls = recLs(c, b),
      rs = recRs(c, b)
    const write = (k, t, s) =>
      `<div class="mrs-blank">${av('doyun', 56, 48)}<p class="say">${t}</p><p class="meta">${s}</p>${btn(k === 'line' ? '한줄평 쓰기' : '서평 쓰기', { sm: 1, icon: 'pen', act: 'layer', v: `recWrite+${k}:${b}` })}</div>`
    const fix = (k, l) => link(l, { icon: 'pen', act: 'layer', v: `recWrite+${k}:${b}` })
    return `<div class="in">${recBack(c, 'm-shelf')}
      <section class="mrs-open"><div class="mrs-say">${raw ? `<h1 class="state">${u('질문 여덟 개와')}<br>한줄평 ${recNum(ls.length)} 개가 남았어요.</h1>` : `<h1 class="state">${r.h}</h1>`}</div>
        <div class="mrs-who" aria-label="이날 온 사람">${recSit(r.came, { f: 118, mf: 52, gone: r.gone })}</div><div class="mrs-book">${cover(b, { w: 292, mw: 112 })}</div>
        <div class="mrs-sum">${
          raw
            ? `<p class="mrs-wait">${mark('wait', '기록 정리 중')}</p><div class="prose"><p>${P.seowoo.name} 님이 요약과 피드백을 정리하고 있어요. 다 되면 이 자리에서 읽을 수 있어요.</p></div>`
            : `<div class="prose">${recSum(c, b)
                .map((p) => `<p>${p}</p>`)
                .join('')}</div>`
        }</div>
        <div class="mrs-facts"><p class="meta">${recOrd(b)} 모임</p><h2 class="t2">${BOOK[b].t}</h2><p class="meta mrs-a">${BOOK[b].a}</p><dl><div><dt>언제</dt><dd>${recDay(b, recYear(b) !== 2026)}<br>저녁 8시–10시</dd></div><div><dt>어디서</dt><dd>온라인</dd></div>${vis ? '' : `<div><dt>나는</dt><dd>${mine ? (recRead(c, b) === 100 ? '끝까지 읽고 왔어요' : `${recRead(c, b)}% 읽고 왔어요`) : v ? '들어오기 전이에요' : '이날은 오지 못했어요'}</dd></div>`}</dl></div></section>
      ${
        raw
          ? ''
          : sec(
              '하이라이트',
              `<div class="mrs-hl">${recHl(c, b)
                .map((h, k) => recQuote(h, !k, v))
                .join('')}</div>`,
              { end: link('노트에서 크게 읽기', { act: 'recNote', v: b }) },
            )
      }
      ${sec(
        '그날의 질문',
        `<div class="mrc-two">${recAllQ(c, b)
          .map((q) =>
            !v && q.p === 'doyun' && q.at === c.db.qHit
              ? recSlip({ ...q, t: recUnderline(q.t, 1) }, { v, cls: 'mrs-hit' })
              : recSlip(q, { v }),
          )
          .join('')}</div>`,
      )}
      ${sec('한줄평', `<div class="mrs-lines${(ls.length + (mine && !line ? 1 : 0)) % 3 === 1 ? ' two' : ''}">${mine && !line ? write('line', '한 문장이면 충분해요.', '멤버와 게스트가 읽어요') : ''}${ls.map((l) => recSlip(l, l.p === 'doyun' && mine ? { acts: fix('line', '고치기') } : { v })).join('')}</div>`)}
      ${rs.length || mine ? sec('서평', `<div class="mrs-revs">${rs.map((x) => `<article>${av(x.p, 72, 56)}<div><p class="who">${P[x.p].name}${recMe(x.p, v)}</p><div class="prose">${x.t.map((p) => `<p>${p}</p>`).join('')}</div>${x.p === 'doyun' && mine ? fix('rev', '서평 고치기') : ''}</div></article>`).join('')}${mine && !rev ? write('rev', '읽고 난 마음을 길게 적어 두세요.', '클럽 밖에서도 읽을 수 있는 글이에요') : ''}</div>`) : ''}
      ${raw ? '' : vis ? `<section class="mrs-letter shut">${letter({ art: 'crowmail', c: 'mint', body: `<h2 class="t1">피드백은 정식 멤버가 함께 읽어요.</h2><p class="body">${P.seowoo.name} 님이 받아들이면 이 편지도 열려요.</p><p class="mrs-lock">${mark('lock', '정식 멤버와 호스트만')}</p>` })}</section>` : recDoc(c, b) ? `<section class="mrs-letter">${letter({ to: '읽는사이 멤버에게', art: 'crowmail', c: BOOK[b].c === 'forest' ? 'mint' : BOOK[b].c, body: `<h2 class="t1">그날의 대화를 정리한<br>피드백이 있어요.</h2><p class="body">오지 못한 사람도 함께 읽어요.</p><p class="btns">${btn('피드백 읽기', { kind: 'red', next: 1, act: 'recFb', v: b })}</p>` })}</section>` : `<p class="body mrs-nofb">${mark('off', '이 모임에는 피드백이 없어요')}</p>`}
      ${recNear(c, b, 'recOpen')}</div>`
  },
})
ACTS.recFound = (c) => {
  c.db.sessLost = 0
  c.go('m-shelf')
}
/* 모임이 끝난 뒤에도 쓰고 고칠 수 있다 */
LAYER.recWrite = (c, a) => {
  const [k, b] = a.split(':'),
    long = k === 'rev',
    was = long
      ? (recNew(c, b, k) ?? (recRev(c, b)?.t || []).join('\n\n'))
      : (recNew(c, b, k) ?? (recLine(c, b)?.t || '')),
    now = c.db.recDraft ?? was,
    bad = c.db.recSaveBad
  return dialog(
    long ? (was ? '서평 고치기' : '서평 쓰기') : was ? '한줄평 고치기' : '한줄평 쓰기',
    `<div class="mrs-edit">${cover(b, { w: 72, mw: 56, alt: '' })}<p><span class="t3">${BOOK[b].t}</span><span class="meta">${recOrd(b)} 모임</span></p></div>
    <label class="field"><span>${long ? '서평' : '한 문장'}</span><textarea class="lined ${long ? 'long' : ''}" rows="${long ? 6 : 2}" placeholder="${long ? '무엇이 남았나요?' : '이 책은 나에게 어땠나요?'}"${on({ act: 'recType' })}>${esc(now)}</textarea></label>
    <p class="hint">${long ? '서평은 클럽 밖에서도 읽을 수 있어요. 언제든 고칠 수 있어요.' : '한줄평은 멤버와 게스트가 함께 읽어요.'}</p>${bad ? alertLine('저장하지 못했어요.', '쓰던 글은 이 화면에 그대로 있어요.') : ''}`,
    [btn('그만두기', { act: 'recWriteOff' }), btn('저장', { kind: 'red', act: 'recSave', v: a, off: !now.trim() })],
    { wide: long },
  )
}
Object.assign(ACTS, {
  recType: (c, v) => {
    c.db.recDraft = v
  },
  recWriteOff: (c) => {
    c.db.recDraft = undefined
    c.db.recSaveBad = 0
    c.db.layer = null
  },
  recSave: (c, a) => {
    const [k, b] = a.split(':'),
      t = c.db.recDraft
    if (t != null && t.trim()) recPut(c, b, k, t.trim())
    c.db.recDraft = undefined
    c.db.recSaveBad = 0
    c.db.layer = null
    c.db.toast = k === 'rev' ? '서평을 저장했어요' : '한줄평을 저장했어요'
  },
})
