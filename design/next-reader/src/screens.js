const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const art = (n) =>
  `<span class="portrait ${n === 18 ? 'online' : n >= 12 ? 'extra' : n >= 6 ? 'scene' : ''}" aria-hidden="true" style="--x:${(n % 3) * 50}%;--y:${n % 6 > 2 ? 100 : 0}%"></span>`
const head = (n) => art(n === 6 ? state.face : readerPortraits[n % readerPortraits.length].cell)
const logo = `<span class="brand" role="img" aria-label="ReadMates">${smile}${wordmark}</span>`
function scoped(to) {
  return night && Object.hasOwn(pagesByGroup.멤버, to.split('/')[0]) ? 'night/' + to : to
}
const link = (to, txt, cls = '') => `<a href="#${scoped(to)}" class="${cls}">${txt}</a>`
const btn = (action, txt, cls = '', label = '') =>
  `<button type="button" data-act="${action}" class="${cls}" ${label ? 'aria-label="' + esc(label) + '"' : ''}>${txt}</button>`
const arrow = (to, txt, cls = '') => link(to, txt + icon('next'), cls)
const cover = (i) => `<img class="cover" alt="${books[i].title} 표지" src="${books[i].cover}">`
const category = (p) => Object.keys(pagesByGroup).find((k) => pagesByGroup[k][p])
const header = () => {
  const area = night ? '멤버' : category(page),
    admin = area === '플랫폼 관리',
    host = area === '호스트',
    external = area === '공개 · 초대',
    design = area === '디자인',
    chooser = area === '내 클럽'
  const tab =
    {
      night: 'home',
      club: 'clubs',
      create: 'sessions',
      publish: 'closing',
      year: 'me',
      growth: 'me',
      portrait: 'me',
      poll: 'archive',
      print: 'archive',
      lines: 'home',
      passages: 'current',
      report: 'current',
      follow: 'me',
      list: 'archive',
      betweenMeetings: 'home', feedbackList:'archive', myQuestions:'archive', myReviews:'archive',
      document: 'closing',
      round: 'host',
      board: 'home',
      write: 'home',
      reviews: 'current',

      detail: 'archive',
      feedback: 'archive',
      settings: 'me',
      alerts: 'me',
      inbox: 'me',
      invitations: 'members',
      edit: 'sessions',
      send: 'host',
      mine: 'me',
    }[page] || page
  const nav = host
    ? { host: '모임 운영', sessions: '회차', members: '멤버', closing: '마감·기록' }
    : design
      ? { index: '전체 시안', guide: '디자인', home: '멤버 홈' }
      : external || chooser || admin
        ? null
        : memberNav
  const member = nav === memberNav
  const mobile = host || (member && !['write', 'timeout'].includes(page))
  const tabs = host ? ['calendar', 'pen', 'people', 'book'] : ['talk', 'book', 'pen', 'library', 'person']
  const backTo = {
    wave: 'public',
    forest: 'public',
    records: 'wave',
    record: 'records',
    guest: 'wave',
    guestCurrent: 'guest',
    guestSpace: 'guest',
    guestFeedback: 'guest',
    guestRecord: 'guest',
    viewer: 'pending',
    dispatch: 'records',
  }[page]
  const homeKey = admin
    ? 'admin'
    : host
      ? 'host'
      : external
        ? 'public'
        : design
          ? 'index'
          : chooser
            ? 'switcher'
            : 'home'
  const start = backTo
    ? link(
        backTo,
        icon('previous') +
          { guest: '둘러보기', public: '클럽 둘러보기', wave: '읽는사이', records: '공개 기록', pending: '승인 상태' }[
            backTo
          ],
        'returnLink',
      )
    : link(homeKey, logo)
  const navigation = nav
    ? `<nav class="${mobile ? 'memberTabs' : ''}" aria-label="주 메뉴">${Object.entries(nav)
        .map(
          ([key, title], i) =>
            `<a href="#${scoped(key)}" ${key === tab ? 'aria-current="page"' : ''}>${mobile ? icon(tabs[i]) : ''}${title}${key === tab ? brush : ''}</a>`,
        )
        .join('')}</nav>`
    : ''
  const tools = []
  if (external) {
    if (page === 'living') tools.push(link('records', '공개 기록 보기'))
    else if (['viewer', 'pending'].includes(page)) tools.push(btn('logout', '로그아웃'))
    else if (page !== 'login' && page !== 'recovery' && page !== 'authError')
      tools.push(link('login', '로그인'))
  }
  if ((member || host) && !night)
    tools.push(link(host ? 'home' : 'host', icon(host ? 'book' : 'calendar') +
      '<span class="sr">' + (host ? '멤버 공간' : '모임 운영') + '</span>', 'workspaceSwap'))
  if (member) {
    tools.push(
      link(
        'inbox',
        icon('bell') + '<span class="sr">알림</span>',
        state.unread ? 'dot notify' : 'notify',
      ),
    )
  }
  if (member || host)
    tools.push(btn('switch', head(6) + '<span class="clubLabel">' + clubName() + '</span>' + icon('more'), 'quickClub', '클럽 전환 · ' + clubName()))
  if (admin)
    tools.push(
      `<span class="opsRole">${roleText[ops.role]}${ops.role === 'SUPPORT' ? ' · 조회 전용' : ''}</span>`,
    )
  if (admin || host || design)
    tools.push(
      btn(
        'menu',
        `<span>${design ? '시안 보기' : '운영 메뉴'}</span>` + icon('menu'),
        'menu',
        design ? '시안 보기' : '운영 메뉴',
      ),
    )
  return `<header>${start}${navigation}<div class="tools">${tools.join('')}</div></header>`
}
const rsvpOptions = ['참석', '아직 미정', '불참']
const rsvp = () => btn('rsvp', '<span>' + (state.rsvp || '참석 의사') + '</span>' + icon('more'), 'red')
const when = () =>
  `<div class="when"><strong>${night ? '12월 23일 (수) 저녁 8시' : meeting.date + ' 저녁 8시'}</strong><span>${night ? esc(state.place) : meeting.cadence}</span></div>`
const writeButton = () =>
  btn(
    state.mine.length >= 5 ? 'mine' : 'write',
    icon('pen') +
      (state.mine.length >= 5
        ? '내 질문 관리'
        : state.questionDraft
          ? '이어서 쓰기'
          : !night && state.mine.length === 1
            ? '두 번째 질문'
            : '질문 쓰기'),
    'write',
  )
function prepLabel() {
  const n = state.mine.length
  if (night) return n ? '내 질문 ' + n + '개' : '내 질문 준비'
  return n >= 2 ? '질문 준비 완료 · ' + n + '개' : '내 질문 ' + n + ' / 2개'
}
function prepButton() {
  return btn(
    'prep',
    (state.mine.length >= (night ? 1 : 2) ? icon('tick') : icon('bookmark')) +
      prepLabel() +
      icon('more'),
    'prepButton',
  )
}
const end = () =>
  `<footer><div class="flex">${when()}${rsvp()}</div><div class="writeGroup">${prepButton()}${writeButton()}</div></footer>`
function home() {
  const qs = questions(),
    q = qs[slot]
  if (!q)
    return `<div class="quiet">${art(10)}<h1>어디서 읽기를 멈췄나요?</h1><p>《${bookNow().title}》의 첫 질문을 기다려요.</p></div>${end()}`
  const group = [...new Set(qs.map((item) => item.i))],
    count = qs.filter((item) => item.i === q.i).length
  const splitAt = q.text.indexOf(' ', Math.floor(q.text.length * 0.32))
  const personal =
    q.text.length < 32 && splitAt > 0 && splitAt < q.text.length * 0.7
      ? '<span>' + esc(q.text.slice(0, splitAt)) + brush + '</span><br>' + esc(q.text.slice(splitAt + 1))
      : esc(q.text)
  const words = q.parts ? `<span>${q.parts[0]}${brush}</span><br>${q.parts[1]}` : personal
  return `<div class="talk">${bookHeading()}
 <div class="stage">${btn('prev', icon('previous'), '', '이전 질문')}
 <div aria-live="polite" class="words ${q.text.length > 65 ? 'long' : q.text.length > 30 ? 'mid' : ''}">${words}</div>${btn('next', icon('next'), '', '다음 질문')}</div>
 <div class="who">${btn('prev', icon('previous'), 'stepQuestion', '이전 질문')}${btn('questions', `${esc(name(q.i))}의 질문${q.page ? ' &nbsp;·&nbsp; ' + q.page + '쪽' : ''}${count > 1 ? ' &nbsp; ' + (q.j + 1) + '/' + count : ''}` + icon('more'))}${btn('next', icon('next'), 'stepQuestion', '다음 질문')}</div>
 <div class="lineup ${group.length > 6 ? 'many' : ''}">${group.map((n) => `<button aria-pressed="${q.i === n}" data-act="face:${n}" aria-label="${esc(name(n))}의 질문">${rays}${head(n)}<b>${esc(name(n))}</b></button>`).join('')}</div></div>${end()}`
}
function questionRows(onlyMine = false) {
  return (
    questions()
      .map((q, j) =>
        onlyMine && q.i !== 6
          ? ''
          : `<div class="questionRow">${btn('pick:' + j, head(q.i) + `<span><small>${esc(name(q.i))} ${q.page ? ' · ' + q.page + '쪽' : ''}</small>${esc(q.text)}</span>`)}${q.i === 6 ? btn('edit:' + q.j, icon('pen'), 'flat', '내 질문 수정') : ''}</div>`,
      )
      .join('') || '<p class="pad">아직 질문이 없어요.</p>'
  )
}
const row = (to, label, val = '', symbol = 'next') =>
  link(to, `<b>${label}</b><span>${val}</span>${icon(symbol)}`, 'row')
const actionRow = (action, label, val = '', symbol = 'pen') =>
  btn(action, `<b>${label}</b><span>${val}</span>${icon(symbol)}`, 'row')
const kicker = (small, title, txt = '') =>
  `<div class="heading"><p class="red">${small}</p><h1>${title}</h1>${txt ? '<p>' + txt + '</p>' : ''}</div>`
const split = (left, right, cls = '') =>
  `<div class="split ${cls}"><section>${left}</section><article>${right}</article></div>`
const sub = (title, cta = '') => `<div class="sub"><h2>${title}</h2>${cta}</div>`
function board() {
  return split(
    kicker(night ? '첫 모임' : '13번째 모임', '모임 질문', bookNow().title) + art(10) + writeButton(),
    sub(questions().length + '개의 질문', arrow('home', '한 명씩 읽기', 'red')) + questionRows(),
    'board',
  )
}
function editor() {
  const editing = editIndex >= 0,
    q = state.mine[editIndex],
    full = !editing && state.mine.length >= 5
  const tmp = editing ? q : state.questionDraft
  const value = draft || tmp?.text || ''
  return `<article class="desk compose"><div class="between"><div><h1>${bookNow().title}</h1><small>${night ? '첫 모임 · 12월 22일' : '13회 · 12월 15일'} 밤 10시 마감</small></div>${art(10)}</div>${
    full
      ? sub('내 질문 5개') + questionRows(true)
      : `<form id="question">${sub(editing ? '질문 고치기' : '질문 쓰기', btn('cancel', icon('close'), 'flat', '닫기'))}
 <label class="sr" for="text">모임에 남길 질문</label><textarea required id="text" name="text" maxlength="300" placeholder="함께 이야기하고 싶은 대목은요?">${esc(value)}</textarea>
 <div class="between"><label>책 쪽수 <input name="page" type="number" min="1" max="300" value="${tmp?.page || ''}" placeholder="선택"></label><output>${value.length} / 300</output></div>
 ${editing ? '' : btn('bring', icon('underline') + '내 밑줄에서 가져오기', 'red')}
 <p class="hint">${clubName()} 멤버에게 보입니다. ${night ? '질문은 5개까지 남길 수 있어요.' : '두 가지 이상 준비해 주세요. 최대 5개까지 쓸 수 있어요.'}</p>
 <div class="between">${editing ? btn('delete', '질문 삭제', 'red') : btn('hold', '임시 저장')}<button class="write">${icon('tick')}${editing ? '수정하기' : '질문 남기기'}</button></div>${editing ? '' : '<small class="draftNotice">이 탭을 열어 두면 작성 중인 질문을 이어 쓸 수 있어요.</small>'}<p class="error" role="alert"></p></form>`
  }</article>`
}

function shelf(publicOnly = false) {
  const ids = historyBooks.map((_, i) => i + 1)
  return `<div class="collection"><div class="mast">${kicker('읽는사이 &nbsp; / &nbsp; 2026', publicOnly ? '공개 기록' : '모임 기록', publicOnly ? '모임에서 공개한 글만 모았습니다.' : arrow('notes', '클럽 노트'))}${art(7)}</div>
 ${publicOnly && state.publication?.site ? row('dispatch', books[0].title, '13회') : ''}<div class="shelf">${ids.map((i) => link((publicOnly ? 'record' : 'detail') + '/' + i, `<div class="book" style="--turn:${[-3, 3, -4, 2, -2, 3][i - 1]}deg">${cover(i)}</div><small>${13 - i}회 &nbsp; / &nbsp; ${dates[i]}</small><h2>${books[i].title}</h2><p>${books[i].author}</p>`)).join('')}</div></div>`
}
function detail(pub = false, guest = false) {
  const i = guest ? 3 : number,
    b = books[i]
  return split(
    cover(i) +
      kicker(
        13 - i + '번째 모임 &nbsp; / &nbsp; ' + dates[i],
        b.title,
        b.author + ' &nbsp; · &nbsp; ' + b.publisher,
      ),
    `${arrow(guest ? 'guest' : pub ? 'records' : 'archive', pub ? '공개 기록' : '모임 기록', 'back')}<h2 class="lead">${notes[i]}</h2><p class="prose">${memories[i]}</p>
 ${pub ? '' : sub('그날의 질문') + `<div class="quote">${head(i)}<div><small>${name(i)}</small>${oldQuestions[i]}</div></div>`}
 ${!pub && i === 3 ? `<details class="furtherQuestions"><summary>다른 질문 2개</summary>
 <div class="quote">${head(0)}<div><small>${name(0)}</small>안진진이 처음으로 엄마의 삶을 이해한 순간은 언제였을까요?</div></div>
 <div class="quote">${head(2)}<div><small>${name(2)}</small>두 사람이 서로의 하루를 바꿔 산다면 어떤 장면이 가장 낯설까요?</div></div></details>` : ''}
 ${guest ? actionRow('guestLock', '피드백 보기', '정식 멤버 전용', 'lock') :
 sub(pub ? '공개 한줄평' : '나의 한줄평') + `<p class="prose">${pub ? publicLines[i] : oldLines[i]}</p>`}
 ${pub || guest ? '' : i === 3 ? row('feedback/3', '피드백 보기', '정식 멤버 전용') : '<p class="hint">이 회차에는 피드백 문서가 없어요.</p>'}
 ${guest ? arrow('guest', '다른 모임 기록 보기', 'red nextRecord') : arrow((pub ? 'record/' : 'detail/') + ((i % historyBooks.length) + 1), '다음 기록', 'red nextRecord')}`,
    'detail',
  )
}
const narrow = (title, body, tag = clubName()) =>
  `<article class="narrow">${kicker(tag, title)}${body}</article>`
const quiet = (n, title, text, cta = '') =>
  `<div class="quiet">${art(n)}<h1>${title}</h1><p>${text}</p>${cta}</div>`
const notebook = () =>
  narrow(
    '내 기록',
    sub('이번 모임', writeButton()) +
      questionRows(true) +
      [state.line, state.review]
        .map((v, i) => (v ? actionRow(i ? 'review' : 'line', esc(v), i ? '서평' : '한줄평') : ''))
        .join('') +
      sub('지난 한줄평') +
      oldLines
        .slice(1)
        .map((v, i) => row('detail/' + (i + 1), v, books[i + 1].title))
        .join(''),
  )
const reviews = () =>
  narrow(
    '서평',
    sub('물고기는 존재하지 않는다', btn('review', state.review ? '서평 수정' : '서평 쓰기', 'red')) +
      (state.review
        ? `<div class="quote">${head(6)}<div><small>${esc(state.name)}</small>${esc(state.review)}</div></div>`
        : '') +
      `<div class="quote">${head(0)}<div><small>유리</small>이름표를 떼고 나서</div></div><p class="prose">어릴 때 외운 물고기 이름을 종이에 쭉 적었다. 빙어, 송사리, 고등어. 모르는 이름은 저절로 빈칸이 됐다. 조던을 따라 읽다가 문득, 이 빈칸에 들어갈 이름을 나는 누구에게서 배웠을까 궁금해졌다.</p>`,
  )
const toggle = (text, i) =>
  btn(
    'toggle:' + i,
    `${text}<span class="switch">${state.alerts[i] ? '켬' : '끔'}</span>`,
    'row toggle',
  ).replace('<button', '<button aria-pressed="' + state.alerts[i] + '"')
const personal = {
  mine: notebook,
  reviews,
  inbox: () =>
    narrow(
      '받은 알림',
      sub('최근 소식', arrow('alerts', '알림 설정', 'red')) +
        row('current', '15일 화요일 밤 10시까지 질문을 남겨 주세요.', '오늘') +
        row('detail/1', '《채식주의자》 모임 기록이 열렸어요.', '10월 30일') +
        row('feedback', '《모순》 AI 피드백이 도착했어요.', '8월 21일'),
    ),
  alerts: () =>
    narrow(
      '알림 설정',
      sub('앱에서 받을 소식') +
        ['새 모임 안내', '질문 마감 전날', '모임 기록 공개', '피드백 도착'].map(toggle).join('') +
        arrow('inbox', '받은 알림으로', 'red'),
    ),
  settings: () =>
    narrow(
      '계정 설정',
      sub('내 프로필') +
        actionRow('name', '클럽에서 쓸 이름', esc(state.name)) +
        row('portrait', '내 초상') +
        row('switcher', '내 클럽', clubName()) +
        row('alerts', '알림 설정') +
        btn('logout', '로그아웃', 'red'),
    ),
  notes: () =>
    narrow(
      '클럽 노트',
      sub('함께 정한 것들') +
        `<h2>격주 수요일, 저녁 8시부터 10시까지</h2><p class="prose">각자 질문을 두 개 이상 준비해요. 화요일 밤 10시까지 남기면 다른 분들도 미리 읽어 올 수 있어요.</p><h2>화상 모임에 들어오면</h2><p class="prose">서로의 질문을 한 개씩 골라 이야기해요. AI 피드백을 위해 음성을 기록하기 전에 호스트가 동의를 확인해요.</p>` +
        arrow('archive', '모임 기록', 'red'),
    ),
  feedback: () => feedback(number),
}
function frontDoor() {
  return split(
    art(18),
    kicker(
      meeting.cadence + ' · ' + meeting.time,
      '읽는사이',
      '함께 읽고 각자의 언어로 남기는 독서모임',
    ) +
      '<p class="aboutSai">두 주에 한 번, 화면 너머로 만나요. 각자 질문 두 개를 준비하고 같은 책을 어디서 다르게 읽었는지 이야기해요.</p>' +
      arrow('records', '지난 이야기 읽기', 'write') +
      arrow('guest', '게스트로 둘러보기'),
    'welcome',
  )
}
const entry = {
  wave: frontDoor,
  records: () => shelf(true),
  living: () => `<article class="livingSpread">
    <div><h1>책 사이에<br><span>사람이</span> 남습니다</h1>
    <p>서로 다른 문장이 한 권의 기억이 됩니다</p>${art(10)}</div>
    <section>${historyBooks.slice(1).map((book, index) => link('record/' + (index + 2), esc(book.title), 'livingSpine')).join('')}
    ${link('record/1', `<span><b>12</b>2026<br>10<strong>${esc(books[1].title)}</strong>${art(7)}</span>
    <div><b>“</b><h2>${oldLines[1]}</h2><small>— ${people[0]}</small>${head(0)}<strong>기록 펼치기 ${icon('next')}</strong></div>`, 'spreadBook')}
    </section>
    <aside>${head(0)}<div><b>${people[0]}</b><p>${oldLines[1]}</p></div></aside>
    ${sub('다음 책은 함께 읽어요.')}${arrow('guest','둘러보기','write')} ${arrow('login','멤버로 시작')}
    ${row('records','우리의 책장','공개 기록 보기')}</article>`,
  record: () => detail(true),
  invite: () =>
    state.active
      ? quiet(
          18,
          '읽는사이에 초대합니다.',
          '격주 수요일 저녁 8시부터 10시까지 온라인으로 만나요.',
          arrow('login/2', '초대장으로 참여하기', 'write') + arrow('wave', '모임 소개 보기'),
        )
      : entry.invalid(),
  login: () =>
    number === 2
      ? state.active
        ? quiet(
            18,
            '읽는사이 참여 신청',
            '호스트가 승인하면 질문을 남기고 화상 모임에 참여할 수 있어요.',
            arrow('pending', '여울 계정으로 신청하기', 'write') + link('invite', '초대장으로 돌아가기'),
          )
        : entry.invalid()
      : quiet(
          6,
          '다시 만나 반가워요.',
          '모래 님의 계정으로 두 클럽을 확인하세요.',
          arrow('switcher', '내 클럽 열기', 'write') +
            arrow('invite', '받은 초대장 보기') +
            link('recovery', '계정 복구') +
            link('guest', '게스트로 둘러보기'),
        ),
  invalid: () =>
    quiet(
      10,
      '이 초대는 끝났어요.',
      '호스트에게 새 초대장을 요청해 주세요.',
      arrow('wave', '클럽 소개로', 'write'),
    ),
  pending: () =>
    state.accepted
      ? quiet(
          9,
          '참여가 승인됐어요.',
          '수요일까지 질문 두 개를 준비해 주세요. 모래 님의 멤버 화면에서 미리 볼 수 있어요.',
          arrow('current', '멤버 시안 열기', 'write'),
        )
      : quiet(
          7,
          '승인을 기다리고 있어요.',
          '호스트가 확인하는 동안 모임을 둘러볼 수 있어요.',
          arrow('viewer', '승인 전 둘러보기', 'write'),
        ),
  guest: () => browse('게스트'),
  guestCurrent: () => `<article class="prep gathering guestMeeting">
    <div class="occasion"><div><h1>물고기는<br>존재하지 않는다</h1><p>룰루 밀러 · 곰출판</p></div>${art(8)}
    <div class="datebox"><div><small>읽는사이 &nbsp; · &nbsp; 13번째 모임 · 게스트</small>
    <div class="when"><strong>${meeting.date} · ${meeting.time}</strong></div></div>
    <div class="attendance"><b>5명 참석</b>${[0,1,2,3,4].map(head).join('')}</div></div></div>
    <p>멤버가 되면 모임에 참석하고 질문을 남길 수 있어요.</p>
    <div class="spread"><section>${sub('모임 질문','1개')}<b>${head(2)} ${people[2]}</b><p>${prompts[2].join(' ')}</p></section>
    <section>${sub('서평','1편')}<b>${head(0)} ${people[0]}</b><p>이름표가 떨어진 물고기보다 그걸 다시 붙이던 사람이 더 오래 생각났어요.</p></section></div>
    ${arrow('guest','둘러보기','red')}</article>`,
  guestRecord: () => detail(false, true),
  guestSpace: () => guestAccess(false),
  guestFeedback: () => guestAccess(true),
  viewer: () => browse('승인 대기'),
}
function guestAccess(feedback) {
  const title = feedback ? '모임 피드백' : '내 공간'
  const message = feedback
    ? '피드백 문서는 정식 멤버에게만 열립니다.'
    : '멤버로 시작하면 내가 참석한 모임, 질문과 서평, 알림 설정을 이곳에서 이어볼 수 있어요.'
  return `<article class="narrow readingIndex guestAccess">
    <div class="between">${kicker('게스트 미리보기', title)}${art(feedback ? 12 : 13)}</div>
    <p>${message}</p>
    ${arrow('login', '멤버로 시작', 'write')}
    ${feedback ? row('guest', '모임 기록 보기', '') : ''}
  </article>`
}
function browse(role) {
  return split(
    art(8),
    kicker(role + ' &nbsp; / &nbsp; 읽는사이', '물고기는<br>존재하지 않는다', '룰루 밀러 · 곰출판') +
      '<p>멤버가 되면 모임에 참석하고 질문을 남길 수 있어요.</p>' +
      sub('둘러볼 수 있는 기록') +
      (state.publication?.guest ? btn('readGuest', books[0].title, 'row') : '') +
      row('record/1', '채식주의자', '공개') +
      row('guestRecord', '모순', '게스트 열람 허용') +
      btn('peek', '편안함의 습격 ' + icon('book'), 'red') +
      arrow(
        role === '게스트' ? 'invite' : 'pending',
        role === '게스트' ? '초대장 보기' : '승인 상태',
        'write',
      ) + (role === '게스트' ? link('guestCurrent','이번 모임 질문') : ''),
    'browse',
  )
}
const hostPages = {
  host: () =>
    split(
      art(18) + kicker('읽는사이 &nbsp; / &nbsp; 호스트', '13번째 모임', '물고기는 존재하지 않는다'),
      sub('온라인 · 격주 수요일', arrow('edit', '모임 수정', 'red')) +
        '<p class="meetingInfo">' +
        meeting.date +
        ' · ' +
        meeting.time +
        '</p>' +
        roomRow() +
        `<div class="hostAttendance">${attendanceCount()} · ${questions().length}개 질문</div>` +
        sub('모임 전', arrow('invitations', '초대장 관리', 'red')) +
        row('members', '멤버 관리', state.accepted ? '승인 대기 없음' : '1명 승인 대기') +
        row('send', '모임 공지', state.sent ? '발송 완료' : '작성하기') +
        sub('진행과 마감') +
        row('round', '질문으로 진행하기', roundSummary() + ' 확인') +
        row(
          'document',
          'AI 피드백',
          state.report ? '멤버 공유 중' : state.preview ? '검토 중' : '초안 준비',
        ) +
        row(
          'closing',
          '마감과 공개',
          state.publication ? '게시 완료' : state.closed ? '비공개 마감' : '검토하기',
        ) +
        row('sessions', '다음 회차', state.next ? esc(state.next.title) : '준비하기') +
        sub('클럽 소개 공개', btn('listing', ops.clubs[0].listed ? '목록에서 내리기' : '소개 미리 보기', 'red')) +
        arrow('home', '멤버로 보기', 'red'),
      'prep',
    ),
  sessions: () =>
    narrow(
      '회차 관리',
      sub('다음 회차') +
        newSessionRow() +
        sub('2026년') +
        [books[0], ...historyBooks]
          .map((b, i) => row(i ? 'detail/' + i : 'edit', b.title, dates[i]))
          .join(''),
      '호스트',
    ),
  edit: () =>
    narrow(
      '모임 편집',
      sub(bookNow().title) +
        '<p class="meetingInfo">' +
        meeting.cadence +
        ' · ' +
        meeting.time +
        '</p>' +
        actionRow('toggleRoom', '멤버용 화상 모임 링크', state.room ? '연결됨' : '미등록') +
        row('host', '운영으로 돌아가기'),
      '호스트',
    ),
  members: () =>
    narrow(
      '멤버 관리',
      sub('승인 대기', arrow('invitations', '초대장 관리', 'red')) +
        (state.accepted
          ? '<p class="prose">여울 님이 합류했어요.</p>'
          : actionRow('accept', '여울', '승인하기', 'tick')) +
        sub('멤버') +
        [...people, state.name, ...(state.accepted ? ['여울'] : [])]
          .map((v, i) => `<div class="member">${head(i)}${esc(v)}</div>`)
          .join('') +
        row('host', '모임 운영으로'),
      '호스트',
    ),
  invitations: () =>
    narrow(
      '초대장',
      sub('읽는사이') +
        row('invite', '초대장 미리보기', state.active ? '사용 중' : '만료') +
        btn('inviteStatus', state.active ? '초대 중지' : '초대 재개', 'red'),
      '호스트',
    ),
  send: () =>
    narrow(
      '모임 공지',
      sub('클럽 멤버에게만 발송') +
        `<p class="prose">12월 16일 수요일 저녁 8시, 온라인에서 《물고기는 존재하지 않는다》로 만나요. 화요일 밤 10시까지 질문을 두 개 이상 남겨 주세요.</p><p class="prose">${state.room ? '이번 모임 화면에서 화상 모임에 입장할 수 있어요.' : '입장 방법은 따로 알려 드릴게요.'} AI 피드백을 위한 음성 기록은 참여자 동의를 받은 뒤 시작해요.</p>` +
        (state.sent ? '<p>시안에서 발송 처리했습니다.</p>' : btn('send', '발송 확인', 'write')) +
        row('host', '모임 운영으로'),
      '호스트',
    ),
  closing: () =>
    narrow(
      '마감과 공개',
      sub('13번째 모임') +
        row('document', 'AI 피드백 검토', state.report ? '멤버 공유 중' : '호스트 초안') +
        '<p class="prose">마감만 하면 기록은 비공개로 남아요. 게시할 때는 게스트 열람과 사이트 공개를 각각 선택하세요.</p>' +
        (state.closed ? '<p>시안에서 마감 처리했습니다.</p>' : btn('finish', '비공개로 마감', 'write')) +
        row('publish', '공개 원고 검토', state.publication ? '게시 완료' : '미게시'),
      '호스트',
    ),
  document: reviewDesk,
}
const problems = {
  offline: ['연결이 끊겼어요.', '연결을 확인한 뒤 다시 불러오세요.'],
  forbidden: ['멤버에게만 열려 있어요.', '참여 승인이 필요합니다.'],
  missing: ['이 페이지를 찾지 못했어요.', '주소를 다시 확인해 주세요.'],
  loading: ['질문을 모으고 있어요.', '잠시만 기다려 주세요.'],
}
function guide() {
  return `<div class="collection"><div class="mast">${kicker('ReadMates &nbsp; / &nbsp; B', '다음 사람', '얼굴을 눌러 질문을 읽어요.')}${art(6)}</div><div class="catalog kit"><section>${sub('책장을 펼친 미소')}${logo}<p>펼친 책의 두 쪽을 눈으로, 접힌 모서리를 말풍선으로 그렸다.</p><div class="palette"><b>#C32E16</b><b>#211D15</b><b>#FFF4D8</b></div></section>
 <section>${sub('글자와 표시')}<h2>함께 읽는 사람들</h2><p>Pretendard Variable &nbsp; 540 / 650 / 765</p><div class="glyphs">${Object.keys(ink).concat('previous', 'external').map(icon).join('')}</div></section>
 <section>${sub('참여와 응답')}${writeButton()}${rsvp()}${toggle('질문 마감 전날', 1)}</section>
 <section>${sub('독자 초상', arrow('portrait', '초상 선택'))}<div class="glyphs faces">${readerPortraits.map(({cell}) => art(cell)).join('')}</div>${sub('문서 삽화')}<div class="glyphs faces">${[0, 1, 2, 3, 4, 5, 6].map(head).join('')}</div><div class="glyphs faces nightSet">${[0, 1, 2, 3, 4, 5].map(art).join('')}</div></section>
 <section>${sub('삽화')}<div class="ensemble" aria-hidden="true"></div><div class="glyphs faces">${[6, 7, 8, 9, 10, 12, 13, 14, 15, 16, 17, 18].map(art).join('')}</div></section><section>${sub('입력과 상태')}${actionRow('progress', '읽은 분량', state.progress + '%')}${row('empty', '첫 질문 전')}${row('many', '일곱 명의 질문')}${row('timeout', '저장 오류')}</section><section>${sub('클럽 선택')}${sitting(false, true)}<p>책 표지 옆에 클럽명과 역할, 일정과 내 응답을 묶는다.</p></section><section>${sub('운영 장부')}${entryLine('health', '09:18', '공지', '읽는사이', '실패', true)}<p>상태는 글자로 쓰고 확인이 필요한 항목에만 붉은색을 쓴다.</p></section><section>${sub('크기와 간격')}<p>기본 제목 28~64px · 줄 높이 1.18</p><p>기본 목록 행 56~60px · 섹션 간격 28~40px</p></section></div></div>`
}
