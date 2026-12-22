// 기록 쓰기: 멤버가 읽을 모습 그대로 펼쳐 두고 그 자리에서 고친다. 왼쪽은 요약, 오른쪽은 하이라이트, 아래는 한줄평.
const hsBlank = (c) => ['prep', 'day'].includes(c.time) || (c.time === 'after' && !c.db.hsMade)
/* 글은 멤버가 읽는 지난 모임 화면과 같은 자료를 쓴다. 지난 회차를 고치는 것은 이 화면에서만이고, 다른 화면은 늘 여덟 번째를 본다 */
const hsOf = (c) => (c.id === 'h-record' ? c.db.recOf || '' : '')
const hsSrc = (c) => {
  const r = REC[hsOf(c) || 'fish']
  return { sum: r.b.join('\n\n'), hi: r.hl.map(({ p, t }) => ({ p, t })), came: r.came, l: r.l }
}
const hsRec = (c) =>
  (c.db[`rec${hsOf(c)}`] ||=
    hsBlank(c) && !hsOf(c)
      ? { sum: '', hi: [], lines: {} }
      : { ...hsSrc(c), hi: hsSrc(c).hi.map((x) => ({ ...x })), lines: {} })
const hsLines = (c) => {
  const r = hsRec(c),
    b = hsOf(c),
    mine = !b && typeof c.db.line === 'string' ? c.db.line : '',
    x = hsSrc(c)
  return x.came
    .filter(() => b || !['prep', 'day'].includes(c.time))
    .map((p) => ({
      p,
      t: r.lines[p] ?? (x.l.find((l) => l.p === p) || {}).t ?? (p === 'doyun' ? mine : ''),
      by: r.lines[p] != null,
    }))
}
/* 저장 표시: 멈추고 0.6초 뒤 저장된다 */
const hsTick = (c) => {
  c.db.rsave = 'ing'
  if (c.time === 'done' && !hsOf(c)) c.db.rdirty = 1
  clearTimeout(c.A.hsT)
  c.A.hsT = setTimeout(() => {
    c.db.rsave = 'ok'
    c.A.sync()
  }, 700)
}
const hsSaved = (c) =>
  c.db.rfail || c.db.rconf
    ? ''
    : c.db.rsave === 'ing'
      ? `<span class="saved">${i('pen')}저장하는 중</span>`
      : c.db.rsave === 'ok'
        ? saved('방금 저장했어요')
        : saved('쓰는 대로 저장돼요')
const hsWho = (cur, act) =>
  `<div class="hs-who-pick" role="group" aria-label="누가 한 말인가요">${CAST.filter((p) => p !== 'suhyun')
    .map((p) => face(p, { f: 52, mf: 46, act, v: p, pressed: p === cur }))
    .join('')}</div>`

/* 초안 생성: 파일 → 쓰는 중 → 도착. 실패하거나 쓸 수 없을 때도 직접 쓰는 길은 언제나 있다 */
const HS_GEN = {
  file: (c) => ({
    say: `모임을 녹음해<br>${u('글로 옮겼나요?')}`,
    sub:
      c.time === 'record'
        ? '새로 만들면 지금 초안이 새 글로 바뀌고, 피드백을 읽은 표시도 지워져요.'
        : '녹음을 글로 옮긴 파일을 고르면 요약, 하이라이트, 한줄평, 피드백 초안을 한 번에 써 드려요.',
    acts: [
      btn('파일 고르기', { kind: 'red', icon: 'plus', act: 'hs-gen', v: 'names' }),
      link('직접 쓰기', { act: 'hs-gen', v: '' }),
      link('만들어 둔 기록 가져오기', { act: 'hs-gen', v: 'bring' }),
    ],
    side: `<p class="meta">이렇게 적힌 글 파일이면 돼요</p><div class="hs-script">${[
      ['김서우', '00:12', '지진 장면부터 이야기해 볼까요?'],
      ['안도윤', '00:31', '저는 이름표를 다시 다는 대목에서 멈췄어요.'],
      ['최유진', '01:05', '그때까지는 조던을 응원했거든요.'],
    ]
      .map(([a, b, t]) => `<p><b>${a}</b> <span class="num">${b}</span><br>${t}</p>`)
      .join('')}</div><p class="hint">말한 사람 이름은 멤버 이름과 같아야 해요. 파일은 1메가바이트까지 돼요.</p>`,
  }),
  names: (c) => ({
    say: c.db.hsNamed ? `다섯 사람의 말을<br>${u('찾았어요.')}` : `${u('‘윤서’가 누구인지')}<br>알려 주세요.`,
    sub: c.db.hsNamed
      ? '이 다섯 분은 출석으로 적혀요. 초안은 승인하기 전까지 호스트만 봐요.'
      : '파일에 적힌 이름이 멤버 이름과 달라요. 같은 사람을 골라 주세요.',
    acts: [
      btn('초안 만들기', c.db.hsNamed ? { kind: 'red', next: 1, act: 'hs-gen', v: 'making' } : { off: 1 }),
      link('다른 파일 고르기', { next: false, act: 'hs-gen', v: 'file' }),
    ],
    side: `<p class="t3">모임 녹음</p><p class="meta">1시간 52분, 다섯 사람</p>${
      c.db.hsNamed
        ? `<div class="hs-found">${CAST.filter((p) => p !== 'suhyun')
            .map((p) => face(p, { f: 76, mf: 58 }))
            .join('')}</div>`
        : `<p class="hs-guess">“물고기라는 말이 사라지면 뭐라고 부를까요?”<span class="meta">윤서, 12분 40초</span></p><div class="hs-found">${CAST.map((p) => face(p, { f: 76, mf: 58, act: 'hs-named', v: p })).join('')}</div>`
    }`,
  }),
  bring: () => ({
    say: `가져온 파일에<br>${u('네 가지가 모두 있어요.')}`,
    sub: '초안으로 가져오면 지금 쓰던 글 대신 들어가요. 멤버가 읽는 기록은 그대로예요.',
    acts: [
      btn('초안으로 가져오기', { kind: 'red', act: 'hs-gen', v: 'brought' }),
      link('다른 파일 고르기', { next: false, act: 'hs-gen', v: 'file' }),
    ],
    side: `<div class="hs-bring"><img src="${ART.loupe}" alt="">${rows(row({ t: '요약', end: mark('done', '세 문장') }), row({ t: '하이라이트', end: mark('done', '세 문장') }), row({ t: '한줄평', end: mark('done', '세 사람') }), row({ t: '피드백', end: mark('done', '다섯 사람') }))}</div>`,
  }),
  making: () => ({
    say: `초안을<br>${u('쓰고 있어요.')}`,
    sub: '1분쯤 걸려요. 다른 화면에 다녀와도 계속 써요.',
    acts: [link('그만두기', { next: false, act: 'hs-gen', v: 'file' })],
    side: `<ol class="hs-making"><li class="done">${i('tick')}<span>다섯 사람의 대화를 읽었어요</span></li><li class="now">${i('pen')}<span>요약과 하이라이트, 피드백을 쓰고 있어요</span></li><li>${i('time')}<span>쓴 말마다 근거가 된 대화를 찾아요</span></li></ol>`,
    art: 'crowpen',
  }),
  failed: () => ({
    say: `초안을<br>${u('만들지 못했어요.')}`,
    sub: '고른 파일은 그대로 있어요. 직접 써 둔 글도 바뀌지 않았어요.',
    acts: [
      btn('다시 만들기', { kind: 'red', act: 'hs-gen', v: 'making' }),
      link('직접 쓰기', { act: 'hs-gen', v: '' }),
    ],
    art: 'catsleep',
  }),
  off: () => ({
    say: `지금은 초안을<br>${u('만들 수 없어요.')}`,
    sub: '초안 생성이 꺼져 있어요. 기록과 피드백은 직접 쓸 수 있어요.',
    acts: [btn('직접 쓰기', { kind: 'red', next: 1, act: 'hs-gen', v: '' })],
    art: 'catsleep',
  }),
}

/* 지난 회차의 고치던 초안. 책을 짚어 들어오면(hs-fix) 그 책을, 단계 줄처럼 다른 길로 들어오면 여덟 번째를 연다 */
const hsWhich = (c) => {
  const from = c.A.was.at(-1),
    key = `${from}/${c.A.was.length}`
  if (from && c.db.recKey !== key) {
    c.db.recKey = key
    if (!c.db.recSet) c.db.recOf = ''
    c.db.recSet = 0
  }
  return c.db.recOf || ''
}
const hsAskLine = (c, ps) =>
  ps.length
    ? c.db.lineAsked
      ? mark('done', '한줄평을 부탁했어요')
      : link(`${ps.length > 1 ? `${HS_CNT[ps.length]} 분에게` : `${P[ps[0]].name} 님에게`} 부탁하기`, {
          icon: 'letter',
          act: 'layer',
          v: 'hsAskLine',
        })
    : ''

screen('h-record', {
  role: 'host',
  tab: 'sessions',
  name: '기록 쓰기',
  path: '/app/host/sessions/:id/edit?section=records',
  times: ['record', 'after', 'done', 'prep'],
  states: [
    ['피드백만 남았어요', 'record'],
    ['마감한 직후', 'after', 'closed=1'],
    ['녹음 파일 고르기', 'after', 'closed=1,gen=file'],
    ['이름이 달라요', 'after', 'closed=1,gen=names'],
    ['초안 쓰는 중', 'after', 'closed=1,gen=making'],
    ['만들어 둔 기록 가져오기', 'after', 'closed=1,gen=bring'],
    ['초안을 만들지 못했어요', 'after', 'closed=1,gen=failed'],
    ['초안을 만들 수 없어요', 'after', 'closed=1,gen=off'],
    ['저장하지 못했어요', 'record', 'rfail=1'],
    ['다른 화면에서 고쳤어요', 'record', 'rconf=1'],
    ['다 모였어요', 'record', 'approved=1'],
    ['전한 뒤 고쳤어요', 'done', 'rdirty=1'],
    ['지난 회차의 고치던 초안', 'done', 'recOf=zidae'],
    ['한줄평 부탁하기', 'record', 'layer=hsAskLine'],
    ['마감 전', 'prep'],
  ],
  view(c) {
    if (c.db.gen) {
      const g = HS_GEN[c.db.gen](c)
      return `<div class="in">${hsRail(c, 'record')}<section class="hs-gen"><div>${state(g.say)}<p class="lead">${g.sub}</p><div class="btns">${f1(g.acts)}</div></div><div class="hs-gen-side">${g.side || ''}${g.art ? `<img src="${ART[g.art]}" alt="">` : ''}</div></section></div>`
    }
    const past = hsWhich(c),
      nth = past && `${HS_NTH[BOOK[past].n]} 번째`
    const r = hsRec(c),
      lines = hsLines(c),
      wait = lines.filter((l) => !l.t).map((l) => l.p),
      open = !past && !c.db.closed && ['prep', 'day', 'after'].includes(c.time),
      sent = c.time === 'done' || c.db.sent,
      ok = r.sum && r.hi.length && lines.some((l) => l.t)
    const [say, sub, acts] = past
      ? c.db[`${past}Ok`]
        ? [
            `${nth} 기록을<br>${u('고쳤어요.')}`,
            `이제 ${hsReachOf(c, past) === 'site' ? '누구나' : '정식 멤버가'} 고친 기록을 읽어요. 알림은 따로 나가지 않았어요.`,
            [btn('멤버가 보는 기록', { act: 'recOpen', v: past }), link('회차 목록으로', { go: 'h-sessions' })],
          ]
        : [
            `${nth} 기록을<br>${u('고치던 중이에요.')}`,
            `《${BOOK[past].t}》를 읽은 날의 기록이에요. 멤버에게는 아직 이전 기록이 보여요.`,
            [btn('고친 기록 반영하기', { kind: 'red', act: 'layer', v: 'hsApply' })],
          ]
      : open
        ? [
            `아직 모임을<br>${u('마감하지 않았어요.')}`,
            '미리 써 둘 수 있어요. 멤버에게는 마감한 뒤에 전할 수 있어요.',
            c.time === 'after' ? [btn('출석 확인하고 마감', { kind: 'red', next: 1, go: 'h-attend' })] : [],
          ]
        : sent
          ? c.db.rdirty
            ? [
                `고친 내용은 아직<br>${u('호스트만 볼 수 있어요.')}`,
                '반영하면 멤버가 읽는 기록이 바뀌어요.',
                [btn('고친 기록 반영하기', { kind: 'red', act: 'layer', v: 'hsApply' })],
              ]
            : [
                `멤버들이<br>${u('이 기록을 읽어요.')}`,
                c.db.fixed
                  ? '고친 내용이 들어갔어요. 알림은 따로 나가지 않았어요.'
                  : '여기서 고쳐도 반영하기 전까지는 멤버에게 보이지 않아요.',
                c.db.fixed ? [btn('고친 기록 알리기', { icon: 'letter', act: 'hs-notice', v: 'fix' })] : [],
              ]
          : !ok
            ? [
                `${u(!r.sum ? '요약이' : !r.hi.length ? '하이라이트가' : '한줄평이')}<br>비어 있어요.`,
                '녹음이 있으면 초안부터 받아 보세요. 직접 써도 돼요.',
                [btn('녹음으로 초안 만들기', { kind: 'red', icon: 'pen', act: 'hs-gen', v: 'file' })],
              ]
            : c.db.approved
              ? [
                  `기록이<br>${u('모두 준비됐어요.')}`,
                  wait.length ? `${names(wait)}의 한줄평은 나중에 더해도 돼요.` : '다섯 사람의 한줄평도 모두 모였어요.',
                  [btn('전달하러 가기', { kind: 'red', next: 1, go: 'h-send' })],
                ]
              : [
                  `피드백만 검토하면<br>${u('기록이 완성돼요.')}`,
                  '요약과 하이라이트는 준비됐어요. 멤버가 읽을 모습 그대로 고쳐 보세요.',
                  [
                    btn('피드백 검토하기', { kind: 'red', next: 1, go: 'h-review' }),
                    link('녹음으로 다시 만들기', { act: 'hs-gen', v: 'file' }),
                  ],
                ]
    const hi = r.hi
      .map((x, k) =>
        c.db.hiEdit === k
          ? `<div class="hs-hi editing">${hsWho(x.p, 'hs-hi-who')}<textarea class="hs-hi-in" rows="2" aria-label="하이라이트" placeholder="모임에서 나온 말 한 문장"${on({ act: 'hs-hi-type' })}>${esc(x.t)}</textarea><div class="btns">${btn('다 썼어요', { sm: 1, act: 'hs-hi-edit', v: '' })}${link('이 문장 빼기', { next: false, act: 'hs-hi-cut', v: k })}</div></div>`
          : `<div class="hs-hi">${av(x.p, 56, 48)}<div><p class="hs-hi-who">${P[x.p].name}</p><p class="t3">${esc(x.t) || '<span class="soft">아직 비어 있어요</span>'}</p></div><button type="button" class="hs-ico" aria-label="${P[x.p].name} 님의 말 고치기"${on({ act: 'hs-hi-edit', v: k })}>${i('pen')}</button></div>`,
      )
      .join('')
    return `<div class="in">${past ? back('회차', 'h-sessions') : hsRail(c, 'record')}<section class="${past ? 'hs-send-top' : 'lead-in hs-rec-top'}"><div>${state(say)}<p class="lead">${sub}</p>${acts.length ? `<div class="btns">${f1(acts)}</div>` : ''}</div>${past ? cover(past, { w: 168, mw: 92, tilt: 1 }) : `<img src="${ART.girlpen}" alt="">`}</section>
      <section class="spread hs-rec"><div class="hs-pg-l"><h2 class="hs-pg-h"><span class="t2">요약</span>${hsSaved(c)}</h2>
        ${c.db.rfail ? alertLine('저장하지 못했어요.', '쓴 글은 이 화면에 그대로 있어요.', btn('다시 저장', { sm: 1, act: 'hs-again' })) : c.db.rconf ? alertLine('다른 화면에서 요약을 먼저 고쳤어요.', '지금 쓴 글은 지워지지 않았어요.', btn('비교하기', { sm: 1, act: 'layer', v: 'hsDiff' })) : ''}
        <div class="hs-grow" data-v="${esc(r.sum)}"><textarea class="lined hs-sum" rows="7" aria-label="요약" placeholder="어떤 이야기를 나눴나요? 세 문장이면 충분해요."${on({ act: 'hs-sum' })}>${esc(r.sum)}</textarea></div></div>
      <div class="hs-pg-r"><h2 class="hs-pg-h"><span class="t2">하이라이트</span></h2>${hi}${r.hi.length < 6 ? (c.db.hiEdit == null || c.db.hiEdit === '' ? `<button type="button" class="hs-more"${on({ act: 'hs-hi-add' })}>${i('plus')}<span>${r.hi.length ? '한 문장 더하기' : '기억에 남는 말을 한 문장 적어 주세요'}</span></button>` : '') : '<p class="hint">여섯 문장까지 담을 수 있어요.</p>'}</div></section>
      ${sec('한줄평', `<div class="hs-lines">${lines.map((l) => (l.t ? `<div class="hs-line">${av(l.p, 64, 52)}<div><p class="hs-hi-who">${P[l.p].name}${l.by ? ' <span class="soft">대신 적음</span>' : ''}</p><p class="t2">${esc(l.t)}</p></div></div>` : c.db.lineFor === l.p ? `<div class="hs-line">${av(l.p, 64, 52)}<div>${field(`${P[l.p].name} 님이 한 말`, { ph: '모임에서 들은 말을 그대로', act: 'hs-line-type' })}<div class="btns">${btn('적어 두기', { sm: 1, act: 'hs-line-save', v: l.p })}${link('그만두기', { next: false, act: 'hs-line-for', v: '' })}</div></div></div>` : `<div class="hs-line wait">${face(l.p, { f: 64, mf: 52, wait: 1, label: '' })}<div><p class="hs-hi-who">${P[l.p].name}</p><p class="t3">아직 쓰지 않았어요.</p>${link('들은 말을 대신 적기', { icon: 'pen', act: 'hs-line-for', v: l.p })}</div></div>`)).join('') || `<p class="body">모임이 끝나면 온 사람들의 한줄평이 여기에 모여요.</p>`}</div>`, { end: open || past ? '' : hsAskLine(c, wait) })}</div>`
  },
})
/* 새 초안이 들어오면 기록 정리 단계로 넘어가고, 읽은 표시와 승인은 처음부터 다시 한다 */
const hsArrive = (c) => {
  Object.assign(c.db, { gen: '', hsMade: 1, rec: null, closed: 1, approved: 0, rvRead: {}, rvMarks: {}, rvAt: '' })
  if (c.time === 'after') c.db.time = 'record'
}
ACTS['hs-gen'] = (c, v) => {
  if (v === 'brought') {
    hsArrive(c)
    c.db.toast = '가져온 기록으로 초안을 만들었어요'
    return
  }
  c.db.gen = v
  if (v === 'file') c.db.hsNamed = 0
  if (v === 'making') {
    clearTimeout(c.A.hsG)
    c.A.hsG = setTimeout(() => {
      if (c.db.gen !== 'making') return
      hsArrive(c)
      c.A.say('초안이 도착했어요')
    }, 3600)
  }
}
ACTS['hs-named'] = (c, p) => {
  c.db.hsNamed = p
}
ACTS['hs-sum'] = (c, v) => {
  hsRec(c).sum = v
  hsTick(c)
}
ACTS['hs-hi-edit'] = (c, v) => {
  const r = hsRec(c)
  if (v === '') r.hi = r.hi.filter((x) => x.t.trim())
  c.db.hiEdit = v === '' ? '' : +v
}
ACTS['hs-hi-type'] = (c, v) => {
  hsRec(c).hi[c.db.hiEdit].t = v
  hsTick(c)
}
ACTS['hs-hi-who'] = (c, p) => {
  hsRec(c).hi[c.db.hiEdit].p = p
  hsTick(c)
}
ACTS['hs-hi-cut'] = (c, k) => {
  hsRec(c).hi.splice(+k, 1)
  c.db.hiEdit = ''
  hsTick(c)
}
ACTS['hs-hi-add'] = (c) => {
  const r = hsRec(c)
  r.hi.push({ p: 'haneul', t: '' })
  c.db.hiEdit = r.hi.length - 1
}
ACTS['hs-line-for'] = (c, p) => {
  c.db.lineFor = p
  c.db.lineTemp = ''
}
ACTS['hs-line-type'] = (c, v) => {
  c.db.lineTemp = v
}
ACTS['hs-line-save'] = (c, p) => {
  if (!c.db.lineTemp) return
  hsRec(c).lines[p] = c.db.lineTemp
  c.db.lineFor = ''
  hsTick(c)
}
ACTS['hs-again'] = (c) => {
  c.db.rfail = 0
  c.db.rsave = 'ok'
  c.db.toast = '저장했어요'
}
ACTS['hs-pick-sum'] = (c, v) => {
  c.db.hsPick = v
}
ACTS['hs-keep'] = (c) => {
  if (c.db.hsPick === 'theirs') hsRec(c).sum = HS_SUM2
  c.db.rconf = 0
  c.db.rsave = 'ok'
  c.db.layer = null
  c.db.toast = '고른 요약으로 저장했어요'
}
ACTS['hs-apply'] = (c) => {
  if (hsOf(c)) c.db[`${hsOf(c)}Ok`] = 1
  else {
    c.db.rdirty = 0
    c.db.fixed = 1
  }
  c.db.layer = null
  c.db.toast = '고친 기록을 반영했어요'
}
ACTS['hs-ask-line'] = (c) => {
  c.db.lineAsked = 1
  c.db.layer = null
  c.db.toast = '한줄평을 부탁했어요'
}
LAYER.hsAskLine = (c) => {
  const ps = hsNoLine(c)
  return dialog(
    '한줄평을 부탁할까요?',
    [
      `<div class="hs-ask-who">${table(ps, { f: 84, mf: 72 })}</div>`,
      `<p class="big-quote hs-ask-say">읽고 남은 한 문장을<br>들려주세요.</p>`,
      `<p class="meta">앱과 이메일로 한 통씩 나가요.${c.time === 'after' && !c.db.closed ? ' 마감한 뒤에도 쓸 수 있어요.' : ''}</p>`,
    ],
    [btn('나중에 할게요', { act: 'close' }), btn('부탁하기', { kind: 'red', icon: 'letter', act: 'hs-ask-line' })],
  )
}
const HS_SUM2 =
  '조던이 끝까지 붙든 질서는 누구를 위한 것이었을까. 여섯 번째 질문에서 오래 멈췄고, 이름을 지우고 나서야 보이는 것들을 이야기했다.'
LAYER.hsDiff = (c) => {
  const v = c.db.hsPick || 'mine'
  return dialog(
    '어느 요약을 남길까요?',
    `<div class="hs-diff" role="radiogroup" aria-label="남길 요약">${[
      ['mine', '지금 이 화면에서 쓴 글', hsRec(c).sum],
      ['theirs', '다른 화면에서 먼저 저장한 글', HS_SUM2],
    ]
      .map(([k, l, t]) => `<div>${opt(l, { on: v === k, act: 'hs-pick-sum', v: k })}<p>${esc(t)}</p></div>`)
      .join('')}</div>`,
    [btn('나중에 고르기', { act: 'close' }), btn('이 글로 저장', { kind: 'red', act: 'hs-keep' })],
    { wide: 1 },
  )
}
LAYER.hsApply = () =>
  dialog(
    '고친 기록을 반영할까요?',
    effects([
      ['pen', '정식 멤버가 읽는 기록이 새 내용으로 바뀌어요.'],
      ['', '알림은 다시 나가지 않아요.'],
      ['', '전에 읽던 기록은 변경 기록에 남아요.'],
    ]),
    [btn('더 고치기', { act: 'close' }), btn('반영하기', { kind: 'red', act: 'hs-apply' })],
  )
