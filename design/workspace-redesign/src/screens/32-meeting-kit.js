// 이번 모임에서 갈라져 나온 화면들이 함께 쓰는 것: 돌아갈 곳이 정해진 첫머리, 봉투, 지우기 전 확인
const mtTop = (o) =>
  leadIn({ back: '이번 모임', go: 'm-now', ...o, cls: o.art === 'crowpen' && !o.book ? 'roomy' : '' })
/* 봉투: 아직 읽지 않은 편지는 붉은 봉인이 찍혀 있고, 읽은 편지는 열려 있다 */
const mtEnv = (open) =>
  `<svg class="env" viewBox="0 0 120 88" aria-hidden="true">${
    open
      ? '<path d="M6 37L60 5L115 36" class="e-back"/><path d="M19 20Q60 16 101 19L102 66L18 67Z" class="e-sheet"/><path d="M31 32Q58 29 88 31M31 43Q52 41 74 42" class="e-line"/><path d="M6 37L59 66L115 36Q117 58 115 82Q60 86 6 83Q4 60 6 37Z" class="e-front"/>'
      : '<path d="M6 11Q60 7 114 10Q117 46 115 79Q60 83 6 80Q4 46 6 11Z" class="e-front"/><path d="M7 12Q32 33 60 51Q88 33 114 11" class="e-line2"/><path d="M60 34C70 33 75 40 74 48C74 57 67 62 59 61C50 61 45 55 46 47C46 39 52 34 60 34Z" class="e-seal"/><path d="M53 43Q57 42 60 45Q63 42 67 43L67 53Q63 52 60 54Q57 52 53 53Z" class="e-book"/>'
  }</svg>`
/* 지우기 전에는 언제나 무엇이 사라지는지 보여 주고 묻는다 */
LAYER.mtErase = (c, arg) => {
  const q = arg !== 'review',
    t = q ? mtWr(c)[+arg]?.t || '' : c.db.review || ''
  return dialog(
    q ? '이 질문을 지울까요?' : '내 서평을 지울까요?',
    [
      `<blockquote class="under">${esc(t.split('\n')[0])}</blockquote>`,
      `<p class="body" style="margin-top:14px">${q ? '다른 사람의 화면에서도 사라지고 되돌릴 수 없어요.' : '게스트에게 보이던 글도 함께 사라지고 되돌릴 수 없어요.'}</p>`,
    ],
    [
      btn('그대로 두기', { act: 'close' }),
      btn(q ? '질문 지우기' : '서평 지우기', { kind: 'red', act: 'mtErased', v: arg }),
    ],
  )
}
ACTS.mtErased = (c, v) => {
  c.db.layer = null
  if (v === 'review') {
    c.db.review = ''
    c.db.rvDraft = ''
    c.db.rvEdit = 0
    c.db.toast = '서평을 지웠어요'
    return
  }
  mtWrKeep(
    c,
    mtWr(c).filter((_, k) => k !== +v),
  )
  c.db.ed = null
  c.db.edText = null
  c.db.posted = 0
  c.db.toast = '질문을 지웠어요'
}
