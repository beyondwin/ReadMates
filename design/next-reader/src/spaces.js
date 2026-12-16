const nightLines = [
  '닫힌 문을 두 번 생각했다.',
  '그 집의 크리스마스가 궁금하다.',
  '눈이 녹은 뒤에도 남을 발자국.',
  '자꾸만 그 길을 따라가게 된다.',
  '한 번 더 문을 두드리는 사람.',
  '못 본 척하는 데도 품이 든다.',
]
function sitting(isNight, compact = false) {
  const data = isNight ? evening : sample
  const to = isNight ? 'night/home' : 'home'
  const subtitle = isNight ? '12.23 수 · 저녁 8시' : '12.16 수 · 저녁 8시'
  return `<a href="#${to}" class="sitting" ${compact && night === isNight ? 'aria-current="true"' : ''}>
 ${cover(isNight ? books.length - 1 : 0)}<div><small>${isNight ? '멤버' : '호스트'}${compact && night === isNight ? ' · 보는 중' : ''}</small>
 <strong>${isNight ? '밤의 문장' : '읽는사이'}</strong>
 <p>${books[isNight ? books.length - 1 : 0].title}</p>
 <small>${subtitle} · ${data.rsvp || '응답 전'}</small></div>${icon(compact && night === isNight ? 'tick' : 'next')}</a>`
}
function switcher() {
  return `<article class="sittings"><div class="mast">${kicker('모래의 독서모임', '내 클럽', '12월에 두 모임이 있어요.')}${art(7)}</div>
 <div class="sessions">${sitting(false)}${sitting(true)}</div>
 <div class="slips">${row('waiting', '느린 산책', '승인 대기')}${row('suspended', '한밤의 낭독', '활동 정지')}</div>
 <div class="between">${arrow('public', '다른 클럽 둘러보기', 'red')}${btn('logout', '로그아웃')}</div></article>`
}
function quickSwitch() {
  popup(
    '내 클럽',
    sitting(false, true) + sitting(true, true) + arrow('switcher', '모든 클럽 보기', 'red'),
    'quickList',
  )
}
const nightUnavailable = () =>
  quiet(
    16,
    '여기서는 열 수 없어요.',
    '밤의 문장에서는 멤버로 참여하고 있어요.',
    arrow('home', '모임으로', 'write') + arrow('switcher', '내 클럽 보기'),
  )
const nightViews = {
  night: home,
  home,
  current,
  board,
  write: editor,
  passages,
  lines: chorus,
  settings: personal.settings,
  alerts: personal.alerts,
  portrait: portraitPage,
  archive: () =>
    quiet(
      16,
      '첫 기록을 기다려요.',
      '첫 모임이 끝나면 이곳에 함께 읽은 책이 쌓여요.',
      arrow('current', '첫 모임 준비하기', 'write') + arrow('notes', '클럽 노트'),
    ),
  notes: () =>
    narrow(
      '클럽 노트',
      sub('수요일 밤의 약속') +
        '<p class="prose">책에서 한 문장씩 골라 와요. 어느 대목인지 말하지 않고 먼저 읽어 봅니다.</p>' +
        arrow('current', '이번 모임'),
    ),
  report: () =>
    quiet(
      12,
      '첫 모임을 마친 뒤에',
      '호스트가 공유한 피드백을 여기서 읽을 수 있어요.',
      arrow('current', '이번 모임', 'write'),
    ),
  reviews: () =>
    narrow(
      '서평',
      sub(bookNow().title) +
        (state.review ? voiced(6, state.review) : '<p class="prose">아직 서평이 없어요.</p>') +
        btn('review', state.review ? '서평 수정' : '서평 쓰기', 'write'),
    ),
  inbox: () =>
    narrow(
      '받은 알림',
      sub('이번 주', arrow('alerts', '알림 설정', 'red')) +
        row('current', '첫 모임이 열렸어요.', '12월 10일'),
    ),
  me: () =>
    narrow(
      esc(state.name),
      sub('첫 모임', arrow('settings', '계정 설정', 'red')) +
        row('mine', '내 기록') +
        row('passages', '내 밑줄', state.passages.length + '개') +
        row('inbox', '받은 알림') +
        row('switcher', '내 클럽', clubName()) +
        btn('logout', '로그아웃', 'signOut'),
    ),
  mine: () =>
    narrow(
      '내 기록',
      sub('첫 모임', writeButton()) +
        questionRows(true) +
        actionRow('line', state.line ? esc(state.line) : '한줄평 쓰기') +
        row('reviews', '서평') +
        row('passages', '내 밑줄'),
    ),
}
const openClubs = [
  [
    'wave',
    '읽는사이',
    '온라인 · 격주 수요일',
    '저녁 8시, 각자 준비한 질문으로 두 시간 동안 한 권을 함께 읽어요.',
    18,
  ],
  [
    'forest',
    '숲의 책장',
    '온라인 · 격주 토요일',
    '아침에 눈을 뜨면 시 한 편을 읽어요. 각자의 창밖에서 들리는 소리도 함께요.',
    13,
  ],
]
// Map red ink (red minus green) to the invitation color, keeping soft edges while correcting the slightly translucent book fill.
const publicInk = `<svg aria-hidden="true" style="position:absolute;width:0;height:0"><defs>
  <filter id="public-ink" color-interpolation-filters="sRGB" x="0" y="0" width="100%" height="100%">
    <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  1.5 -1.5 0 0 -0.14" result="redMask"/>
    <feFlood style="flood-color:var(--red)"/>
    <feComposite in2="redMask" operator="in"/>
    <feComposite in2="SourceGraphic" operator="atop"/>
    <feComponentTransfer><feFuncA type="linear" slope="1.025"/></feComponentTransfer>
  </filter>
</defs></svg>`
function invitationGuide() {
  dialog.className = 'invitationGuide'
  dialog.innerHTML = `<h2 id="caption" tabindex="-1" autofocus>받은 메시지에서 초대 링크를 열어 주세요.</h2>
    <p>링크를 열면 초대한 클럽을 확인하고 참여를 신청할 수 있어요.</p>
    <div>${link('login', '기존 멤버 로그인')}${btn('close', '닫기')}</div>`
  dialog.showModal()
}
function directory() {
  return `<article class="directory">${publicInk}<div class="publicHeading"><div><h1>같은 책,<br><span>다른 질문.${brush}</span></h1><p>한 권을 읽고, 서로의 질문으로 만나요.</p><div class="publicActions">${link('invite', icon('letter') + '받은 초대장 열기', 'write')}</div></div><div class="ensemble" role="img" aria-label="펼친 책에서 뛰어오른 물고기를 발견한 세 독자"></div></div>
 <h2 class="browseTitle">클럽 둘러보기</h2>
 <div class="publicPair">${
   openClubs
     .filter(([to]) => {
       const club = ops.clubs[to === 'wave' ? 0 : 2]
       return club.listed && club.status === '운영 중'
     })
     .map(([to, name, when, desc, artId]) =>
       link(
         to,
         art(artId) + `<div><small>${when}</small><h2>${name}${icon('next')}</h2><p>${desc}</p></div>`,
       ),
     )
     .join('') || '<p class="prose">지금 소개할 클럽이 없어요.</p>'
 }</div>
 <small class="entryPolicy">초대받은 분은 초대장에서 참여를 신청할 수 있어요.</small></article>`
}
function forest() {
  return split(
    art(13),
    kicker(openClubs[1][2], '숲의 책장', openClubs[1][3]) +
      sub('지난 낭독회') +
      '<p class="prose">시의 첫 줄을 읽고 마이크를 십 초씩 열었다. 한 사람의 아침에는 새가 울었고 다른 사람의 아침에는 건널목 소리가 났다.</p>',
    'welcome',
  )
}
function roomRow() {
  return (
    `<div class="roomRow">${icon('video')}<div><b>화상 모임</b><small>참여자 동의 후 AI 피드백용 음성 기록</small></div>` +
    (state.room ? btn('joinRoom', '입장 안내' + icon('next'), 'red') : '<small>링크 준비 중</small>') +
    '</div>'
  )
}
function handleSpaces(k, arg, n) {
  switch (k) {
    case 'listing':
      popup('클럽 소개 공개', '<p class="prose">읽는사이 · 각자 준비한 질문으로 한 권을 함께 읽어요.</p><p>클럽 주소와 초대 방식, 기록 공개 범위는 그대로예요.</p>' +
        btn('confirmListing',ops.clubs[0].listed ? '공개 동의 철회' : '목록 공개에 동의','write') + btn('close','취소'))
      break
    case 'confirmListing':
      ops.clubs[0].listed = !ops.clubs[0].listed
      logChange(ops.clubs[0].listed ? '목록 공개에 동의' : '공개 동의 철회','읽는사이','호스트')
      break
    case 'toggleRoom':
      state.room = !state.room
      render()
      note(state.room ? '예시 링크를 연결했어요.' : '예시 링크를 해제했어요.')
      break
    case 'joinRoom':
      popup(
        '화상 모임 입장',
        art(18) +
          '<h3>읽는사이 · 13번째 모임</h3><p class="meetingInfo">' +
          meeting.date +
          ' · ' +
          meeting.time +
          '</p><p>AI 피드백을 위해 참여자 동의 후 음성을 기록해요.</p><small>시안에서는 실제 회의에 연결되지 않아요.</small>' +
          btn('close', '확인', 'write'),
        'joinDialog',
      )
      break
    case 'openNext':
      popup(
        '다음 모임을 열까요?',
        '<p>' +
          esc(state.next.title) +
          '</p>' +
          btn('confirmNext', '시안에서 모집 시작', 'write') +
          btn('close', '취소', 'abort'),
      )
      break
    case 'confirmNext':
      if (state.closed && state.next) state.next.open = true
      dialog.close()
      render()
      break
    case 'readGuest':
      popup(books[0].title, '<p class="prose">' + esc(state.publication.text) + '</p>')
      break
    case 'changeSite':
      if (state.publication) {
        const takingDown = state.publication.site
        popup(takingDown ? '사이트에서 이 기록을 내릴까요?' : '사이트에 이 기록을 게시할까요?',
          '<p>게스트 앱에서는 계속 읽을 수 있습니다. 알림은 보내지 않습니다.</p><p class="prose">' +
          esc(state.publication.text) + '</p>' + btn('applySite', '새 버전으로 반영', 'write') + btn('close', '취소', 'abort'))
      }
      break
    case 'applySite':
      if (state.publication && dialog.open) state.publication.site = !state.publication.site
      dialog.close()
      render()
      break
    case 'publishNow': {
      const f = $('#publishForm')
      if (state.closed && !state.publication && f?.elements.guest.checked)
        state.publication = {
          text: state.manuscript,
          guest: f.elements.guest.checked,
          site: f.elements.site.checked,
        }
      dialog.close()
      render()
      break
    }
    case 'switch':
      quickSwitch()
      break
    case 'avatar':
      state.face = n
      render()
      document.querySelector('[data-act="avatar:' + n + '"]').focus({ preventScroll: true })
      note('초상을 바꿨어요.')
      break
    case 'vote':
      state.vote = state.vote === n ? -1 : n
      render()
      document.querySelector('[data-act="vote:' + n + '"]').focus({ preventScroll: true })
      break
    case 'suggest':
      popup(
        '다음 책 추천',
        '<form id="candidate"><label>책 제목<input name="value" maxlength="45" required></label><button class="write">후보에 추가</button></form>',
      )
      break
    case 'reviewQuotes':
    case 'askQuestion':
    case 'closeQuestion': {
      const panel = $('.growthPanel')
      panel.innerHTML = growthPanel(k)
      const target = panel.querySelector('section, [data-act="reviewQuotes"]')
      target.focus({ preventScroll: true })
      const bounds = target.getBoundingClientRect()
      if (bounds.top < 80 || bounds.bottom > innerHeight - 80)
        target.scrollIntoView({ block: 'start' })
      break
    }
    case 'reflect':
      popup(
        '나만의 회고',
        `<form data-key="reflection"><label>다른 사람의 이야기를 듣고 무엇이 바뀌었나요?<textarea required name="value" maxlength="500">${esc(state.reflection)}</textarea></label><small>내 공간에만 남아요.</small><button class="write">회고 저장</button></form>`,
      )
      break
    case 'printPage':
      window.print()
      break
    case 'recover':
      popup(
        '계정 복구 안내',
        '<p>가입한 계정으로 재설정 안내를 받는 단계예요. 시안에서는 메일을 발송하지 않아요.</p>' +
          arrow('login', '로그인으로', 'write'),
      )
      break
    default:
      return false
  }
  return true
}
function portraitPage() {
  return narrow(
    '내 초상',
    sub('모임에서 보이는 얼굴') +
      `<div class="portraits">${readerPortraits.map(({cell: n, label}) => `<button data-act="avatar:${n}" aria-pressed="${state.face === n}">${art(n)}${label}${state.face === n ? icon('tick') : ''}</button>`).join('')}</div>` +
      arrow('me', '내 공간으로', 'red'),
  )
}
function poll() {
  return narrow(
    '다음 책 고르기',
    sub('12월 30일에 읽을 책', btn('suggest', icon('plus') + '추천', 'red')) +
      '<p class="hint">한 권을 골라 주세요. 같은 책을 누르면 투표가 취소돼요.</p>' +
      state.candidates
        .map((name, i) => {
          const voted = state.vote === i,
            count = ([2, 3, 1][i] || 0) + Number(voted)
          return `<button class="row ballot" aria-pressed="${voted}" data-act="vote:${i}" style="--votes:${(count / 7) * 100}%"><b>${esc(name)}</b><span>${voted ? '내 선택 · ' : ''}${count}표</span></button>`
        })
        .join('') +
      arrow('archive', '모임 기록', 'back'),
  )
}
function yearbook() {
  return `<article class="sittings annual"><div class="mast">${kicker('읽는사이 · 2026년', '함께 읽은 6권', '완독 5권 · 질문 12개 · 밑줄 ' + state.passages.length + '개')}${art(16)}</div>
 ${historyBooks
   .map((_, i) => historyBooks.length - i)
   .map((i) =>
     link(
       'detail/' + i,
       `<small>${dates[i]}</small>${cover(i)}<div><b>${books[i].title}</b><p>${oldLines[i]}</p></div>${icon('next')}`,
       'yearLine',
     ),
   )
   .join('')}
 <div class="between">${arrow('growth', '대화의 변화', 'red')}${arrow('poll', '다음 책 고르기')}</div></article>`
}
const growthQuotes = [
  [4, oldQuestions[4]],
  [3, testimony[0][2]],
]
function growthPanel(action) {
  const quotes = growthQuotes.map(([i, text]) =>
    `<figure><figcaption>${13 - i}회 · ${books[i].title}</figcaption><blockquote>${esc(text)}</blockquote></figure>`
  ).join('')
  if (action === 'askQuestion')
    return `<section class="growthResult" aria-label="두 발언으로 만든 AI 질문" tabindex="-1">
      <div class="finding"><h2>내가 바라는 아침</h2>${art(14)}</div>
      <p>시간을 마음대로 쓸 수 있는 아침이라면, 어릴 적 우리 집에서 하던 일 중 무엇을 다시 해 보고 싶을까요?</p>
      <small>AI가 아래 두 구절을 읽고 만든 질문의 예시예요.</small>${quotes}
      <div class="growthActions">${btn('closeQuestion', 'AI 질문 닫기', 'red')}
      <small>질문은 저장되지 않아요. 회차를 바꾸거나 화면을 나가면 사라져요.</small></div>
    </section>`
  const feedback = `<div class="finding"><h2>두 모임에서 받은 피드백</h2>${art(14)}</div>
    <p><b>9회</b> 돈이 충분하다면 어떤 아침을 보내고 싶은지 물었어요. 그 질문에 각자가 바라는 하루를 얘기하기 시작했어요.</p>
    <p><b>10회</b> 소설 속 두 가족을 보면서 각자가 자란 집의 아침을 떠올리게 했어요.</p>`
  if (action !== 'reviewQuotes')
    return feedback + btn('reviewQuotes', 'AI로 두 발언 살펴보기' + icon('next'), 'red')
  return feedback + `<section class="growthReview" aria-label="AI에 보낼 두 발언" tabindex="-1">
    <h3>AI에 보낼 두 발언</h3>${quotes}
    <p>서버의 로컬 AI가 두 발언만 읽고 회고를 위한 질문 하나를 만들어요. 인용문 속 이름도 그대로 보내요.</p>
    <small>나만의 회고는 보내지 않아요. 질문은 저장하거나 다른 사람과 공유하지 않아요.</small>
    <div class="growthActions">${btn('askQuestion', '두 발언만 보내고 질문 받기', 'write')}${btn('closeQuestion', '취소', 'red')}</div>
  </section>`
}
function growth() {
  return `<article class="letter">${kicker('나의 AI 피드백 · 두 모임의 대화', '대화의 변화')}
 <div class="observations"><div class="growthPanel">${growthPanel()}</div>
 <small>회차를 열어 원문과 비교해 보세요.</small>
 ${growthQuotes
   .map(
     ([i, text]) =>
       `<details class="evidence"><summary>${13 - i}회 · ${books[i].title}${icon('more')}</summary>${voiced(6, text, ' · 모임에서 한 말')}${arrow('detail/' + i, '그날의 기록', 'red')}</details>`,
   )
   .join('')}
 ${sub('나만의 회고', btn('reflect', state.reflection ? '수정' : '회고 쓰기', 'red'))}<p>${esc(state.reflection || '두 모임 사이에 내가 다르게 생각하게 된 것은 뭘까요?')}</p></div>
 ${arrow('feedback', '10회 피드백', 'back')}</article>`
}
function printSheet() {
  return `<article class="letter printSheet">${letterTop(3)}<div class="observations">${observation(-1)}${observation(6)}</div>${btn('printPage', '인쇄하기', 'write')}</article>`
}
const moreViews = {
  switcher,
  public: directory,
  forest,
  year: yearbook,
  growth,
  poll,
  portrait: portraitPage,
  print: printSheet,
  waiting: () =>
    quiet(
      7,
      '느린 산책',
      '가입을 신청했어요. 호스트가 승인하면 참여할 수 있어요.',
      arrow('switcher', '내 클럽', 'write'),
    ),
  suspended: () =>
    quiet(
      16,
      '한밤의 낭독',
      '활동이 정지됐어요. 자세한 내용은 클럽 호스트에게 문의해 주세요.',
      arrow('switcher', '내 클럽', 'write'),
    ),
  unjoined: () =>
    quiet(
      10,
      '아직 가입한 클럽이 없어요.',
      '받은 초대장이 있다면 해당 링크를 다시 열어 주세요.',
      arrow('public', '클럽 둘러보기', 'write'),
    ),
  recovery: () =>
    quiet(
      12,
      '계정을 찾고 있나요?',
      '가입할 때 사용한 이메일로 비밀번호 재설정 안내를 받을 수 있어요.',
      btn('recover', '복구 안내 보기', 'write') + arrow('login', '로그인으로'),
    ),
  authError: () =>
    quiet(
      10,
      '로그인을 마치지 못했어요.',
      '초대장을 통해 들어왔다면 다시 같은 초대장을 열어 주세요.',
      arrow('login', '다시 로그인', 'write') + arrow('public', '공개 메인'),
    ),
}
function hostDraft() {
  const next = state.next || {}
  return narrow(
    '14번째 모임',
    sub(next.open ? '모집 중' : '다음 회차 초안') +
      `<form class="entryForm" id="newSession"><p class="hint">온라인 · 격주 수요일 20:00–22:00</p><label>함께 읽을 책<input required maxlength="60" name="value" value="${esc(next.title || '')}" placeholder="책 제목"></label>
 <label>모임 날짜<input required name="date" type="date" min="2026-12-17" value="${next.date || meeting.next}"></label>
 <label>장소<input name="place" required maxlength="45" value="${esc(next.place || state.place)}"></label>
 <button class="write">${next.open ? '변경 사항 저장' : '초안 저장'}</button></form>` +
      arrow('sessions', '회차 관리', 'back'),
    '읽는사이 · 호스트',
  )
}
function newSessionRow() {
  const s = state.next
  return s
    ? row('create', esc(s.title), s.open ? '모집 중' : '초안') +
        `<small>${s.date} · ${esc(s.place)}</small>` +
        (!s.open
          ? state.closed
            ? btn('openNext', '14회 모집 시작', 'red')
            : row('closing', '13회 마감 후 모집 가능')
          : '')
    : arrow('create', '다음 모임 만들기', 'red')
}
function publicationDesk() {
  const doc = state.publication
  const text =
    '우리는 물고기를 분류하는 이야기에서 출발해 서로에게 붙인 이름이 언제 뒤집혔는지 이야기했습니다.'
  return narrow(
    '공개 기록 검토',
    sub('13회 · ' + books[0].title) +
      (doc
        ? `<p class="prose">${esc(doc.text)}</p><p>게스트 열람 허용 · ${doc.site ? '공개 사이트 게시' : '공개 사이트 숨김'}</p>
          ${doc.site ? row('dispatch', '공개 기록 확인') : ''}
          ${row('guest', '게스트 화면 확인')}${btn('changeSite', doc.site ? '사이트에서 내리기' : '사이트에 게시하기', 'write')}`
        : `<form id="publishForm" class="entryForm"><label>공개용 원고<textarea name="value" required maxlength="500">${esc(state.manuscript || text)}</textarea></label>
 <small>작성자 이름과 인용문을 확인하세요. 피드백 문서는 공개 대상에서 제외됩니다.</small>
 <label><input type="checkbox" name="guest" required>게스트 앱에서 열람 허용 (필수)</label><label><input type="checkbox" name="site">공개 사이트에 게시</label>
 ${state.closed ? '<button class="write">게시 전 미리보기</button>' : row('closing', '먼저 모임을 마감하세요')}</form>`) +
      arrow('closing', '마감으로', 'back'),
    '읽는사이 · 호스트',
  )
}
function publicEdition() {
  return state.publication?.site
    ? narrow(
        books[0].title,
        '<p class="prose">' + esc(state.publication.text) + '</p>' + arrow('records', '공개 기록으로'),
        '읽는사이 · 13번째 모임',
      )
    : quiet(
        16,
        '아직 공개되지 않았어요.',
        '게시한 기록만 읽을 수 있어요.',
        arrow('records', '공개 기록 보기', 'write'),
      )
}
Object.assign(moreViews, { create: hostDraft, publish: publicationDesk, dispatch: publicEdition })
function submitExtra(f) {
  if (!['newSession', 'candidate', 'editClub', 'publishForm'].includes(f.id)) return false
  const input = f.elements.value,
    value = input.value.trim()
  function invalid(message) {
    input.setCustomValidity(message)
    input.reportValidity()
    return true
  }
  if (!value) return invalid('내용을 입력해 주세요.')
  if (f.id === 'candidate') {
    if (state.candidates.includes(value)) return invalid('이미 추천한 책이에요.')
    state.candidates.push(value)
    dialog.close()
    render()
    note('후보에 추가했어요.')
  } else if (f.id === 'newSession') {
    if (!f.elements.place.value.trim()) {
      f.elements.place.setCustomValidity('장소를 입력해 주세요.')
      f.elements.place.reportValidity()
      return true
    }
    state.next = {
      open: !!state.next?.open,
      title: value,
      date: f.elements.date.value,
      place: f.elements.place.value.trim(),
    }
    go('sessions')
  } else if (f.id === 'editClub') {
    const adding = f.dataset.mode === 'add'
    if (!available(f.dataset.mode)) return true
    if (ops.clubs.some((c, i) => c.name === value && (adding || i !== number - 1)))
      return invalid('이미 등록된 이름이에요.')
    if (adding) {
      ops.clubs.push({ name: value, status: '설정 필요', setup: 'missing', members: 0, failed: 0, ai: 0 })
      ops.query = ''
      ops.filter = '전체'
    } else ops.clubs[number - 1].name = value
    logChange(deskActions[f.dataset.mode][0], value)
  } else if (state.closed && !state.publication) {
    const guest = f.elements.guest.checked,
      site = f.elements.site.checked
    state.manuscript = value
    if (!guest) {
      note('게스트 앱에서 열람을 허용한 뒤 게시할 수 있습니다.')
      return true
    }
    popup(
      '이 원고를 게시할까요?',
      `<small>게스트 앱 허용 · ${site ? '공개 사이트 게시' : '공개 사이트 숨김'}</small><p class="prose">${esc(value)}</p><p>게스트 열람을 유지하면서 사이트에서만 내릴 수 있습니다. 알림은 별도로 보냅니다.</p>` +
        btn('publishNow', '시안에서 게시', 'write') +
        btn('close', '돌아가기', 'abort'),
    )
  }
  return true
}
