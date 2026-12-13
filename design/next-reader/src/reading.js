const publicLines = [
  '',
  '누가 말하는지를 따라가다 보니 침묵이 들렸다.',
  '불편함을 고를 수 있는 여유부터 생각했다.',
  '행복을 고르는 일도 연습할 수 있다면.',
  '내가 바라는 부는 달력의 빈칸에 가까웠다.',
  '멀리 돌아와 강가에 앉는 데까지 한 생이 걸렸다.',
  '누구의 말인지 궁금해서 끝까지 따라갔다.',
]
const lines = [
  '이름을 지우고 나니, 처음으로 물고기가 보였다.',
  '과학자의 전기인 줄 알았는데 어느새 내 이야기였다.',
  '응원하던 사람을 의심하게 되기까지 딱 반 권.',
  '질서를 좋아하는 나를 조금 경계하기로 했다.',
  '오늘은 어항 앞에서 조금 더 오래 서 있었다.',
  '마지막 장을 덮자마자 첫 장의 질문이 달라졌다.',
]
const bookHeading = () =>
  `<div class="nowReading"><h1>${link('current', bookNow().title)}</h1>${switchTalk()}</div>`
const switchTalk = () =>
  `<div class="switchTalk">${['모임 질문', '한줄평'].map((v, i) => link(i ? 'lines' : 'home', v + (i === (page === 'lines' ? 1 : 0) ? brush : ''), i === (page === 'lines' ? 1 : 0) ? 'active' : '').replace('class="active"', 'class="active" aria-current="page"')).join('')}</div>`
const lineButton = () => btn('line', icon('pen') + (state.line ? '한줄평 수정' : '한줄평 쓰기'), 'write')
const voiced = (i, text, extra = '') =>
  `<div class="voiced">${head(i)}<div><small>${esc(name(i))}${extra}</small>${esc(text)}</div></div>`
function chorus() {
  return `<article class="chorus">${bookHeading()}<div class="chorusTitle">${art(17)}<div><h2>모두의 한줄평</h2><small>${night ? '첫 모임' : '13번째 모임'} &nbsp; / &nbsp; 참여자에게 공개</small></div>${lineButton()}</div>
 <div class="voices">${(state.line ? [6, 0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4, 5]).map((i) => voiced(i, i === 6 ? state.line : night ? nightLines[i] : lines[i], i === 6 ? ' · 나' : '')).join('')}</div>
 <div class="between">${arrow('reviews', '긴 서평 읽기')}${arrow('current', '이번 모임')}</div></article>`
}
const attendanceCount = () => (state.rsvp === '참석' ? 6 : 5) + '명 참석'
function current() {
  return `<article class="prep gathering">
 <div class="occasion"><div><h1>${night ? '이처럼<br>사소한 것들' : '물고기는<br>존재하지 않는다'}</h1><p>${bookNow().author} &nbsp; · &nbsp; ${bookNow().publisher}</p></div>${art(night ? 7 : 8)}
 <div class="datebox"><div><small>${clubName()} &nbsp; · &nbsp; ${night ? '첫 모임' : '13번째 모임'}</small>${when()}</div><div class="attendance"><b>${attendanceCount()}</b>${[0, 1, 2, 3, 4].map(head).join('')}<span class="mySeat" ${state.rsvp === '참석' ? '' : 'hidden'}>${head(6)}</span></div>${rsvp()}</div></div>
 ${night ? '' : roomRow()}
 ${state.carried ? `<div class="carry">${icon('bookmark')}<span>《모순》에서 가져온 질문<br><b>${challenge}</b></span>${arrow('feedback', '피드백')}</div>` : ''}
 <div class="spread"><section>${sub('읽는 중', btn('progress', state.progress + '% 읽음 ' + icon('pen'), 'red'))}
 <div class="progress"><i style="width:${state.progress}%"></i></div>
 ${actionRow('prep', '내 질문', night ? state.mine.length + '개' : state.mine.length >= 2 ? '준비 완료 · ' + state.mine.length + '개' : state.mine.length + ' / 2개', 'next')}
 <div class="between"><small>${night ? '12월 22일 밤 10시' : meeting.deadline} 마감</small>${state.questionDraft ? btn('write', '이어서 쓰기', 'write') : writeButton()}</div>
 <div class="passageTools">${link('passages', icon('lock') + '내 밑줄 ' + state.passages.length + '개' + icon('next'))}${btn('savePassage', icon('plus') + '밑줄 남기기', 'red', '밑줄 남기기 · 나만 보기')}</div>
 </section><section>${sub('함께 읽기', lineButton())}
 ${row('lines', '한줄평', state.line ? '내 글 포함 7개' : '6개')}
 ${row('board', '모임 질문', questions().length + '개')}
 ${row('reviews', '서평', Number(!!state.review) + Number(!night) + '편')}
 ${actionRow('review', state.review ? '내 서평 수정' : '서평 쓰기', '게스트도 열람')}
 ${row('report', 'AI 피드백', state.report ? '읽기' : '모임 후 공개')}
 </section></div>${night ? '' : row('host', '호스트로 보기', state.accepted ? '모임 운영' : '참여 신청 1명')}</article>`
}
function passages() {
  return narrow(
    '내 밑줄',
    sub(bookNow().title, btn('savePassage', icon('plus') + '남기기', 'red')) +
      `<p class="hint">나만 볼 수 있어요. 질문에 옮긴 내용은 멤버에게 보입니다.</p>` +
      (state.passages.length
        ? passageRows(false)
        : `<div class="quiet">${art(13)}<h2>다시 펼칠 쪽을 남겨 두세요.</h2>${btn('savePassage', '첫 밑줄 남기기', 'write')}</div>`) +
      arrow('current', '이번 모임으로', 'back'),
    night ? '첫 모임' : '13번째 모임',
  )
}
function passageRows(choosing) {
  return state.passages
    .map(
      (entry, i) =>
        `<div class="excerpt"><small>${entry.page}쪽</small><p>${esc(entry.text)}</p><div class="between">${choosing ? '' : btn('savePassage:' + i, '수정') + btn('removePassage:' + i, '삭제')}${btn((choosing ? 'insert:' : 'askFrom:') + i, choosing ? '가져오기' : '질문으로 옮기기', 'red')}</div></div>`,
    )
    .join('')
}
function profile() {
  return `<article class="folio"><div class="identity">${head(6)}<div class="heading"><h1>${esc(state.name)}</h1><small>읽는사이 · 5월부터 함께 읽었어요</small></div>${arrow('settings', '계정 설정')}</div>
 <div class="kept"><div>${link('follow', icon('letter') + ' 나의 AI 피드백 ' + icon('next'), 'red')}<h2>${link('feedback', challenge)}</h2><small>《모순》 &nbsp; 8월 19일 ${state.carried ? ' · 이번 모임에 담음' : ''}</small></div>${art(12)}</div>
 <div class="spread"><section>${sub('내가 남긴 글', arrow('mine', '전체 보기'))}
 ${row('passages', '내 밑줄', state.passages.length + '개')}${actionRow('line', state.line ? esc(state.line) : '한줄평 쓰기', '이번 모임')}
 ${row('detail/1', oldLines[1], '채식주의자')}${row('inbox', '받은 알림', state.unread ? '새 알림 1개' : '모두 읽음')}${row('alerts', '알림 설정')}</section>
 <section>${sub('올해 함께 읽은 책', arrow('year', '올해의 독서'))}<div class="miniShelf">${historyBooks
   .map((b, i) => link('detail/' + (i + 1), cover(i + 1)))
   .join(
     '',
   )}</div>${row('growth', '대화의 변화', '나의 회고')}${row('poll', '다음 책 고르기')}${row('switcher', '내 클럽', clubName())}${row('host', '모임 운영', '호스트')}</section></div>${btn('logout', '로그아웃', 'signOut')}</article>`
}
const volumes = [
  ['#195779', '#fff', 'book'],
  ['#425987', '#fff', 'talk'],
  ['#204b3a', '#e4efa9', 'book'],
  ['#f0a32e', '#2c211c', 'underline'],
  ['#acd2c6', '#243925', 'star'],
  ['#af2817', '#fff4d8', 'time'],
  ['#55364b', '#fff4d8', 'book'],
]
const info = (i) =>
  `<div><h2>${books[i].title}</h2><p>${books[i].author} &nbsp; · &nbsp; ${books[i].publisher}</p><small>${13 - i}번째 모임 &nbsp; / &nbsp; ${dates[i]}</small></div><div class="memory"><p>${notes[i]}</p><div>${arrow('detail/' + i, '기록 읽기', 'write')}${i === 3 ? arrow('feedback', 'AI 피드백', 'red') : ''}</div></div>`
function library() {
  return `<article class="stacks"><div class="shelfHead"><h1>모임 기록</h1>${btn('find', icon('search') + '검색')}${link('list', icon('list') + '목록')}</div>
 <div class="rack">${historyBooks
   .map((b, j) => {
     const i = j + 1,
       [paper, color, glyph] = volumes[i]
     return `<button aria-label="${13 - i}회 ${b.title} 펼치기" aria-pressed="${i === state.book}" data-act="spine:${i}" style="--open:${(b.width / b.height) * [0.97, 1, 0.92, 0.9, 0.99, 1][j]};--stock:${paper};--print:${color};--h:${[97, 100, 92, 90, 99, 100][j]}%;--ratio:${b.width / b.height}">
 <span class="spine"><b>${13 - i}</b><strong>${b.title
   .split(' ')
   .map((word) => '<span>' + word + '</span>')
   .join('')}</strong>${icon(glyph)}</span><img alt="" src="${b.cover}"></button>`
   })
   .join('')}<div class="cat">${art(16)}</div></div>
 <div class="chosenBook" aria-live="polite">${info(state.book)}</div><div class="between">${arrow('notes', '클럽 노트')}${arrow('feedbackList', '피드백 모아보기')}</div></article>`
}
function results(term = '') {
  const normalize = (t) => t.toLowerCase().replaceAll(/\s/g, '')
  return (
    historyBooks
      .map((b, j) => {
        const i = j + 1
        return normalize([b.title, b.author, notes[i], oldLines[i], oldQuestions[i]].join(' ')).includes(
          normalize(term),
        )
          ? link(
              'detail/' + i,
              cover(i) +
                `<div><small>${13 - i}회 · ${b.author}</small><b>${b.title}</b><p>${oldLines[i]}</p></div>` +
                icon('next'),
              'hit',
            )
          : ''
      })
      .join('') ||
    `<div class="quiet">${art(15)}<h2>기록을 찾지 못했어요.</h2>${btn('clearSearch', '다시 검색', 'red')}</div>`
  )
}
function bookList() {
  return narrow(
    '모임 기록',
    sub('2026년', link('archive', icon('library') + '책장') + btn('find', icon('search') + '검색')) +
      results(),
  )
}

let roundAt = 0
const roundKey = (q) => (q.i === 6 ? state.mine[q.j] : q.i)
const roundStatus = (q) => state.rounds.get(roundKey(q))
const roundSummary = () => questions().filter((q) => roundStatus(q)).length + ' / ' + questions().length
function markRound(action) {
  const qs = questions()
  const key = roundKey(qs[roundAt])
  if (action === 'unmark') state.rounds.delete(key)
  else {
    state.rounds.set(key, action)
    for (let jump = 1; jump < qs.length; jump++) {
      const to = (roundAt + jump) % qs.length
      if (!roundStatus(qs[to])) {
        roundAt = to
        break
      }
    }
  }
  render()
  $('.roundStage')?.focus({ preventScroll: true })
}
function facilitate() {
  const qs = questions()
  if (!qs.length)
    return quiet(
      9,
      '아직 모인 질문이 없어요.',
      '멤버가 남긴 질문이 여기에 모여요.',
      arrow('host', '모임 운영'),
    )
  if (!qs[roundAt]) roundAt = 0
  const q = qs[roundAt]
  const done = qs.every(roundStatus)
  const status = { discuss: '나눈 질문', later: '다음으로', undefined: '대기' }
  return `<article class="round"><div class="between"><h1>모임 진행</h1><b>${roundSummary()} 확인</b></div>
 <div class="roundStage" tabindex="-1" aria-live="polite">${head(q.i)}<small>${esc(name(q.i))}의 질문${q.page ? ' · ' + q.page + '쪽' : ''}</small><h2 class="${q.text.length > 50 ? 'long' : ''}">${esc(q.text)}</h2>
 <div>${roundStatus(q) ? btn('unmark', status[roundStatus(q)] + ' · 표시 취소', 'red') : btn('later', '다음에 이어가기') + btn('discuss', icon('tick') + '이야기했어요', 'write')}</div></div>
 ${done ? arrow('document', 'AI 피드백 검토', 'write') : ''}${sub(done ? '모든 질문을 확인했어요' : '질문 순서', arrow('host', '모임 운영'))}
 ${qs.map((item, i) => btn('roundSelect:' + i, head(item.i) + `<b>${esc(item.text)}</b><span>${status[roundStatus(item)]}</span>`, 'row' + (i === roundAt ? ' red' : ''))).join('')}
 </article>`
}

// 열린 회차가 없는 동안에는 가장 최근의 허용된 글에서 다시 시작한다.
function betweenMeetings() {
  return `<article class="narrow interlude">
    <div class="between"><div>${kicker(esc(state.name)+'님의 독서모임','다음 모임을 기다리고 있어요.')}</div>${art(8)}</div>
    ${sub('지난 모임에서 · 12회')}<h2>${oldQuestions[1]}</h2><small>${books[1].title}</small>
    ${row('detail/1','모임 기록 보기','')}${row('feedback','피드백 문서 보기','')}${row('notes','클럽 노트','')}${row('archive','모든 모임 기록','')}
  </article>`
}
const indexNames = {list:'모임 기록',feedbackList:'모임 피드백',myQuestions:'내 질문',myReviews:'내 서평'}
function readingIndex(view) {
  const personal = view === 'myQuestions' || view === 'myReviews'
  const placeholder = personal ? '책 제목이나 내용 검색' : '책 제목이나 피드백 검색'
  const links = Object.entries(indexNames).map(([key,title])=>link(key, key==='list'?'모임':key==='feedbackList'?'피드백 문서':title,key===view?'red':'')).join('')
  const items = view==='feedbackList' ? [3] : view==='myQuestions' ? [1,3,4] : []
  const rows = items.map(i=>personal ? row('detail/'+i,oldQuestions[i],books[i].title) :
    link('feedback',cover(i)+'<div><small>10회 · 8월 19일</small><b>'+books[i].title+'</b><p>8월 21일 등록</p></div>'+icon('next'),'hit')).join('')
  return `<article class="narrow readingIndex">
    <div class="between">${kicker(arrow('archive','책등으로 보기','back'),indexNames[view])}${art(view==='feedbackList'?12:13)}</div>
    <nav aria-label="기록 종류">${links}</nav>
    <input id="indexQuery" type="search" placeholder="${placeholder}" aria-label="기록 검색">
    <div class="indexItems">${rows||'<p>아직 작성된 서평이 없습니다.</p>'+arrow('current','이번 모임 보기','red')}</div>
    <p id="noMatches" role="status" hidden>검색 결과가 없어요.</p>
  </article>`
}
