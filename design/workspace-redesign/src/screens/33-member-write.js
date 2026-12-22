// 질문 쓰기: 번호가 붙은 줄공책. 올린 질문은 그 자리에서 고치고, 곁에는 내 밑줄과 다른 사람의 질문을 둔다.
const mtClosed = (c) => (c.time === 'record' || c.time === 'done') && !mtNine(c)
const MTQN = ['첫 번째', '두 번째', '세 번째', '네 번째', '다섯 번째']
const mtSlot = (c) =>
  mtClosed(c) || c.db.ed === 'x'
    ? -1
    : c.db.ed != null && c.db.ed !== ''
      ? +c.db.ed
      : mtWr(c).length < 2
        ? mtWr(c).length
        : -1
const mtPageField = (c, v, act) =>
  `<label class="pg"><span>몇 쪽을 읽다가 떠올랐나요?</span><span class="pg-in"><input inputmode="numeric" maxlength="5" value="${esc(v || '')}" aria-label="쪽수, 비워도 돼요"${on({ act })}>쪽</span></label>`
const mtWriting = (c, k, old) => {
  const val = old ? (c.db.edText ?? old.t) : c.db.draft || '',
    at = old ? (c.db.edAt ?? old.at.replace('쪽', '')) : c.db.draftAt,
    n = [...val].length
  if (c.db.clash)
    return `<div class="clash"><div class="two-ways">${[
      ['여기에서 쓴 글', val],
      ['다른 곳에서 저장한 글', '이름을 잃은 물고기는 어디로 갔을까요?'],
    ]
      .map(
        ([l, t], x) =>
          `<div><p class="meta">${l}</p><p class="t2">${esc(t)}</p>${btn('이 글로 이어 쓰기', { sm: 1, act: 'mtPick', v: x ? t : '' })}</div>`,
      )
      .join('')}</div></div>`
  return `${ruled({ act: old ? 'mtEd' : 'mtDraft', val, label: `${MTQN[k]} 질문`, ph: k ? '함께 나누고 싶은 이야기' : '읽다가 멈춘 곳이 있나요?' })}
    <div class="w-foot">${mtPageField(c, at, old ? 'mtEdAt' : 'mtDraftAt')}<span class="w-state">${n > 300 ? `<span class="meta">${n}자, 조금 길지만 그대로 올려도 돼요</span>` : ''}${n && !c.db.fail && (!old || (c.db.edText ?? old.t) !== old.t) ? saved('나만 볼 수 있게 저장했어요') : ''}</span></div>
    ${c.db.fail ? alertLine('질문을 올리지 못했어요.', '쓴 글은 그대로 있어요. 연결을 확인하고 다시 올려 주세요.') : ''}
    ${c.db.qMiss && !n ? `<p class="hint bad">${i('incident')}질문을 적은 뒤에 올릴 수 있어요.</p>` : ''}
    <div class="btns w-acts">${btn(c.db.fail ? '다시 올리기' : old ? '고친 질문 올리기' : '모임에 올리기', { kind: 'red', act: 'mtPost', v: String(k) })}${old ? btn('그만두기', { act: 'mtStop' }) + link('질문 지우기', { next: false, act: 'layer', v: `mtErase+${k}` }) : c.db.ed != null && c.db.ed !== '' ? btn('그만두기', { act: 'mtStop' }) : ''}</div>
    ${old ? '' : `<p class="meta w-who">올리면 멤버가 함께 읽어요. 모임을 게스트에게 열어 두었다면 게스트도 볼 수 있어요.</p>`}`
}
screen('m-write', {
  role: 'member',
  tab: 'now',
  name: '질문 쓰기',
  path: '/app/session/current?panel=write',
  times: ['prep', 'day', 'after', 'record', 'done'],
  states: [
    ['두 번째 질문을 쓸 때', 'prep'],
    ['첫 질문을 쓸 때', 'prep', 'q=0'],
    ['쓰는 중', 'prep', 'draft=이름을 잃은 물고기는 자유로워졌을까요?,draftAt=270'],
    ['올린 질문을 고칠 때', 'prep', 'ed=0'],
    ['두 개를 다 올렸을 때', 'prep', 'q=2,posted=1'],
    ['올리지 못했을 때', 'prep', 'draft=이름을 잃은 물고기는 자유로워졌을까요?,draftAt=270,fail=1'],
    ['다른 곳에서도 고쳤을 때', 'prep', 'draft=이름을 잃은 물고기는 자유로워졌을까요?,clash=1'],
    ['29일이 지난 뒤', 'day'],
    ['모임이 마감된 뒤', 'record'],
    ['새 모임의 첫 질문', 'done', 'made=1,rsvp9=go'],
    ['둘러보기 멤버', 'prep', 'me=bom'],
  ],
  view(c) {
    if (meVis(c) || meOut(c))
      return `<div class="in">${back('이번 모임', 'm-now')}${onePage('loupe', `질문은 이번 모임에<br>${u('오는 사람이')} 써요.`, meVis(c) ? '김서우 님이 승인하면 여기에서 질문을 쓸 수 있어요.' : meNew(c) ? '아홉 번째 모임이 열리면 여기에서 질문을 쓸 수 있어요.' : '함께하고 싶으면 김서우 님에게 말해 주세요.', btn('모두의 질문 읽기', { go: 'm-questions' }))}</div>`
    const nine = mtNine(c),
      m = mtWr(c),
      k = mtSlot(c),
      shut = mtClosed(c),
      late = c.time !== 'prep' && !shut && !nine,
      { due } = mtMeet(c, nine)
    const say = c.db.clash
      ? `어느 글로<br>${u('이어 쓸까요?')}`
      : shut
        ? `질문은 이제<br>${u('기록에 담겨요.')}`
        : k > -1 && k < m.length
          ? `올린 질문을<br>${u('고쳐 볼까요?')}`
          : k > -1
            ? `${u(`${MTQN[k]} 질문`)}을<br>적어 볼까요?`
            : late
              ? `${c.time === 'day' ? '오늘 꺼낼' : '이번 모임에 낸'}<br>${u(`질문 ${MTN[m.length]} 개`)}예요.`
              : `질문 ${MTN[m.length]} 개를<br>${u('모두 올렸어요.')}`
    const sub = c.db.clash
      ? '이 질문을 다른 곳에서도 고쳤어요. 두 글을 보고 하나를 골라 주세요.'
      : shut
        ? '김서우 님이 모임을 마감해서 더 고칠 수는 없어요.'
        : k > -1 && k < m.length
          ? '올리기 전까지 멤버에게는 이전 질문이 보여요.'
          : late
            ? `${due}일은 지났지만, 모임이 마감되기 전까지 고치거나 더 적을 수 있어요.`
            : k > -1
              ? `${due}일까지 적어 주세요. 올린 뒤에도 모임이 마감되기 전까지 고칠 수 있어요.`
              : '모임이 마감되기 전까지 언제든 고칠 수 있어요.'
    const items = m.map(
      (q, x) =>
        `<li class="qw ${x === k ? 'now-on' : ''} ${c.db.posted && x === m.length - 1 ? 'just' : ''}"><b class="qn">${x + 1}</b><div>${x === k ? mtWriting(c, x, q) : `<p class="qw-t">${esc(q.t)}</p><p class="qw-end"><span class="meta">${q.at}</span>${shut ? '' : link('고치기', { icon: 'pen', act: 'mtEdit', v: String(x) })}</p>`}</div></li>`,
    )
    if (k >= m.length)
      items.push(`<li class="qw now-on"><b class="qn now">${k + 1}</b><div>${mtWriting(c, k)}</div></li>`)
    else if (!shut && k < 0 && m.length < 5)
      items.push(
        `<li class="qw add"><b class="qn">${m.length + 1}</b><div>${link('하나 더 쓰기', { icon: 'plus', act: 'mtMore' })}<span class="meta">다섯 개까지 쓸 수 있어요</span></div></li>`,
      )
    const nextUp =
      !shut && k < 0
        ? `<div class="btns after-post">${btn(late || nine ? '이번 모임으로' : '다른 사람 질문 읽기', { kind: late ? '' : 'red', next: 1, go: late || nine ? 'm-now' : 'm-questions' })}</div>`
        : shut && !c.db.line
          ? `<div class="btns after-post">${btn('한줄평 쓰기', { kind: 'red', icon: 'pen', go: 'm-line' })}</div>`
          : ''
    const pass =
      shut || k < 0 || c.db.clash || !mtPass(c).length
        ? ''
        : `<section><h2>내 밑줄${mtOnly}</h2>${mtPass(c)
            .slice(0, 3)
            .map(
              (p, x) =>
                `<div class="pull"><p>${esc(p.t)} <span class="meta">${p.at}</span></p>${link('이 문장으로 묻기', { next: false, act: 'mtPull', v: String(x) })}</div>`,
            )
            .join('')}</section>`
    const o = nine ? [] : mtOthers(c)
    return `<div class="in">${mtTop({ say, sub, art: k > -1 ? 'girlpen' : shut ? 'catstack' : 'crowpen' })}${writeDesk(
      [`<ol class="qws">${items.join('')}</ol>`, nextUp],
      [
        pass,
        `<section><h2>다른 사람의 질문</h2>${
          nine
            ? '<p class="body">아직 먼저 온 질문이 없어요. 첫 질문을 남겨 보세요.</p>'
            : o
                .slice(0, 4)
                .map((q) => slip(q))
                .join('') + (o.length > 4 || k > -1 ? link('모두 읽기', { go: 'm-questions' }) : '')
        }</section>`,
      ],
    )}</div>`
  },
})
Object.assign(ACTS, {
  mtDraft: (c, v) => {
    c.db.draft = v
    c.db.qMiss = 0
  },
  mtDraftAt: (c, v) => {
    c.db.draftAt = v.replace(/\D/g, '')
  },
  mtEd: (c, v) => {
    c.db.edText = v
  },
  mtEdAt: (c, v) => {
    c.db.edAt = v.replace(/\D/g, '')
  },
  mtEdit: (c, v) => {
    c.db.ed = +v
    c.db.edText = null
    c.db.edAt = null
    c.db.fail = 0
    c.db.posted = 0
  },
  mtMore: (c) => {
    c.db.ed = mtWr(c).length
    c.db.draft = ''
    c.db.draftAt = ''
    c.db.posted = 0
  },
  mtStop: (c) => {
    c.db.ed = null
    c.db.edText = null
    c.db.edAt = null
    c.db.qMiss = 0
  },
  mtPick: (c, v) => {
    c.db.clash = 0
    if (v) c.db.draft = v
  },
  mtPull: (c, v) => {
    const p = mtPass(c)[+v],
      k = mtSlot(c),
      old = mtWr(c)[k]
    if (old) {
      c.db.edText = `“${p.t}” ` + (c.db.edText ?? old.t)
      return
    }
    c.db.draft = `“${p.t}” ` + (c.db.draft || '')
    c.db.draftAt = p.at.replace('쪽', '')
    c.db.qMiss = 0
  },
  mtPost: (c, v) => {
    const k = +v,
      m = mtWr(c),
      old = m[k],
      t = (old ? (c.db.edText ?? old.t) : c.db.draft || '').trim(),
      at = old ? (c.db.edAt ?? old.at.replace('쪽', '')) : c.db.draftAt
    if (!t) {
      if (old) c.db.layer = ['mtErase', String(k)]
      else c.db.qMiss = 1
      return
    }
    c.db.fail = 0
    c.db.qMiss = 0
    const list = m.map((q) => ({ ...q }))
    list[Math.min(k, m.length)] = { t, at: at ? at + '쪽' : '' }
    mtWrKeep(c, list)
    if (!old) {
      c.db.draft = ''
      c.db.draftAt = ''
      c.db.posted = 1
    }
    c.db.ed = null
    c.db.edText = null
    c.db.edAt = null
    c.db.toast = old ? '고친 질문을 올렸어요' : '질문을 올렸어요'
  },
})
