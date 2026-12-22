// 계정 메뉴, 내 클럽, 알림 설정, 계정 설정: 자주 쓰지 않는 것은 조용한 줄로 모은다.
LAYER.account = (c) => {
  const host = SCREENS[c.id].role === 'host',
    p = host ? 'seowoo' : c.db.me,
    vis = !host && meVis(c)
  const line = (ic, l, o, n) =>
    `<button type="button" class="ml"${on(o)}>${i(ic)}<span>${l}</span>${n ? `<b>${n}</b>` : ''}</button>`
  return `<div class="veil menu" data-act="close"><div class="region"><div class="acct" role="dialog" aria-modal="true" aria-label="계정 메뉴"><div class="acct-me">${face(p, { f: 84, mf: 84, label: ' ' })}<p><span class="t2">${P[p].name}</span><span class="meta">읽는사이 ${host ? '호스트' : vis ? '둘러보기 멤버' : '정식 멤버'}</span></p></div>
    <nav>${host ? line('book', '멤버 화면으로', { go: 'm-home' }) + line('people', '클럽 설정', { go: 'h-settings' }) : vis ? '' : line('person', '내 공간', { go: 'm-me' }) + line('bell', '받은 알림', { go: 'm-inbox' }, unread(c))}${vis ? '' : line('letter', '알림 설정', { go: 'm-notify' })}${line('pen', '계정 설정', { go: 'm-account' })}</nav>
    <nav>${line('library', '다른 클럽으로', { go: 'm-clubs' })}${line('close', '로그아웃', { act: 'toast', v: '시안에서는 로그아웃하지 않아요' })}</nav></div></div></div>`
}
screen('m-clubs', {
  role: 'member',
  tab: '',
  plain: 1,
  name: '내 클럽',
  path: '/app',
  times: ['prep'],
  states: [
    ['클럽이 둘일 때', 'prep'],
    ['클럽이 없을 때', 'prep', 'clubs=0'],
    ['정지된 클럽', 'prep', 'clubs=3'],
  ],
  view(c) {
    if (c.db.clubs === 0)
      return `<div class="in"><section class="first"><div>${state(`아직 함께하는<br>${u('클럽이 없어요.')}`)}<p class="lead" style="margin-top:18px">초대장을 받았다면 편지에 있는 단추를 눌러 주세요. 로그인한 계정이 초대받은 이메일과 같아야 해요.</p><div class="btns" style="margin-top:30px">${btn('둘러보기', { kind: 'red', next: 1, act: 'toast', v: '공개 클럽으로 이동해요' })}${link('다른 계정으로 로그인', { act: 'toast', v: '로그인 화면으로 이동해요' })}</div></div><img src="${ART.crowmail}" alt="" style="max-width:360px;justify-self:end"></section></div>`
    const club = (b, name, role, when, todo, go, off) =>
      `<button type="button" class="club ${off ? 'off' : ''}"${on({ go })}><span class="stand">${cover(b, { w: 206, mw: 128, alt: '' })}</span><span class="t1">${name}</span><span class="t3">${when}</span><span class="club-foot">${todo}<span class="link"><span>${off ? '안내 보기' : '들어가기'}</span>${i('next')}</span></span></button>`
    const x = mtMeet(c),
      y = mtMeet(c, 1),
      left = 2 - mtMine(c).length,
      made = mtNine(c),
      done = c.time === 'done',
      first = c.time === 'first'
    const say = made
      ? `다음에는<br>${u(`${y.d}일에 만나요.`)}`
      : {
          first: `첫 책을<br>${u('고르는 중이에요.')}`,
          prep: `이번 달에는<br>${u(`${x.d}일에 만나요.`)}`,
          day: `오늘 ${u(x.from)}에<br>만나요.`,
        }[c.time] || `다음 책으로<br>${u('다시 만나요.')}`
    const when = made
      ? `${y.day} ${y.from}`
      : first
        ? '첫 모임을 기다리고 있어요'
        : done
          ? '아홉 번째 책을 고르는 중이에요'
          : `${x.day} ${x.from}`
    const todo = made
      ? c.db.rsvp9
        ? mark('done', '답을 알렸어요')
        : mark('now', '참석할 수 있는지 알려 주세요')
      : first
        ? mark('wait', '기다리는 중')
        : done
          ? c.db.vote
            ? mark('done', '한 표를 줬어요')
            : mark('now', '한 표 남았어요')
          : c.time === 'prep' || c.time === 'day'
            ? left > 0
              ? mark('now', `질문 ${MTN[left]} 개 남았어요`.replace('한 개', '하나').replace('두 개', '둘'))
              : mark('done', '준비를 마쳤어요')
            : c.db.line
              ? mark('done', '한줄평을 남겼어요')
              : mark('now', '한줄평을 남겨 주세요')
    return `<div class="in">${state(say)}<div class="clubs">${club(made ? next9(c).b : 'fish', '읽는사이', '', when, todo, 'm-home')}${c.db.clubs === 3 ? club('winter', '토요일의 책', '', '활동이 잠시 멈췄어요', mark('lock', '호스트에게 물어보세요'), 'm-clubs', 1) : club('light', '토요일의 책', '', '다음 책을 고르는 중이에요', mark('off', '호스트로 함께해요'), 'h-home')}<img class="cat" src="${ART.catsleep}" alt=""></div><div class="btns">${link('다른 클럽 둘러보기', { act: 'toast', v: '공개 클럽으로 이동해요' })}${link('로그아웃', { next: false, act: 'toast', v: '시안에서는 로그아웃하지 않아요' })}</div></div>`
  },
})
const MAILS = [
  [
    'next',
    '다음 책이 정해졌을 때',
    '아홉 번째 책은<br>《여행의 이유》예요.',
    '1월 27일 수요일 저녁 8시에 만나요. 모임이 열리면 참석할 수 있는지 알려 주세요.',
    '책 보기',
    'crowpen',
    'mint',
  ],
  [
    'eve',
    '모임 하루 전',
    '내일 저녁 8시에<br>만나요.',
    '질문과 읽은 분량, 참석 여부를 한 번 더 확인해 주세요.',
    '준비 확인하기',
    'online',
    'mustard',
  ],
  [
    'record',
    '피드백과 기록이 올라왔을 때',
    '여덟 번째 모임의<br>피드백이 도착했어요.',
    '나에게 남긴 말도 있어요.',
    '피드백 읽기',
    'crowmail',
    'clay',
  ],
  [
    'review',
    '다른 멤버가 서평을 썼을 때',
    '여덟 번째 모임에<br>새 서평이 올라왔어요.',
    '《물고기는 존재하지 않는다》를 읽고 쓴 글이에요.',
    '서평 읽기',
    'girlpen',
    'mint',
  ],
]
screen('m-notify', {
  role: 'member',
  tab: 'me',
  name: '알림 설정',
  path: '/app/notifications/settings',
  times: ['prep'],
  states: [
    ['기본', 'prep'],
    ['이메일을 모두 끔', 'prep', 'mailAll=0'],
    ['저장하지 못함', 'prep', 'mailBad=1'],
  ],
  view(c) {
    const all = c.db.mailAll ?? 1,
      set = c.db.mails || (c.db.mails = { next: 1, eve: 1, record: 1, review: 0 }),
      cur = MAILS.find((m) => m[0] === (c.db.mailCur || 'eve'))
    return `<div class="in">${back('내 공간', 'm-me')}<section class="mail-desk notify"><div class="mail-form">${state(`어떤 편지를<br>${u('이메일로')} 받을까요?`)}<p class="lead" style="margin-top:18px">앱에는 모두 도착해요.</p>
      <div class="rows mails"><div class="row all"><span class="grow t3">이메일로 받기</span>${sw(all, { act: 'mailAll', label: '이메일로 받기' })}</div>${MAILS.map((m) => `<div class="row ${all ? '' : 'mute'}"><button type="button" class="grow pickm"${on({ act: 'mailCur', v: m[0] })} aria-pressed="${m[0] === cur[0]}"><span class="t3">${m[1]}</span></button>${all ? sw(set[m[0]], { act: `mail_${m[0]}`, label: m[1] }) : mark('off', '쉬는 중')}</div>`).join('')}</div>
      ${c.db.mailBad ? alertLine('바꾼 설정을 저장하지 못했어요.', '연결을 확인한 뒤 다시 눌러 주세요.', btn('다시 저장', { sm: 1, act: 'mailFix' })) : `<p style="margin-top:20px">${saved('누르는 대로 저장돼요')}</p>`}</div>
      <aside class="mail-view">${mailSee(all && set[cur[0]] ? '이메일로 이렇게 도착해요' : '이메일로는 보내지 않아요. 앱에서 볼 수 있어요')}<div class="${all && set[cur[0]] ? '' : 'asleep'}">${letter({ to: `${P[c.db.me].name} 님께`, art: cur[5], c: cur[6], body: `<h2 class="t1" style="margin:52px 0 14px">${cur[2]}</h2><p class="body">${cur[3]}</p><p style="margin-top:24px"><span class="btn sm">${cur[4]}</span></p>`, from: '<b>읽는사이</b>에서' })}</div></aside></section></div>`
  },
})
ACTS.mailAll = (c, v) => {
  c.db.mailAll = +v
}
ACTS.mailCur = (c, v) => {
  c.db.mailCur = v
}
ACTS.mailFix = (c) => {
  c.db.mailBad = 0
  c.db.toast = '저장했어요'
}
MAILS.forEach((m) => {
  ACTS['mail_' + m[0]] = (c, v) => {
    c.db.mails[m[0]] = +v
    c.db.mailCur = m[0]
  }
})
screen('m-account', {
  role: 'member',
  tab: 'me',
  name: '계정 설정',
  path: '/app/me/settings',
  times: ['prep'],
  states: [
    ['기본', 'prep'],
    ['이름을 고치는 중', 'prep', 'nameEdit=1'],
    ['클럽을 나갈 때', 'prep', 'layer=leave'],
  ],
  view(c) {
    return `<div class="in">${back('내 공간', 'm-me')}<section class="acc-spread"><div class="sitter"><span class="pic-xl"><img src="${ART[P[c.db.me].art]}" alt=""></span></div><div>
      ${c.db.nameEdit ? `<form class="name-edit" onsubmit="return false"><h1 class="t1">이름을 고쳐요</h1>${field('클럽에서 쓸 이름', { val: P[c.db.me].name, hint: '읽는사이 멤버에게 보여요. 다른 클럽의 이름은 바뀌지 않아요.' })}<div class="btns" style="margin-top:22px">${btn('이름 저장', { kind: 'red', act: 'nameSave' })}${btn('그만두기', { act: 'nameEdit', v: '' })}</div></form>` : `${state(P[c.db.me].name)}<p class="lead" style="margin-top:10px">${c.db.me === 'doyun' ? '2025년 11월부터 읽는사이와 함께했어요.' : meVis(c) ? '12월 20일부터 읽는사이를 둘러보고 있어요.' : '12월 22일에 읽는사이에 들어왔어요.'}</p>`}
      <div class="rows acc-rows">${c.db.nameEdit ? '' : row({ t: '클럽에서 쓸 이름', end: '고치기', act: 'nameEdit', v: '1' })}${row({ t: '초상', end: '바꾸기', go: 'm-profile' })}${row({ t: '로그인', s: `${P[c.db.me].mail}, Google 계정`, end: mark('lock', '바꿀 수 없어요') })}${row({ t: '내 클럽', s: '읽는사이, 토요일의 책', end: '', go: 'm-clubs' })}${row({ t: '알림 설정', end: '', go: 'm-notify' })}</div>
      <div class="btns" style="margin-top:34px">${btn('로그아웃', { act: 'toast', v: '시안에서는 로그아웃하지 않아요' })}</div></div></section>
      <section class="leave"><div><h2 class="t2">읽는사이에서 나가기</h2><p class="body">함께 나눈 질문과 서평은 남고, 이름은 ‘탈퇴한 멤버’로 바뀌어요. 나만 보던 밑줄과 회고는 지워져요.</p></div>${link('나가기', { act: 'layer', v: 'leave' })}</section></div>`
  },
})
ACTS.nameEdit = (c, v) => {
  c.db.nameEdit = v ? 1 : 0
}
ACTS.nameSave = (c) => {
  c.db.nameEdit = 0
  c.db.toast = '이름을 저장했어요'
}
LAYER.leave = (c) =>
  dialog(
    '읽는사이에서 나갈까요?',
    `<div class="rows">${row({ lead: i('quote'), t: '질문, 한줄평, 서평은 클럽에 남아요', s: '이름은 ‘탈퇴한 멤버’로 바뀌어요' })}${row({ lead: i('close'), t: '내 밑줄과 회고, 쓰다 만 질문은 지워져요', s: '되돌릴 수 없어요' })}${row({ lead: i('letter'), t: '다시 오려면 새 초대장이 필요해요' })}</div><div class="btns" style="margin-top:18px">${link('내 글과 밑줄 먼저 내려받기', { icon: 'download', act: 'toast', v: '내 글과 밑줄을 파일 하나로 저장했어요' })}</div>`,
    [btn('계속 함께하기', { act: 'close' }), btn('클럽 나가기', { kind: 'red', act: 'left' })],
  )
ACTS.left = (c) => {
  c.db.clubs = 0
  c.go('m-clubs')
}
/* 승인을 기다리는 둘러보기 멤버 */
screen('m-viewer', {
  role: 'member',
  tab: 'home',
  me: 'bom',
  viewer: 1,
  name: '둘러보기 멤버의 홈',
  path: '/app',
  times: ['prep'],
  states: [['답을 기다리는 동안', 'prep', 'me=bom']],
  view(c) {
    const l = qs(c),
      q = l[0],
      x = mtMeet(c)
    return `<div class="in"><section class="view-top"><div>${state(`김서우 님이 한봄 님을<br>${u('확인하고 있어요.')}`)}<p class="lead" style="margin-top:18px">받아들이면 이번 모임에 참석을 알리고 질문을 쓸 수 있어요. 그동안 먼저 읽어 보세요.</p></div><img src="${ART.crowmail}" alt=""></section>
      <section class="view-q"><div class="vq-say"><h2 class="t3">이번 모임에서 나눌 질문</h2><blockquote>${u(q.a)}<br>${q.b}</blockquote><p class="vq-by">${P[q.p].name} 님의 질문, ${q.at}</p></div><div class="vq-on"><img src="${ART[P[q.p].art]}" alt="">${cover('fish', { w: 184, mw: 104, alt: '' })}</div>
        <div class="vq-foot"><p><span class="t3">${esc(x.t)}</span><span class="meta">${esc(x.a)}, ${x.day} ${x.from}</span></p>${btn(`질문 ${MTN[l.length]} 개 모두 읽기`, { kind: 'red', next: 1, go: 'm-questions' })}</div></section>
      ${sec(
        '먼저 읽어 볼 기록',
        ballot(
          ['goethe', 'charlie', 'inside', 'winter'].map((b) => ({
            b,
            s: `${recOrd(b)} 모임, ${BOOK[b].d.replace(/ \(.\)/, '')}`,
          })),
          { open: 'recOpen' },
        ),
        { cls: 'view-old', end: link('책장 모두 보기', { go: 'm-shelf' }) },
      )}</div>`
  },
})
