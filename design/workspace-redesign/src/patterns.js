// 묶음: 부품 몇 개가 늘 같이 다니며 여러 화면에서 같은 일을 한다.

/* 첫머리. 탭 화면은 크게(big), 갈라져 나온 화면은 돌아갈 곳과 함께 작게 쓴다. book을 주면 책이 먹선 위에 함께 선다 */
const leadIn = (o) =>
  `<section class="lead-in${o.big ? '' : ' small'}${o.cls ? ' ' + o.cls : ''}"><div>${o.back ? back(o.back, o.go) : ''}${o.big ? state(o.say) : `<h1 class="t1">${o.say}</h1>`}${o.sub ? `<p class="lead">${o.sub}</p>` : ''}${o.acts ? `<div class="btns">${f1(o.acts)}</div>` : ''}${o.more || ''}</div>${o.book ? `<span class="on-line">${cover(o.book, { w: 112, mw: 66, alt: '' })}${o.art ? `<img src="${ART[o.art]}" alt="">` : ''}</span>` : o.art ? `<img src="${ART[o.art]}" alt="">` : ''}</section>`

/* 쓰는 책상. 왼쪽은 줄공책, 오른쪽은 곁에 두고 보는 것(내 밑줄, 다른 사람의 글) */
const writeDesk = (main, side) =>
  `<section class="desk"><div class="desk-main">${f1(main)}</div><aside class="desk-side">${f1(side)}</aside></section>`
const ruled = (o) =>
  `<div class="ruled ${o.cls || ''}"><textarea class="lined" rows="${o.rows || 3}" maxlength="${o.max || 4000}" placeholder="${esc(o.ph || '')}" aria-label="${esc(o.label)}"${on({ act: o.act })}>${esc(o.val || '')}</textarea></div>`

/* 한 장 화면. 잠겼거나, 비었거나, 아직 없는 화면. 왜 그런지와 지금 갈 수 있는 곳을 한 번에 말한다 */
const onePage = (art, say, lead, acts = '') =>
  `<section class="one-page"><div>${state(say)}<p class="lead">${lead}</p>${acts ? `<div class="btns">${f1(acts)}</div>` : ''}</div><img src="${ART[art]}" alt=""></section>`

/* 일어날 일. [그림, 말, 덧붙임] 그림이 있으면 바뀌는 것, 비어 있으면 그대로인 것이다.
   두 문장을 한 번에 넘기면 앞 문장이 제목, 뒤 문장이 덧붙임이 된다 */
const effects = (list) =>
  `<ul class="effects">${list
    .map(([k, t, s]) => {
      const two = s ? null : /^(.+?요)\. (.+)$/.exec(t),
        title = two ? two[1] : t.replace(/\.$/, ''),
        more = two ? two[2] : s
      return `<li${k ? '' : ' class="keep"'}>${i(k || 'tick')}<span><b>${title}</b>${more ? `<span class="meta">${more}</span>` : ''}</span></li>`
    })
    .join('')}</ul>`

/* 편지 책상. 고르는 곳, 받는 사람이 볼 편지, 보내기 순서로 읽힌다. w는 편지의 폭 */
const mailDesk = (form, view, o = {}) =>
  `<section class="mail-desk${o.cls ? ' ' + o.cls : ''}"${o.w ? ` style="--mail:${o.w}px"` : ''}><div class="mail-form${o.form ? ' ' + o.form : ''}">${f1(form)}</div><aside class="mail-view">${f1(view)}</aside>${o.end ? `<div class="mail-end">${o.end}</div>` : ''}</section>`
const mailSee = (label, end = '') => `<div class="mail-see"><p class="meta">${label}</p>${end}</div>`

/* 후보 책장. 표, 책, 이름이 같은 높이에 놓인다. 보기만 하거나, 책을 눌러 한 표를 주거나(vote), 하나로 정한다(pick).
   빈자리(slots)를 누르면 책을 더 올린다. add는 [제목, 자리마다 덧붙일 말, 여는 창] */
const ballotN = (x, live) => {
  const my = x.mine && live
  return `<span class="ballot-n${my ? ' mine' : ''}">${x.n ? tally(x.n).replace(/class="tally" role="img" aria-label="[^"]*"/, `class="tally${my ? ' mine' : ''}" aria-hidden="true"`) : ''}<b class="num">${x.n}표</b></span>`
}
const ballot = (list, o = {}) => {
  const free = o.slots ? Math.max(1, o.slots - list.length) : 0,
    n = o.art && !o.count ? 4 : Math.min(4, list.length + free + (o.art ? 1 : 0))
  const one = (x) => {
    const k = BOOK[x.b],
      hit = o.pick ? o.pick === x.b : !!(o.vote && x.mine)
    const inside = `${o.count ? ballotN(x, !o.pick) : ''}<span class="ballot-on">${cover(x.b, { w: 208, mw: 124, alt: '' })}</span><span class="ballot-t"><span class="t2"><span class="${hit ? 'loop' : ''}">${esc(k.t)}</span></span><span class="meta">${x.s || esc(k.a)}</span>${o.cut ? link('빼기', { next: false, act: o.cut, v: x.b }) : ''}</span>`
    return o.pick
      ? `<button type="button" role="radio" aria-checked="${hit}" class="ballot-b"${on({ act: 'pePickBook', v: x.b })}>${inside}</button>`
      : o.vote
        ? `<button type="button" aria-pressed="${hit}" class="ballot-b"${on({ act: o.vote, v: x.b })}>${inside}</button>`
        : o.open
          ? `<button type="button" class="ballot-b"${on({ act: o.open, v: x.b })}>${inside}</button>`
          : `<div class="ballot-b">${inside}</div>`
  }
  const slot = (_, k) =>
    `<button type="button" class="ballot-b slot"${on({ act: 'layer', v: o.add[2] === 'peBook' ? `peBook+${k}` : o.add[2] })}>${o.count ? '<span class="ballot-n"></span>' : ''}<span class="ballot-on"><span class="cover blank">${i('plus')}</span></span><span class="ballot-t"><span class="t2">${o.add[0]}</span><span class="meta">${o.add[1][k] || o.add[1][0]}</span></span></button>`
  return `<section class="ballot n${n}${o.count ? '' : ' plain'}"${o.pick ? ' role="radiogroup" aria-label="함께 읽을 책"' : ` aria-label="${o.open ? '펼쳐 볼 책' : '후보'}"`}>${list.map(one).join('')}${Array.from({ length: free }, slot).join('')}${o.art ? `<div class="ballot-b art" aria-hidden="true">${o.count ? '<span class="ballot-n"></span>' : ''}<span class="ballot-on"><img src="${ART[o.art]}" alt=""></span></div>` : ''}</section>`
}
