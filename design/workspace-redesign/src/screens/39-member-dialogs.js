// 창 셋: 읽은 곳, 밑줄, 참석 의사. 그만두어도 적던 글은 다음에 다시 열 때까지 남는다.
const mtRd = (c) => c.db.rd ?? mtReadNow(c)
LAYER.progress = (c) => {
  const v = mtRd(c)
  return dialog(
    '어디까지 읽었어요?',
    [
      `<p class="rd-n num"><b>${v}</b>%</p>`,
      `<div class="rd">${read(v)}<input type="range" min="0" max="100" step="1" value="${v}" aria-label="읽은 만큼" aria-valuetext="${v}퍼센트"${on({ act: 'mtRd' })}></div>`,
      `<div class="btns rd-quick" role="group" aria-label="바로 고르기">${[
        [25, '조금'],
        [50, '절반'],
        [75, '거의 다'],
        [100, '다 읽었어요'],
      ]
        .map(
          ([n, l]) =>
            `<button type="button" aria-pressed="${v === n}"${on({ act: 'mtRd', v: String(n) })}>${l}</button>`,
        )
        .join('')}</div>`,
      '<p class="meta rd-who">김서우 님도 볼 수 있어요.</p>',
    ],
    [btn('그만두기', { act: 'mtRdNo' }), btn('책갈피 꽂기', { kind: 'red', icon: 'bookmark', act: 'mtRdOk' })],
  )
}
LAYER.passage = (c) => {
  const bad = c.db.psMiss,
    t = c.db.psT || '',
    p = c.db.psP || '',
    n = [...t].length
  return dialog(
    '밑줄 남기기',
    [
      `<p class="body ps-only">${i('lock')}나만 볼 수 있어요. 질문으로 옮겨 올릴 때만 함께 읽어요.</p>`,
      `<label class="ps-pg"><span class="sr">쪽수</span><input inputmode="numeric" maxlength="5" value="${esc(p)}" placeholder="0"${on({ act: 'mtPsP' })}>쪽에서</label>`,
      ruled({
        act: 'mtPsT',
        val: t,
        rows: 3,
        max: 1000,
        label: '밑줄 그은 문장',
        ph: '다시 펼치고 싶은 문장',
        cls: 'ps',
      }),
      n > 900 ? `<p class="hint num">${n} / 1000</p>` : '',
      bad && (!p || !+p || !t.trim())
        ? `<p class="hint bad">${i('incident')}${!p || !+p ? '쪽수를 적어 주세요.' : '문장을 적어 주세요.'}</p>`
        : '',
      c.db.psFail ? alertLine('밑줄을 저장하지 못했어요.', '적은 문장은 그대로 있어요. 다시 저장해 주세요.') : '',
    ],
    [link('이 문장으로 질문 쓰기', { next: false, act: 'mtPsQ' }), btn('밑줄 남기기', { kind: 'red', act: 'mtPsOk' })],
    { wide: 1 },
  )
}
LAYER.rsvp = (c) =>
  dialog(
    c.time === 'day' ? '오늘 못 오시나요?' : `${mtMeet(c).d}일에 오시나요?`,
    [
      circle(RSVPL, c.db.rsvp, 'rsvp'),
      `<p class="body" style="margin-top:22px">${c.time === 'day' ? '고르면 김서우 님 화면에도 바로 바뀌어요. 이유는 적지 않아도 돼요.' : '모임이 마감되기 전까지 언제든 바꿀 수 있어요. 이유는 적지 않아도 돼요.'}</p>`,
    ],
    '',
  )
const mtPsSave = (c) => {
  const p = c.db.psP,
    t = (c.db.psT || '').trim()
  if (!p || !+p || !t) {
    c.db.psMiss = 1
    return null
  }
  const x = { at: +p + '쪽', t }
  const at = mtNine(c) ? 'pass9' : 'pass'
  c.db[at] = [x, ...(c.db[at] || [])]
  Object.assign(c.db, { psP: '', psT: '', psMiss: 0, psFail: 0 })
  return x
}
Object.assign(ACTS, {
  mtRd: (c, v) => {
    c.db.rd = Math.max(0, Math.min(100, +v || 0))
  },
  mtRdNo: (c) => {
    c.db.rd = null
    c.db.layer = null
  },
  mtRdOk: (c) => {
    const v = mtRd(c)
    c.db[mtNine(c) ? 'read9' : 'read'] = v
    c.db.rd = null
    c.db.layer = null
    c.db.toast = v === 100 ? '다 읽었다고 남겼어요' : `${v}%까지 읽었다고 남겼어요`
  },
  mtPsP: (c, v) => {
    c.db.psP = v.replace(/\D/g, '')
  },
  mtPsT: (c, v) => {
    c.db.psT = v
  },
  mtPsOk: (c) => {
    if (mtPsSave(c)) {
      c.db.layer = null
      c.db.toast = '내 밑줄에 남겼어요'
    }
  },
  mtPsQ: (c) => {
    const x = mtPsSave(c)
    if (!x) return
    if (mtWr(c).length > 4) {
      c.db.layer = LAYER.recFull ? ['recFull'] : null
      return
    }
    c.db.draft = `“${x.t}” ` + (c.db.draft || '')
    c.db.draftAt = x.at.replace('쪽', '')
    if (mtWr(c).length > 1) c.db.ed = mtWr(c).length
    c.db.nextToast = '밑줄을 남기고 질문으로 옮겼어요'
    c.go('m-write')
  },
})
