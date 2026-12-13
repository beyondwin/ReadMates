const challenge = '다른 사람의 답을 듣고, 내 첫 생각은 어디서 바뀌었나요?'
const testimony = [
  [
    6,
    '선택을 묻던 자리에서,\n각자의 집을 꺼냈어요.',
    '우리 집이 어땠는지 얘기하고 있는 거죠?',
    '누구처럼 살고 싶은지 고르던 대화가 여기서 멈췄어요. 이어서 유리가 아침 식탁 이야기를 꺼냈습니다. 질문에 담긴 전제를 함께 살핀 덕분에 자기 이야기를 시작할 틈이 생겼어요.',
    '정작 질문을 건넨 사람의 집은 어땠는지 듣지 못했어요. 다음에는 질문 뒤에 내 경험도 한 문장 붙여 보면 어때요?',
  ],
  [
    0,
    '조용하다는 말에\n소리를 입혔어요.',
    '우리 집에서는 수저 내려놓는 소리가 제일 컸거든요.',
    '다들 조용한 집이 좋다고 말할 때 유리 님은 식탁에서 들리던 소리를 들려줬어요. 그 뒤로 같은 침묵도 누군가에게는 불편할 수 있다는 얘기가 나왔어요.',
    '소설에서 떠오른 장면을 함께 짚으면 다른 사람도 그 소리를 상상하기 쉬울 거예요.',
  ],
  [
    2,
    '끝까지 남은 두 답을\n나란히 놓았어요.',
    '우리는 둘 다 엄마를 골랐는데, 이유는 반대네요.',
    '서로 같은 선택을 한 두 사람이 활기와 불안이라는 다른 이유를 이야기한 순간을 잡아냈어요. 단비 님이 되짚은 덕분에 다수결로 끝날 뻔한 대화가 이어졌습니다.',
    '다른 선택을 한 사람 중에 비슷한 이유를 댄 사람이 있었는지도 물어보세요.',
  ],
]
const recordText =
  '이름표를 다시 다는 장면을 돌아보며, 모래 님이 유리 님의 말을 먼저 되짚고 자신의 해석을 덧붙였어요. 서로 다른 두 가지 해석을 한 자리에서 비교할 수 있었습니다.'
const thread =
  () => `<details class="evidence"><summary>${icon('talk')}대화 근거 보기${icon('more')}</summary>
 ${voiced(0, '이름표를 다시 달 때, 나는 그게 다정하다고 생각했어요.', ' · 14분 12초')}
 ${voiced(6, '유리 님은 다정하다고 했죠. 저는 이름표를 꼭 다시 달아야 하나 싶었거든요.', ' · 14분 38초')}</details>`
const letterTop = (i) =>
  `<div class="postmark"><div><h1>AI 피드백</h1><small>${13 - i}번째 모임 &nbsp; / &nbsp; ${dates[i]} &nbsp; · &nbsp; ${books[i].title}</small><p>${icon('lock')}읽는사이 정식 멤버 전용</p></div>${art(12)}</div>`
const nextQuestion = () => `<section class="afterword"><h2>${challenge}</h2>
 ${btn('carry', icon(state.carried ? 'bookmark' : 'ribbon') + (state.carried ? '이번 모임에서 빼기' : '이번 모임에 담기'), 'write')}${state.carried ? arrow('current', '준비 화면에서 보기', 'red') : ''}</section>`
function feedback(i) {
  if (i !== 3)
    return quiet(
      16,
      '피드백을 기다리고 있어요.',
      '호스트가 문서를 공유하면 여기서 볼 수 있어요.',
      arrow('detail/' + i, '기록으로', 'write'),
    )
  return `<article class="letter">${letterTop(i)}
 <div class="letterNav"><div>${testimony.map(([n]) => btn('reader:' + n, head(n) + esc(name(n)) + (n === 6 ? ' · 나' : ''))).join('')}</div>${btn('group', '모임 전체' + icon('more'), 'red')}</div>
 <div class="observations" aria-live="polite">${observation(6)}</div>
 ${nextQuestion()}
 <div class="between">${arrow('detail/3', '모순 기록으로', 'back')}${arrow('follow', '피드백 목록')}</div>
 <small>AI 초안을 호스트가 검토한 예시입니다. 대화 해석은 당사자의 기억과 다를 수 있어요.</small></article>`
}
function observation(n) {
  if (n === -1)
    return `<div class="finding"><h2>같은 답 뒤에 다른 이유가 있었어요.</h2>${art(9)}</div><p>엄마와 이모 중 누구의 삶을 고를지 물었을 때 세 명과 두 명으로 갈렸어요. 단비 님은 엄마를 고른 두 사람도 서로 반대되는 이유를 댔다고 짚었어요.</p>
 <details class="evidence"><summary>${icon('talk')}대화 근거 보기${icon('more')}</summary>
 ${voiced(2, testimony.find(([id]) => id === 2)[2], ' · 모임에서 한 말')}
 <small>모임 기록 중에서</small><p>${memories[3]}</p>${arrow('detail/3', '모임 기록 읽기', 'red')}</details><h3>다음엔 이렇게</h3><p>먼저 고른 답을 적어 두고, 한 바퀴 이야기를 나눈 뒤 다시 펼쳐 봐요. 누구의 이야기를 듣고 생각이 달라졌는지도 함께요.</p>`
  const [, title, quote, body, next] = testimony.find((t) => t[0] === n)
  return `<div class="finding"><h2>${title}</h2>${head(n)}</div><p>${body}</p>
 <details class="evidence"><summary>${icon('talk')}대화 근거 보기${icon('more')}</summary>
 ${voiced(n, quote, ' · 모임에서 한 말')}<small>모임 기록 중에서</small><p>${memories[3]}</p></details><h3>한 번 더 생각해 볼 점</h3><p>${next}</p>`
}
function chooseReader(n) {
  for (const el of document.querySelectorAll('.letterNav button'))
    el.setAttribute('aria-pressed', el.dataset.act === (n === -1 ? 'group' : 'reader:' + n))
  $('.observations').innerHTML = observation(n)
}
function follow() {
  return narrow(
    '나의 AI 피드백',
    sub('읽을 수 있는 문서') +
      (state.report ? row('report', books[0].title, '13회') : '') +
      row('feedback', '모순', '10회') +
      row('growth', '대화의 변화', '9회 → 10회') +
      row('print', '피드백 인쇄', '10회') +
      `<p class="hint">정식 멤버가 함께 읽는 문서입니다. 내 이름을 고르면 내 발언에 대한 피드백부터 볼 수 있어요.</p>` +
      arrow('me', '내 공간으로', 'back'),
  )
}
function report() {
  return state.report
    ? `<article class="letter">${letterTop(0)}<div class="observations"><div class="finding"><h2>${esc(state.name)} 님의 대화</h2>${head(6)}</div><p>${esc(state.report)}</p>${thread()}</div><small>호스트가 검토한 AI 피드백 예시입니다.</small>${arrow('current', '이번 모임', 'red')}</article>`
    : quiet(
        12,
        '모임이 끝나면 만나요.',
        '호스트가 AI 피드백을 검토하고 공유하면 정식 멤버가 읽을 수 있어요.',
        arrow('feedback', '《모순》 피드백 읽기', 'write') + arrow('current', '이번 모임으로'),
      )
}
function reviewDesk() {
  const value = state.preview || state.report
  return narrow(
    'AI 피드백 검토',
    sub('물고기는 존재하지 않는다', '13회') +
      (state.report
        ? `<p class="prose">정식 멤버에게 공유한 문서예요.</p>${arrow('report', '멤버 화면 보기', 'write')}`
        : `<p class="hint">모임 후 검토 예시입니다. 초안은 호스트만 볼 수 있어요.</p>${thread()}
 ${value ? `<form id="draftReview"><label for="comment">${esc(state.name)} 님의 피드백</label><textarea id="comment" maxlength="600" required name="value">${esc(value)}</textarea><label><input type="checkbox" required> 대화 근거와 이름, 공개 범위를 확인했어요.</label><button disabled class="write">멤버 공유 검토</button></form>` : btn('generate', icon('letter') + '예시 초안 만들기', 'write')}`) +
      `<div class="between">${arrow('closing', '마감 검토로', 'back')}</div>`,
    '읽는사이 · 호스트',
  )
}
function startLine() {
  popup(
    '나의 한줄평',
    `<form data-key="line"><label for="one">${bookNow().title}</label><textarea id="one" name="value" rows="3" required placeholder="책을 덮고 남은 한 문장은요?">${esc(state.line)}</textarea><div class="between"><small>저장하면 참여자가 함께 읽어요. 모임 기록이 공개되면 게스트 앱이나 공개 사이트에도 이름과 글이 실릴 수 있어요.</small><output>${Array.from(state.line).length} / 500</output></div><button class="write">한줄평 저장</button></form>`,
    'oneLine',
  )
  $('#one').focus()
}
function newPassage(i) {
  const entry = state.passages[i]
  popup(
    '내 밑줄',
    `<form id="excerpt" data-slot="${entry ? i : -1}"><label>책 쪽수 <input type="number" name="leaf" min="1" max="300" required value="${entry?.page || ''}"></label><label>문장 또는 메모<textarea name="value" required maxlength="220" placeholder="기억해 두고 싶은 대목">${esc(entry?.text || '')}</textarea></label><small>나만 볼 수 있어요.</small><button class="write">밑줄 저장</button></form>`,
  )
}
function transfer(entry) {
  const prefix = entry.page + '쪽, “' + entry.text + '”\n'
  const text = $('#question textarea')
  if (text) {
    if ((prefix + text.value).length > 300)
      return popup('300자를 넘어요.', '질문을 조금 줄이고 다시 가져와 주세요.')
    text.value = prefix + text.value
    $('#question input').value = entry.page
    text.dispatchEvent(new Event('input', { bubbles: true }))
    dialog.close()
    text.focus()
  } else {
    if (state.mine.length >= 5) return act('mine')
    if (state.questionDraft)
      return popup(
        '임시 저장한 질문이 있어요.',
        '이어서 쓴 뒤 내 밑줄을 가져올 수 있어요.' + writeButton(),
      )
    writing()
    draft = prefix
    state.questionDraft = { text: prefix, page: entry.page }
  }
}
