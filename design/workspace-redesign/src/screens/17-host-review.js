// 피드백 초안 검토: 교정지. 글은 멤버가 읽을 피드백(RECFB)과 같은 자료이고, 여백에는 밑줄 그은 말의 근거가 된 대화가 놓인다.
const HS_FIVE = ['seowoo', 'doyun', 'yujin', 'haneul', 'yunseo'],
  HS_WAY = [...HS_FIVE, 'all']
const hsRead = (c) => (c.db.rvRead ||= Object.fromEntries(HS_WAY.slice(0, c.db.rvN ?? 2).map((k) => [k, 1])))
const hsMarks = (c) => (c.db.rvMarks ||= {})
const hsBare = (t) =>
  t
    .replace(/<br>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/\[\[\w\|(.+?)\]\]/g, '$1')
/* 한 사람의 글을 교정할 단위로 나눈다. t의 첫 줄이 소제목이면 s, 줄마다 한 가지면 l */
const hsDoc = (k) => {
  const F = RECFB.fish
  if (k !== 'all') {
    const w = F.who[k]
    return {
      h: w.h,
      b: [
        ...w.p.map((t, n) => ({ id: `p${n}`, h: n ? '' : '이렇게 이야기했어요', t })),
        w.did && { id: 'did', h: '지난번에 해 보기로 한 일', t: w.did.join('\n'), s: 1 },
        w.think && { id: 'think', h: '한 번 더 생각해 볼 점', t: w.think.join('\n'), s: 1 },
        w.next && { id: 'next', h: '다음 모임에서 해 볼 일', t: w.next.join('\n'), l: 1 },
      ]
        .filter(Boolean)
        .map((x) => ({
          ...x,
          ev: [...x.t.matchAll(/\[\[(\w)\|/g)].map((m) => ({
            p: k,
            at: w.ev[m[1]][0],
            t: w.ev[m[1]][1],
            why: w.ev[m[1]][2],
            key: `${k}-${m[1]}`,
          })),
        })),
    }
  }
  const a = F.club
  return {
    h: a.h,
    b: [
      ...a.p.map((t, n) => ({ id: `p${n}`, h: n ? '' : '모임의 흐름', t, ev: [] })),
      ...a.scenes.map((s, n) => ({
        id: `s${n}`,
        h: n ? '' : '대화가 넓어진 순간',
        t: `[[x|${s.t}]]\n${s.why}`,
        s: 1,
        ev: [{ p: CAST.find((p) => P[p].name === s.d[0][0]), at: s.at, t: s.d[0][1], key: `all-${n}` }],
      })),
      ...a.good.map((g, n) => ({ id: `g${n}`, h: n ? '' : '잘된 점', t: g.join('\n'), s: 1, ev: [] })),
      ...a.bad.map((g, n) => ({ id: `b${n}`, h: n ? '' : '아쉬운 점', t: g.join('\n'), s: 1, ev: [] })),
      { id: 'next', h: '다음 모임에서 해 볼 일', t: a.next.join('\n'), l: 1, ev: [] },
    ],
  }
}
/* 호스트가 고치고 뺀 것까지 적용한 한 사람의 피드백. 멤버의 피드백 화면이 이 값을 읽으면 두 화면이 맞는다 */
const hsFbOf = (c, who) => {
  const w = RECFB.fish.who[who],
    m = (id) => (c.db.rvMarks || {})[`${who}-${id}`] || {},
    two = (id, v) =>
      m(id).cut ? null : m(id).t ? [esc(m(id).t.split('\n')[0]), esc(m(id).t.split('\n').slice(1).join(' '))] : v
  return {
    ...w,
    h: m('h').t ? esc(m('h').t) : w.h,
    p: w.p.map((t, n) => (m(`p${n}`).cut ? '' : m(`p${n}`).t ? esc(m(`p${n}`).t) : t)).filter(Boolean),
    did: two('did', w.did),
    think: two('think', w.think),
    next: m('next').cut ? [] : m('next').t ? esc(m('next').t).split('\n').filter(Boolean) : w.next,
  }
}
/* 앞뒤 말: 근거를 눌렀을 때 그 대화의 자리를 보여 준다 */
const HS_NEAR = {
  'doyun-a': [
    ['seowoo', '지진이 난 밤에 왜 물고기부터 챙겼을까요?'],
    ['yujin', '질서라고 하니까 그 장면이 다르게 보이네요.'],
  ],
  'doyun-b': [
    ['yujin', '186쪽을 넘기고 나서는 더 이상 응원할 수가 없었어요.'],
    ['seowoo', '저는 끝까지 응원하다가 다 읽고 나서 부끄러웠어요.'],
  ],
  'doyun-c': [
    ['yujin', '저는 그 대목이 제일 무서웠어요.'],
    ['yujin', '음, 틀렸다는 걸 알면서도 계속했잖아요.'],
  ],
  'doyun-d': [
    ['seowoo', '도윤 님은 어떻게 생각하세요?'],
    ['yunseo', '그럼 제가 먼저 말해 볼게요.'],
  ],
  'seowoo-a': [
    ['doyun', '이름을 붙이면 안심이 되는데, 그래서 덜 보게 되기도 해요.'],
    ['haneul', '저는 그 말이 딱 제 이야기 같아요.'],
  ],
  'seowoo-b': [
    ['yujin', '마지막 질문은 저도 할 말이 조금 있는데요.'],
    ['yunseo', '네, 그럼 적어 둘게요.'],
  ],
  'yujin-a': [
    ['seowoo', '유진 님은 조던이 어땠어요?'],
    ['doyun', '언제부터였어요? 저는 148쪽에서 한 번 덮었거든요.'],
  ],
  'yujin-b': [
    ['haneul', '그 시절에는 다들 그렇게 믿었을까요?'],
    ['seowoo', '다음 질문으로 가 볼까요?'],
  ],
  'haneul-a': [
    ['seowoo', '내가 붙여 준 이름 때문에 누군가를 오해한 적 있나요?'],
    ['yujin', '그러면 조던도 자기가 붙인 이름에 갇힌 걸까요?'],
  ],
  'haneul-b': [
    ['yujin', '회사에서는 뭐라고 불러요?'],
    ['doyun', '아니요, 저는 조던 이야기처럼 들렸어요.'],
  ],
  'yunseo-a': [
    ['haneul', '이름을 알면 더 잘 보일 줄 알았어요.'],
    ['doyun', '방금 그 말, 적어 둘게요.'],
  ],
  'yunseo-b': [
    ['yujin', '저는 그 장면이 좀 이상했어요.'],
    ['yujin', '아니에요, 윤서 님 먼저요.'],
  ],
}

screen('h-review', {
  role: 'host',
  tab: 'sessions',
  name: '피드백 초안 검토',
  path: '/app/host/sessions/:id/feedback-document',
  times: ['record', 'done', 'after'],
  states: [
    ['두 사람을 읽었어요', 'record'],
    ['고치고 뺀 뒤', 'record', 'rvMarked=1'],
    ['고치는 중', 'record', 'rpEdit=yujin-p0'],
    ['근거를 찾지 못한 글', 'record', 'rvN=3,rvAt=haneul,rvMiss=1'],
    ['근거가 된 대화', 'record', 'layer=hsTalk+yujin-a'],
    ['모임 전체만 남았어요', 'record', 'rvN=5'],
    ['모두 읽었어요', 'record', 'rvN=6,rvAt=seowoo'],
    ['승인한 뒤', 'record', 'rvN=6,rvAt=seowoo,approved=1'],
    ['다른 화면에서 고쳤어요', 'record', 'rvConf=1'],
    ['전한 뒤 고쳤어요', 'done', 'rvAt=yujin,rvMarked=1,rdirty=1'],
    ['초안이 아직 없어요', 'after', 'closed=1'],
  ],
  view(c) {
    const sent = c.time === 'done',
      read = hsRead(c),
      m = hsMarks(c)
    if (!sent && c.time !== 'record')
      return `<div class="in">${hsRail(c, 'record')}${onePage('loupe', `아직 검토할<br>${u('초안이 없어요.')}`, '모임 녹음을 글로 옮긴 파일이 있으면 초안을 만들 수 있어요.', btn('초안 만들러 가기', { kind: 'red', next: 1, go: 'h-record' }))}</div>`
    if (sent)
      HS_WAY.forEach((k) => {
        read[k] = 1
      })
    if (c.db.rvMarked) {
      Object.assign(m, {
        'yujin-p0': { t: '최유진 님은 조던을 응원하다가 멈춘 순간을 숨기지 않고 말했어요.' },
        'yujin-think': { cut: 1 },
      })
      c.db.rvMarked = 0
    }
    if (c.db.rpEdit && c.db.rpTemp == null)
      c.db.rpTemp = hsBare(hsDoc(c.db.rpEdit.split('-')[0]).b.find((x) => x.id === c.db.rpEdit.split('-')[1]).t)
    const left = HS_WAY.filter((k) => !read[k]),
      n = HS_FIVE.filter((k) => read[k]).length,
      at = c.db.rvAt || left[0] || 'all',
      d = hsDoc(at),
      ok = c.db.approved || sent
    const [say, sub, act] = sent
      ? c.db.rdirty
        ? [
            `고친 내용은 아직<br>${u('호스트만 볼 수 있어요.')}`,
            '',
            btn('고친 피드백 반영하기', { kind: 'red', act: 'layer', v: 'hsApply' }),
          ]
        : [`멤버들이<br>${u('이 피드백을 읽어요.')}`, '정식 멤버라면 오지 못한 사람도 읽을 수 있어요.', '']
      : ok
        ? [
            `피드백을<br>${u('승인했어요.')}`,
            '전하기 전까지는 호스트만 볼 수 있어요.',
            btn('전달하러 가기', { kind: 'red', next: 1, go: 'h-send' }),
          ]
        : !left.length
          ? [
              `다섯 사람을<br>${u('모두 읽었어요.')}`,
              '승인해도 아직 멤버에게 보이지 않아요.',
              btn('피드백 승인하기', { kind: 'red', act: 'hs-approve' }),
            ]
          : left.length === 1 && left[0] === 'all'
            ? [`모임 전체 이야기만<br>${u('남았어요.')}`, '', '']
            : n
              ? [`${HS_CNT[HS_FIVE.length]} 사람 중<br>${u(`${HS_CNT[n]} 사람을 읽었어요.`)}`, '', '']
              : [
                  `${HS_CNT[HS_FIVE.length]} 사람의 초안이<br>${u('도착했어요.')}`,
                  '한 사람씩 읽고, 어색한 곳은 고치거나 빼 주세요.',
                  '',
                ]
    const seat = (k) =>
      `<button type="button" role="tab" class="hs-rv-seat"${on({ act: 'hs-rv-go', v: k })} aria-selected="${k === at}"><span class="pic"><img src="${ART[k === 'all' ? 'ensemble' : P[k].art]}" alt=""></span><span class="nm">${read[k] ? i('tick') : ''}${k === 'all' ? '모임 전체' : P[k].name}${read[k] ? '<span class="sr">, 읽었어요</span>' : ''}</span></button>`
    const text = (t, x, plain) => {
      const w = (s) => (plain ? esc(s) : esc(s).replace(/\[\[\w\|(.+?)\]\]/g, '<span class="hs-tie">$1</span>')),
        l = t.split('\n').filter(Boolean)
      return x.l
        ? `<ul class="prose hs-rv-list">${l.map((s) => `<li>${w(s)}</li>`).join('')}</ul>`
        : `${x.s ? `<p class="hs-rv-t">${w(l[0])}</p>` : ''}<p class="prose">${w((x.s ? l.slice(1) : l).join(' '))}</p>`
    }
    const block = (x) => {
      const id = `${at}-${x.id}`,
        k = m[id] || {},
        miss = c.db.rvMiss && id === 'haneul-p0',
        ev = k.t || k.cut || miss ? [] : x.ev,
        more = x.h ? '' : 'more'
      if (c.db.rpEdit === id)
        return `<section class="hs-rv editing ${more}"><div>${x.h ? `<h3>${x.h}</h3>` : ''}<textarea class="hs-hi-in hs-rv-in" rows="${x.t.length > 110 ? 5 : 3}" aria-label="${x.h || '이어지는 글'}"${on({ act: 'hs-rv-type' })}>${esc(c.db.rpTemp || '')}</textarea><div class="btns">${btn('이렇게 고치기', { sm: 1, act: 'hs-rv-keep', v: id })}${link('그만두기', { next: false, act: 'hs-rv-edit', v: '' })}</div></div><aside><p class="meta">고친 글에는 근거가 된 대화를 잇지 않아요. 기억과 맞는지 한 번 더 봐 주세요.</p></aside></section>`
      return `<section class="hs-rv ${k.cut ? 'cut' : ''} ${more}"><div>${x.h || k.t || k.cut ? `<h3>${x.h || ''}${k.t ? `<span class="mark now">${i('pen')}고쳤어요</span>` : k.cut ? `<span class="mark now">${i('close')}뺐어요</span>` : ''}</h3>` : ''}<div class="hs-rv-say">${text(k.t || (miss ? hsBare(x.t) : x.t), x, k.t)}</div><div class="btns">${k.cut ? link('되살리기', { next: false, act: 'hs-rv-undo', v: id }) : `${link('고치기', { icon: 'pen', act: 'hs-rv-edit', v: id })}${k.t ? link('처음 글로 되돌리기', { next: false, act: 'hs-rv-undo', v: id }) : link('빼기', { icon: 'close', act: 'hs-rv-cut', v: id })}`}</div></div>
        <aside>${miss ? `<p class="hs-miss">${i('incident')}<span>근거가 된 대화를 찾지 못했어요. 기억과 다르면 고치거나 빼 주세요.</span></p>` : k.t ? '<p class="meta">직접 고친 글이라 근거를 잇지 않았어요.</p>' : ev.map((e) => `<button type="button" class="hs-ev"${on({ act: 'layer', v: `hsTalk+${e.key}` })}>${av(e.p, 40, 38)}<span><small>${P[e.p].name}, ${e.at}</small>“${e.t}”</span></button>`).join('')}</aside></section>`
    }
    const nx = HS_WAY.find((k) => !read[k] && k !== at),
      first = d.b.some((x) => x.ev.length)
    return `<div class="in">${hsRail(c, 'record')}<section class="hs-rv-top"><div>${state(say)}${sub ? `<p class="lead">${sub}</p>` : ''}${act ? `<div class="btns">${act}</div>` : ''}</div><nav class="hs-rv-seats" role="tablist" aria-label="누구의 피드백을 볼까요">${HS_WAY.map(seat).join('')}</nav></section>
      <article class="hs-sheet" role="tabpanel" aria-label="${at === 'all' ? '모임 전체' : `${P[at].name} 님의 피드백`}">${c.db.rvConf ? alertLine('다른 화면에서 이 초안을 먼저 고쳤어요.', '새 초안을 불러오면 읽은 표시와 여기서 고친 글이 지워져요.', btn('새 초안 불러오기', { sm: 1, act: 'hs-rv-load' })) : ''}
      <section class="hs-rv first"><div><h2 class="t1">${hsBare(d.h.replace('<br>', '\n')).replace('\n', '<br>')}</h2></div><aside>${first ? '<p class="meta">밑줄 그은 말마다 근거가 된 대화를 함께 놓았어요.</p>' : ''}</aside></section>
      ${d.b.map(block).join('')}
      ${read[at] ? '' : `<div class="hs-rv-end btns">${btn(nx ? `다 읽었어요, ${nx === 'all' ? '모임 전체로' : `${P[nx].name} 님으로`}` : '다 읽었어요', { kind: 'red', next: nx ? 1 : 0, act: 'hs-rv-read', v: at })}</div>`}</article></div>`
  },
})
ACTS['hs-rv-go'] = (c, k) => {
  c.db.rvAt = k
  c.db.rpEdit = ''
  c.db.rpTemp = null
}
ACTS['hs-rv-read'] = (c, k) => {
  const r = hsRead(c)
  r[k] = 1
  c.db.rvAt = HS_WAY.find((x) => !r[x]) || 'seowoo'
  c.db.rpEdit = ''
  ;(c.A.box || c.A.o?.scroller)?.scrollTo?.(0, 0)
}
ACTS['hs-rv-edit'] = (c, id) => {
  c.db.rpEdit = id
  const [k, x] = id.split('-')
  c.db.rpTemp = id ? hsMarks(c)[id]?.t || hsBare(hsDoc(k).b.find((b) => b.id === x).t) : null
}
ACTS['hs-rv-type'] = (c, v) => {
  c.db.rpTemp = v
}
ACTS['hs-rv-keep'] = (c, id) => {
  if (!(c.db.rpTemp || '').trim()) return
  c.db.rvMarks = { ...hsMarks(c), [id]: { t: c.db.rpTemp } }
  c.db.rpEdit = ''
  c.db.rpTemp = null
  if (c.time === 'done') c.db.rdirty = 1
}
ACTS['hs-rv-cut'] = (c, id) => {
  c.db.rvMarks = { ...hsMarks(c), [id]: { cut: 1 } }
  if (c.time === 'done') c.db.rdirty = 1
}
ACTS['hs-rv-undo'] = (c, id) => {
  const m = { ...hsMarks(c) }
  delete m[id]
  c.db.rvMarks = m
}
ACTS['hs-rv-load'] = (c) => {
  c.db.rvConf = 0
  c.db.rvMarks = {}
  c.db.rvRead = {}
  c.db.rvAt = 'seowoo'
  c.db.toast = '새 초안을 불러왔어요'
}
ACTS['hs-approve'] = (c) => {
  c.db.approved = 1
  c.db.toast = '피드백을 승인했어요'
}
LAYER.hsTalk = (c, key) => {
  const [k, e] = key.split('-'),
    line = (p, t, here, at) =>
      `<p class="${here ? 'here' : ''}">${av(p, 40, 38)}<span><b>${P[p].name}</b>${at ? ` <small>${at}</small>` : ''}<br>${t}</span></p>`,
    of = (n) => CAST.find((p) => P[p].name === n)
  if (k === 'all') {
    const s = RECFB.fish.club.scenes[+e]
    return dialog(
      '그때 나눈 이야기',
      `<div class="hs-talk">${s.d.map(([n, t], x) => line(of(n), t, 0, x ? '' : s.at)).join('')}</div>`,
      [btn('닫기', { act: 'close' })],
    )
  }
  const v = RECFB.fish.who[k].ev[e],
    near = HS_NEAR[key] || []
  return dialog(
    '그때 나눈 이야기',
    `<div class="hs-talk">${near[0] ? line(...near[0]) : ''}${line(k, v[1], 1, v[0])}${near[1] ? line(...near[1]) : ''}</div><p class="meta" style="margin-top:18px">${v[2]}</p>`,
    [btn('닫기', { act: 'close' })],
  )
}
