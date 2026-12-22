// 한줄평과 서평: 한 문장을 크게 쓰고, 더 하고 싶은 말은 아래 장에 이어 쓴다. 먼저 남긴 사람의 문장은 늘 곁에 보인다.
const mtRv = (c) => c.db.rvDraft ?? c.db.review ?? ''
/* 먼저 올라온 서평: 회차가 열려 있는 동안에도 여기서 읽을 수 있다 */
const mtRvs = (c) => (c.time === 'day' || typeof REC === 'undefined' ? [] : REC.fish.r.filter((x) => x.p !== c.db.me))
screen('m-line', {
  role: 'member',
  tab: 'now',
  name: '한줄평과 서평',
  path: '/app/session/current?panel=after',
  times: ['day', 'after', 'record', 'done'],
  states: [
    ['쓰기 전', 'after'],
    ['쓰는 중', 'after', 'lnDraft=이름을 잃어도 물고기는 헤엄치고 있었어요.'],
    ['한줄평을 남긴 뒤', 'after', 'line=이름을 잃어도 물고기는 헤엄치고 있었어요.'],
    ['저장하지 못했을 때', 'after', 'lnDraft=이름을 잃어도 물고기는 헤엄치고 있었어요.,lnFail=1'],
    [
      '서평까지 썼을 때',
      'after',
      'line=이름을 잃어도 물고기는 헤엄치고 있었어요.,review=조던이 이름표를 다시 달던 밤을 오래 생각했어요. 무너진 것을 다시 세우는 힘과 틀렸다는 걸 인정하지 못하는 고집이 같은 손에서 나왔다는 게 이 책에서 가장 무서웠어요.',
    ],
    ['기록이 전달된 뒤', 'done', 'line=이름을 잃어도 물고기는 헤엄치고 있었어요.'],
    ['명단에 없는 멤버', 'after', 'out=1'],
  ],
  view(c) {
    if (c.time === 'prep')
      return `<div class="in">${back('이번 모임', 'm-now')}${onePage('crowpen', `모임을 마치면<br>${u('여기에 남겨요.')}`, '지금은 책을 읽으며 질문을 모을 때예요. 한줄평과 서평은 모임 날부터 쓸 수 있어요.', btn('질문 쓰러 가기', { go: 'm-write' }))}</div>`
    const no = meOut(c) || meVis(c),
      has = c.db.line && !c.db.lnEdit,
      d = c.db.lnDraft ?? c.db.line ?? '',
      n = [...d].length,
      rv = mtRv(c),
      rvHas = c.db.review && !c.db.rvEdit,
      over = n > 500
    const say = no
      ? `한줄평은 아직<br>${u('모임 멤버만')} 읽어요.`
      : has
        ? `한 문장을<br>${u('남겼어요.')}`
        : c.db.lnEdit
          ? `남긴 문장을<br>${u('고쳐 볼까요?')}`
          : `${u('한 문장')}이면<br>충분해요.`
    const pub =
      c.time === 'done'
        ? '이번 모임의 기록과 함께 정식 멤버가 읽어요.'
        : '지금은 이번 모임 멤버가 읽어요. 기록을 공개하면 게스트도 이름과 함께 볼 수 있어요.'
    const one = has
      ? `<section class="kept-line"><p class="big-quote">${esc(c.db.line)}</p><p class="qw-end"><span class="by-me">${av(c.db.me, 34, 34)}${P[c.db.me].name}</span>${link('고치기', { icon: 'pen', act: 'lnEdit' })}</p></section>`
      : `<section class="ln-one"><h2 class="sr">내 한줄평</h2>${ruled({ act: 'lnType', val: d, rows: 2, max: 500, label: '한줄평', ph: '책을 덮고 남은 한 문장', cls: 'huge' })}<div class="w-foot"><span class="meta">${pub}</span>${n > 440 ? `<span class="meta num">${n} / 500</span>` : ''}</div>${c.db.lnFail ? alertLine('한줄평을 저장하지 못했어요.', '쓴 문장은 그대로 있어요. 연결을 확인하고 다시 저장해 주세요.') : ''}${c.db.lnMiss && !n ? `<p class="hint bad">${i('incident')}한 문장을 적은 뒤에 저장할 수 있어요.</p>` : ''}<div class="btns w-acts">${btn(c.db.lnFail ? '다시 저장하기' : '한줄평 저장', { kind: 'red', act: 'lnSave', off: over })}${c.db.lnEdit ? btn('그만두기', { act: 'lnStop' }) : ''}</div></section>`
    const two = `<section class="ln-two ${rvHas ? 'has' : ''}"><h2 class="t2">${rvHas ? '내 서평' : '조금 더 길게 쓰고 싶다면'}</h2>${
      rvHas
        ? `<div class="prose">${c.db.review
            .split(/\n+/)
            .map((p) => `<p>${esc(p)}</p>`)
            .join(
              '',
            )}</div><p class="qw-end">${link('고치기', { icon: 'pen', act: 'rvEdit' })}${link('서평 지우기', { next: false, act: 'layer', v: 'mtErase+review' })}</p>`
        : `<textarea class="page-area" rows="6" aria-label="서평" placeholder="읽으면서 달라진 생각, 오래 남은 장면을 적어 보세요"${on({ act: 'rvType' })}>${esc(rv)}</textarea><div class="btns w-acts">${btn('서평 올리기', { kind: has && rv.trim() ? 'red' : '', act: 'rvSave' })}${c.db.rvEdit ? btn('그만두기', { act: 'rvStop' }) : ''}<span class="meta">올리면 바로 게스트도 읽을 수 있어요</span></div>`
    }</section>`
    if (no)
      return `<div class="in">${mtTop({ say, art: 'catsleep', sub: '김서우 님이 기록을 정리해 올리면 이 문장들도 함께 볼 수 있어요.', acts: [btn('모두의 질문 읽기', { go: 'm-questions' })] })}</div>`
    return `<div class="in">${mtTop({ say, art: has ? 'crowpen' : 'girlpen', book: 'fish' })}${writeDesk(
      [one, two],
      `<section><h2>먼저 남긴 한줄평</h2>${LINES.map((l) => slip(l)).join('')}</section>${
        mtRvs(c).length
          ? `<section class="rv-side"><h2>먼저 올라온 서평</h2>${mtRvs(c)
              .map(
                (x) =>
                  `<article><p class="rv-by">${av(x.p, 40, 40)}<b>${P[x.p].name}</b></p>${x.t.map((t) => `<p>${esc(t)}</p>`).join('')}</article>`,
              )
              .join('')}</section>`
          : ''
      }`,
    )}</div>`
  },
})
Object.assign(ACTS, {
  lnType: (c, v) => {
    c.db.lnDraft = v
    c.db.lnMiss = 0
  },
  rvType: (c, v) => {
    c.db.rvDraft = v
  },
  lnEdit: (c) => {
    c.db.lnEdit = 1
    c.db.lnDraft = c.db.line
  },
  lnStop: (c) => {
    c.db.lnEdit = 0
    c.db.lnDraft = null
  },
  rvEdit: (c) => {
    c.db.rvEdit = 1
    c.db.rvDraft = c.db.review
  },
  rvStop: (c) => {
    c.db.rvEdit = 0
    c.db.rvDraft = null
  },
  lnSave: (c) => {
    const t = (c.db.lnDraft ?? c.db.line ?? '').trim()
    if (!t) {
      c.db.lnMiss = 1
      return
    }
    c.db.line = t
    c.db.lnDraft = null
    c.db.lnEdit = 0
    c.db.lnFail = 0
    c.db.toast = '한줄평을 저장했어요'
  },
  rvSave: (c) => {
    const t = mtRv(c).trim()
    if (!t) {
      if (c.db.review) c.db.layer = ['mtErase', 'review']
      else c.db.toast = '서평을 적은 뒤에 올릴 수 있어요'
      return
    }
    c.db.review = t
    c.db.rvDraft = null
    c.db.rvEdit = 0
    c.db.toast = '서평을 올렸어요'
  },
})
