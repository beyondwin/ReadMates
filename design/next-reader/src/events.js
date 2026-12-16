const views = {
  ...Object.fromEntries(Object.keys(manual).map(k => [k, () => chapter(k)])),
  home,
  empty: home,
  many: home,
  current,
  board,
  write: editor,
  timeout: editor,
  round: facilitate,
  archive: library,
  list: bookList,
  betweenMeetings,
  feedbackList: () => readingIndex('feedbackList'),
  myQuestions: () => readingIndex('myQuestions'),
  myReviews: () => readingIndex('myReviews'),
  lines: chorus,
  passages,
  follow,
  report,
  detail,
  me: profile,
  index: gallery,
  guide,
  ...personal,
  ...entry,
  ...hostPages,
  ...moreViews,
}
function render() {
  const v = night ? nightViews[page] || nightUnavailable : views[page],
    problem = problems[page]
  const body = v
    ? v()
    : problem
      ? quiet(
          10,
          ...problem,
          page === 'loading'
            ? '<progress aria-label="불러오는 중"></progress>'
            : page === 'forbidden'
              ? arrow('pending', '승인 상태', 'write')
              : arrow('home', page === 'offline' ? '다시 불러오기' : '모임으로', 'write'),
        )
      : adminPanel()
  document.title = titles[page] + ' · ReadMates'
  main.className = ['empty', 'many', 'home', 'night'].includes(page) ? 'table' : 'inside'
  document.body.classList.toggle('evening', night)
  document.documentElement.classList.toggle('operations', category(page) === '플랫폼 관리')
  renderBar()
  main.innerHTML = (page === 'index' || Object.hasOwn(manual, page) ? reviewHeader() : header()) + body
  if (!night && page === 'feedback' && number === 3) chooseReader(6)
  if (failed && $('.error'))
    $('.error').textContent = '저장하지 못했어요. 작성한 내용은 그대로예요. 다시 시도해 주세요.'
}
let timer
function load() {
  clearTimeout(timer)
  if (dialog.open) dialog.close()
  const segments = location.hash.slice(1).split('/')
  const useNight = segments[0] === 'night'
  if (useNight) segments.shift()
  let [key, n] = segments
  const form = $('#question')
  if (form && editIndex < 0 && page === 'write' && !form.dataset.submitted) {
    const text = form.elements.text.value
    state.questionDraft = text.trim() ? { text, page: form.elements.page.value } : null
  }
  if (useNight !== night) {
    state.slot = slot
    night = useNight
    state = night ? evening : sample
    scenario = 'home'
    slot = state.slot ?? 2
    speaker = questions()[slot]?.i ?? 2
    savedReturn = 'home'
    editIndex = -1
    draft = ''
    returning = false
  }
  key = key || (useNight ? 'night' : 'index')
  page = Object.hasOwn(titles, key) ? key : 'missing'
  number = Number(n) || (page === 'feedback' ? 3 : 1)
  if (
    !Number.isInteger(number) ||
    number < 1 ||
    number > (page === 'club' ? ops.clubs.length : historyBooks.length)
  )
    page = 'missing'
  if (night && !Object.hasOwn(nightViews, page)) page = 'forbidden'
  if (page === 'empty' || page === 'many') scenarioFor(page)
  else if (scenario !== 'home' && !returning && ['home', 'index', 'timeout', 'guide'].includes(page))
    scenarioFor('home')
  returning = false
  if (page === 'detail') state.book = number
  if (page === 'inbox') state.unread = false
  if (page === 'timeout' && state.mine.length >= 5) {
    editIndex = 0
    failed = true
    draft = state.mine[0].text
    savedReturn = 'home'
  } else if (page === 'timeout') {
    failed = true
    draft = '물고기가 아니라면 우리는 뭐라고 불러야 할까요?'
    editIndex = -1
    savedReturn = 'home'
  } else failed = false
  if (page !== 'write' && page !== 'timeout') {
    draft = ''
    editIndex = -1
  }
  if (page === 'loading') timer = setTimeout(() => go('home'), 2000)
  if (['admin', 'jobs'].includes(page) && n && [1, 2, 3].includes(number))
    ops.role = ['OWNER', 'OPERATOR', 'SUPPORT'][number - 1]
  render()
  main.focus({ preventScroll: true })
  scrollTo(0, 0)
  if (!night && page === 'public' && number === 2) invitationGuide()
  if (!night && page === 'current' && number === 2) startLine()
  if (!night && page === 'home' && number === 2) quickSwitch()
  if (!night && page === 'home' && number === 3) act('prep')
  if (page === 'support' && number === 2) act('ops:grant')
  if (page === 'club' && segments[2] === 'visibility') act('ops:unlist')
  if (!night && page === 'feedback' && number === 3 && segments[2] === 'group') {
    chooseReader(-1)
    $('.observations details').open = true
  }
}
let returning = false
function go(k) {
  k = scoped(k)
  if (location.hash === '#' + k) load()
  else location.hash = k
}
function pick(index) {
  const qs = questions()
  if (!qs.length) return
  slot = (index + qs.length) % qs.length
  speaker = qs[slot].i
  if (dialog.open) dialog.close()
  if (main.className === 'table' && $('.words')) {
    const focused = document.activeElement?.dataset.act
    const temp = document.createElement('div')
    temp.innerHTML = home()
    for (const selector of ['.words', '.who', '.lineup'])
      $(selector).replaceWith(temp.querySelector(selector))
    if (focused)
      Array.from(document.querySelectorAll('[data-act="' + focused + '"]'))
        .find((el) => el.offsetWidth)
        ?.focus({ preventScroll: true })
  } else {
    returning = true
    go('home')
  }
}
function popup(title, body, cls = '') {
  dialog.className = cls
  dialog.innerHTML = `<div class="top"><h2 id="caption">${title}</h2>${btn('close', icon('close'), 'flat', '닫기')}</div>${body}`
  if (!dialog.open) dialog.showModal()
  dialog.scrollTop = 0
}
function menu() {
  const categoryName = category(page)
  const host = categoryName === '호스트'
  const admin = categoryName === '플랫폼 관리'
  if (!host && !admin && categoryName !== '디자인') return
  const links = host
    ? {
        host: '모임 운영',
        sessions: '회차 관리',
        members: '멤버 관리',
        invitations: '초대장',
        send: '모임 공지',
        round: '모임 진행',
        document: 'AI 피드백 검토',
        closing: '마감과 공개',
      }
    : admin
      ? Object.fromEntries(Object.entries(adminNav).map(([key, [label]]) => [key, label]))
      : pagesByGroup.디자인
  popup(
    host ? clubName() + ' 운영' : categoryName,
    `<div class="navigation">${Object.entries(links)
      .map(([key, title]) =>
        link(key, title + icon(key === page ? 'tick' : 'next'), key === page ? 'red' : ''),
      )
      .join('')}</div>${host ? '<hr>' + arrow('home', '멤버로 보기', 'red') : ''}`,
    'drawer',
  )
}
function writing(j = -1) {
  editIndex = j
  draft = ''
  savedReturn = page === 'guide' || page === 'night' ? 'home' : page
  if (dialog.open) dialog.close()
  go('write')
}
function note(text) {
  $('#toast').textContent = text
  clearTimeout(note.timer)
  note.timer = setTimeout(() => ($('#toast').textContent = ''), 2100)
}
const fieldNames = { line: '한줄평', review: '서평', name: '이름', place: '장소', progress: '읽은 분량' }
function field(k) {
  const label = fieldNames[k]
  const control =
    k === 'progress'
      ? `<output>${state[k]}%</output><input type="range" name="value" value="${state[k]}" min="0" max="100">`
      : ['name', 'place'].includes(k)
        ? `<input required name="value" maxlength="${k === 'name' ? 8 : 30}" value="${esc(state[k])}">`
        : `<textarea required maxlength="${k === 'line' ? 500 : 2000}" name="value">${esc(state[k])}</textarea>`
  popup(
    label,
    `<form data-key="${k}"><label>${k === 'progress' ? '나와 호스트가 확인합니다.' : k === 'review' ? '게스트도 읽을 수 있어요.' : label}${control}</label><button class="write">저장하기</button></form>`,
  )
}
const confirms = {
  release: ['정식 멤버에게 공유할까요?', '시안에서 공유'],
  delete: ['이 질문을 지울까요?', '질문 삭제'],
  logout: ['시안에서 로그아웃할까요?', '로그아웃'],
  accept: ['여울 님의 참여를 승인할까요?', '참여 승인'],
  finish: ['기록을 비공개로 마감할까요?', '마감하기'],
  send: ['멤버에게 공지를 보낼까요?', '시안에서 발송'],
  inviteStatus: ['초대장 상태를 바꿀까요?', '상태 변경'],
}
function confirmAction(k) {
  dialog.close()
  if (k === 'release') {
    state.report = state.preview
    render()
    note('시안에서 공유했어요.')
    return
  }
  if (k === 'delete') {
    state.rounds.delete(state.mine[editIndex])
    state.mine.splice(editIndex, 1)
    slot = 0
    speaker = questions()[0]?.i ?? 6
    go('board')
    return
  }
  if (k === 'logout') {
    if ($('#question')) $('#question').dataset.submitted = 'true'
    ops = initialOps()
    Object.assign(sample, init(), { slot: 2, manuscript: '' })
    Object.assign(evening, makeNight(), { slot: 2 })
    night = false
    state = sample
    roundAt = 0
    slot = 2
    speaker = 2
    scenario = 'home'
    go('login')
    return
  }
  if (k === 'inviteStatus') state.active = !state.active
  else state[{ accept: 'accepted', finish: 'closed', send: 'sent' }[k]] = true
  if (k === 'accept') ops.clubs[0].members = 8
  render()
  note('시안에 반영했어요.')
}
function act(value) {
  const [k, arg] = value.split(':'),
    n = Number(arg)
  if (handleSpaces(k, arg, n) || handleDesk(k, arg, n)) return
  if (k === 'line') return startLine()
  if (fieldNames[k]) return field(k)
  if (confirms[k])
    return popup(confirms[k][0], btn('confirm:' + k, confirms[k][1], 'write') + btn('close', '취소'))
  switch (k) {
    case 'roundSelect':
      roundAt = n
      render()
      $('.roundStage').focus()
      return
    case 'discuss':
    case 'later':
    case 'unmark':
      return markRound(k)
    case 'spine':
      state.book = n
      for (const button of document.querySelectorAll('.rack button'))
        button.setAttribute('aria-pressed', button.dataset.act === value)
      $('.chosenBook').innerHTML = info(n)
      return
    case 'find':
      popup(
        '기록 검색',
        '<input type="search" aria-label="기록 검색" placeholder="책, 저자, 질문, 내 한줄평"><div class="hits" aria-live="polite">' +
          results() +
          '</div>',
      )
      return $('dialog input').focus()
    case 'clearSearch':
      $('dialog input').value = ''
      $('.hits').innerHTML = results()
      return $('dialog input').focus()
    case 'generate':
      state.preview = recordText.replace('모래 님', state.name + ' 님')
      render()
      return $('#comment').focus()
    case 'carry':
      state.carried = !state.carried
      $('.afterword').outerHTML = nextQuestion()
      $('[data-act="carry"]').focus({ preventScroll: true })
      return note(state.carried ? '이번 모임에 담았어요.' : '이번 모임에서 뺐어요.')
    case 'reader':
      return chooseReader(n)
    case 'group':
      return chooseReader(-1)
    case 'savePassage':
      return newPassage(n)
    case 'removePassage':
      return popup('밑줄을 삭제할까요?', btn('erase:' + n, '밑줄 삭제', 'write') + btn('close', '취소'))
    case 'erase':
      state.passages.splice(n, 1)
      dialog.close()
      return render()
    case 'bring':
      return popup(
        '내 밑줄',
        state.passages.length
          ? passageRows(true)
          : '아직 남긴 밑줄이 없어요.' + btn('savePassage', '밑줄 남기기', 'write'),
      )
    case 'askFrom':
    case 'insert':
      return transfer(state.passages[n])
    case 'hold': {
      const form = $('#question')
      if (!form.reportValidity()) return
      state.questionDraft = { text: form.elements.text.value, page: form.elements.page.value }
      note('이 탭에 임시 저장했어요.')
      return go(savedReturn)
    }
    case 'confirm':
      return confirmAction(arg)
    case 'close':
      return dialog.close()
    case 'menu':
      return menu()
    case 'pick':
      return pick(n)
    case 'prev':
      return pick(slot - 1)
    case 'next':
      return pick(slot + 1)
    case 'face': {
      const qs = questions()
      return pick(speaker === n && qs[slot + 1]?.i === n ? slot + 1 : qs.findIndex((q) => q.i === n))
    }
    case 'questions':
      return popup(
        '모임 질문 ' + questions().length,
        questionRows() + arrow('board', '전체 화면으로 보기', 'red'),
      )
    case 'prep':
      return popup(
        '내 질문 준비',
        `<p class="prepDeadline">${night ? '12월 22일 (화) 밤 10시' : meeting.deadline}까지</p><p class="prose">${night ? '첫 모임에서 나눌 질문을 남겨 보세요.' : state.mine.length >= 2 ? '두 질문을 모두 준비했어요. 모임 전까지 고칠 수 있어요.' : state.mine.length ? '한 가지 더 궁금한 점은 없나요?' : '한 사람당 질문 두 개를 준비해요. 읽다 멈춘 쪽부터 시작해 보세요.'}</p>${state.mine.length ? questionRows(true) : ''}<div class="prepActions">${state.mine.length < 5 ? writeButton() : ''}${!night && state.mine.length >= 2 ? arrow('lines', '한줄평 보기', 'red') : arrow('passages', '내 밑줄 보기', 'red')}</div>${row('current', '이번 모임', state.progress + '% 읽음')}`,
        'prepSheet',
      )
    case 'mine':
      return popup(
        '내 질문 ' + state.mine.length + ' / 5',
        questionRows(true) + (state.mine.length < 5 ? writeButton() : ''),
      )
    case 'write':
      return writing()
    case 'edit':
      return writing(n)
    case 'cancel':
      return go(savedReturn)
    case 'rsvp':
      return popup(
        '이번 모임에 오시나요?',
        when() +
          rsvpOptions
            .map((v, j) => btn('reply:' + j, v + (v === state.rsvp ? icon('tick') : ''), 'choice'))
            .join(''),
      )
    case 'reply':
      state.rsvp = rsvpOptions[n]
      $('[data-act="rsvp"] span').textContent = state.rsvp
      if ($('.attendance')) {
        $('.attendance b').textContent = attendanceCount()
        $('.attendance .mySeat').hidden = state.rsvp !== '참석'
      }
      dialog.close()
      note('참석 의사을 저장했어요.')
      break
    case 'toggle':
      state.alerts[n] = !state.alerts[n]
      render()
      $('[data-act="' + value + '"]').focus({ preventScroll: true })
      break
    case 'guestLock':
      return popup(
        art(12) + '모임 피드백',
        '<h3>정식 멤버에게 열립니다</h3><p>이미 멤버라면 로그인해 주세요. 처음이라면 클럽에 가입하고 호스트의 승인을 받은 뒤 피드백을 읽을 수 있어요.</p>' +
          arrow('login', '멤버로 시작', 'write'),
        'guestLetter',
      )
    case 'peek':
      return popup(
        '편안함의 습격',
        '<small>게스트 열람 허용 · 11번째 모임</small><p class="prose">' + notes[2] + '</p>',
      )
  }
}
document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-act]')
  if (target) act(target.dataset.act)
  const link = e.target.closest('a')
  if (link?.matches('.quickList .sitting[aria-current]')) {
    e.preventDefault()
    return dialog.close()
  }
  if (link && dialog.open) dialog.close()
  if (link && link.hash === location.hash) load()
})
dialog.addEventListener('click', (e) => {
  const r = dialog.getBoundingClientRect()
  if (
    e.target === dialog &&
    (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
  )
    dialog.close()
})
document.addEventListener('input', (e) => {
  const el = e.target
  el.setCustomValidity('')
  if (el.id === 'clubSearch') return updateClubList()
  if (el.id === 'indexQuery') {
    const rows = [...document.querySelectorAll('.indexItems > a:not(.red)')]
    rows.forEach(item => {item.hidden = !item.textContent.toLowerCase().includes(el.value.toLowerCase().trim())})
    $('#noMatches').hidden = !rows.length || rows.some(item => !item.hidden)
    return
  }
  if (el.type === 'search') $('.hits').innerHTML = results(el.value)
  if (el.id === 'one') {
    const size = Array.from(el.value).length
    $('dialog output').textContent = size > 500 ? (size - 500) + '자 초과' : size + ' / 500'
    el.setCustomValidity(size > 500 ? '500자 이내로 줄여 주세요.' : '')
  }
  if (el.closest('#draftReview')) {
    state.preview = $('#comment').value
    if (el.id === 'comment') $('#draftReview input').checked = false
    $('#draftReview .write').disabled = !$('#draftReview input').checked || !state.preview.trim()
  }
  if (el.name === 'text') {
    draft = el.value
    $('form output').textContent = el.value.length + ' / 300'
  }
  if (el.type === 'range') $('dialog output').textContent = el.value + '%'
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.target,
    control = f.elements.namedItem(f.id === 'question' ? 'text' : 'value')
  if (submitRecovery(f) || submitExtra(f)) return
  if (!control.value.trim()) {
    control.setCustomValidity('내용을 입력해 주세요.')
    control.reportValidity()
    return
  }
  if (f.id === 'draftReview') return act('release')
  if (f.id === 'excerpt') {
    const i = Number(f.dataset.slot)
    const entry = { page: Number(f.elements.leaf.value), text: control.value.trim() }
    if (i < 0) state.passages.unshift(entry)
    else state.passages[i] = entry
    dialog.close()
    if (page === 'write' || page === 'timeout') return act('bring')
    render()
    return note('내 밑줄에 저장했어요.')
  }
  if (f.id === 'question') {
    f.dataset.submitted = 'true'
    if (editIndex < 0 && page === 'write') state.questionDraft = null
    if (editIndex < 0 && state.mine.length >= 5) return
    const q = { text: control.value.trim(), page: Number(f.elements.namedItem('page').value) || null }
    const j = editIndex < 0 ? state.mine.length : editIndex
    state.rounds.delete(state.mine[j])
    state.mine[j] = q
    pick(questions().findIndex((q) => q.j === j))
    note(
      editIndex >= 0
        ? '질문을 고쳤어요.'
        : !night && state.mine.length === 1
          ? '첫 질문을 남겼어요. 하나 더 준비해 주세요.'
          : !night && state.mine.length === 2
            ? '질문 두 개를 모두 준비했어요.'
            : '내 질문을 남겼어요.',
    )
  } else {
    const k = f.dataset.key
    state[k] = k === 'progress' ? Number(control.value) : control.value.trim()
    dialog.close()
    if (k === 'line' && page === 'current') go('lines')
    else render()
    note('저장했어요.')
  }
})
document.addEventListener('keydown', (e) => {
  if (dialog.open) return
  if (!night && page === 'archive' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault()
    const k =
      'spine:' +
      (((state.book + (e.key === 'ArrowRight' ? 0 : historyBooks.length - 2)) % historyBooks.length) + 1)
    act(k)
    document.querySelector('[data-act="' + k + '"]').focus()
    return
  }
  if (main.className !== 'table') return
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
    e.preventDefault()
    pick(slot + (e.key === 'ArrowRight' ? 1 : -1))
  }
})
let point
main.addEventListener(
  'touchstart',
  (e) => {
    point = e.target.closest('.talk') ? e.touches[0] : null
  },
  { passive: true },
)
main.addEventListener('touchend', (e) => {
  if (!point) return
  const t = e.changedTouches[0],
    x = t.clientX - point.clientX
  if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(t.clientY - point.clientY) * 1.3)
    pick(slot + (x < 0 ? 1 : -1))
  point = null
})
window.addEventListener('hashchange', load)
load()
