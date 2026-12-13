function initialOps() {
  return {
    role: 'OWNER',
    granted: false,
    replay: 'open',
    cancelled: false,
    ack: false,
    resolved: false,
    filter: '전체',
    query: '',
    period: 7,
    queue: 'all',
    clubs: [
      { name: '읽는사이', listed: true, status: '운영 중', members: 7, failed: 2, ai: 0 },
      { name: '밤의 문장', status: '운영 중', members: 7, failed: 0, ai: 0 },
      { name: '숲의 책장', listed: true, status: '운영 중', members: 12, failed: 0, ai: 1 },
      { name: '느린 산책', status: '설정 필요', setup: 'expired', members: 0, failed: 0, ai: 0 },
    ],
    logs: [
      ['09:18', '시스템', '공지 전달 실패', '읽는사이'],
      ['08:36', '시스템', 'AI 작업 지연', '숲의 책장'],
      ['어제', '운영자', '클럽 생성', '느린 산책'],
    ],
  }
}
let ops = initialOps()
const roleText = { OWNER: '소유자', OPERATOR: '운영자', SUPPORT: '지원 담당' }
const deskActions = {
  grant: [
    '지원 권한 발급',
    '읽는사이',
    '지원 담당에게 30분간 클럽 기본 정보 읽기를 허용해요. 문의 사유는 알림 전달 실패 확인입니다.',
  ],
  revoke: ['지원 권한 회수', '읽는사이', '기본 정보에 대한 임시 접근을 종료해요.'],
  replay: ['재처리 확정', '읽는사이', '대상 1건 · 제외 1건. 메일 서비스 복구 후 발송을 다시 요청합니다. 이전 발송 여부가 불확실한 메일은 제외합니다.'],
  cancelJob: [
    'AI 작업 취소',
    '숲의 책장',
    '대기 중인 피드백 초안 생성을 중단해요. 다시 생성하려면 호스트가 새로 요청해야 해요.',
  ],
  acknowledge: [
    '확인 처리',
    '읽는사이',
    '담당자가 확인한 것으로 기록해요. 실패한 알림은 그대로 남아요.',
  ],
  resolve: ['해결 확인', '읽는사이', '이 문제를 해결한 것으로 기록합니다. 알림을 다시 보내지 않아요.'],
  suspend: ['클럽 정지', '', '호스트 요청으로 멤버와 호스트의 접근을 중단하고 공개 소개와 기록을 숨깁니다. 기존 소속과 기록은 보존됩니다.'],
  restore: ['클럽 복구', '', '정지 사유가 해소되었습니다. 이전 공개 설정과 소속으로 돌아갑니다.'],
  transfer: ['호스트 이관', '', '인계 요청을 확인했습니다. 현재 호스트는 멤버가 되고 새 호스트가 초대·승인·공개 권한을 받습니다.'],
  add: ['미지정 예시 추가', '', '첫 호스트가 비어 있는 비공개 클럽을 시안에 추가합니다. 실제 개설은 첫 호스트 확인을 거칩니다.'],
  rename: ['클럽 정보 수정', '', '운영 장부에서 사용하는 이름을 바꿔요.'],
}
function allowed(action) {
  if (ops.role === 'SUPPORT') return false
  if (['grant', 'revoke', 'suspend', 'restore', 'transfer'].includes(action)) return ops.role === 'OWNER'
  return Object.hasOwn(deskActions, action)
}
function available(action) {
  return (
    allowed(action) &&
    {
      replay: ops.replay === 'open',
      grant: !ops.granted,
      revoke: ops.granted,
      cancelJob: !ops.cancelled,
      acknowledge: !ops.ack,
      resolve: ops.ack && !ops.resolved,
      suspend: ops.clubs[number - 1]?.status === '운영 중',
      restore: ops.clubs[number - 1]?.status === '정지',
      transfer: ops.clubs[number - 1]?.status === '운영 중',
      rename: !!ops.clubs[number - 1],
      add: true,
    }[action]
  )
}
const opsButton = (action, cls = 'red') =>
  available(action) ? btn('ops:' + action, deskActions[action][0], cls) : ''
function handleDesk(k, arg) {
  if (handleRecovery(k)) return true
  if (k === 'checkReplay' && ops.replay === 'pending' && allowed('replay')) {
    ops.replay = 'sent'
    ops.clubs[0].failed = 1
    render()
    return true
  }
  if (k === 'queue') {
    ops.queue = arg
    render()
    $('[data-act="queue:' + arg + '"]').focus({ preventScroll: true })
    return true
  }
  if (k === 'resetClubs') {
    ops.filter = '전체'
    $('#clubSearch').value = ''
    updateClubList()
    $('#clubSearch').focus()
    return true
  }
  if (k === 'status') {
    ops.filter = arg
    updateClubList()
    return true
  }
  if (k === 'period') {
    ops.period = Number(arg)
    render()
    $('[data-act="period:' + arg + '"]').focus({ preventScroll: true })
    return true
  }
  if (k !== 'ops' && k !== 'apply') return false
  if (!available(arg)) return true
  const [title, originalTarget, detail] = deskActions[arg]
  const target = originalTarget ? ops.clubs[arg === 'cancelJob' ? 2 : 0].name : ''
  const editable = ['add', 'rename'].includes(arg)
  if (k === 'ops') {
    popup(
      title,
      `<small>${esc(target) || (arg === 'add' ? '새 클럽' : esc(ops.clubs[number - 1].name))} · 시안</small><p class="prose">${detail}</p>` +
        (arg === 'transfer' ? '<p class="prose">' + (ops.clubs[number-1].transferred ? '단비 → 유재' : '유재 → 단비') + '</p>' : '') +
        (editable
          ? `<form id="editClub" data-mode="${arg}"><label>클럽 이름<input required name="value" maxlength="30" value="${arg === 'rename' ? esc(ops.clubs[number - 1].name) : ''}"></label><button class="write">${title}</button></form>`
          : btn('apply:' + arg, title, 'write')) +
        btn('close', '돌아가기', 'abort'),
    )
    return true
  }
  if (editable) return true
  if (['suspend','restore','transfer'].includes(arg)) {
    const club = ops.clubs[number - 1]
    if (arg === 'transfer') club.transferred = !club.transferred
    else club.status = arg === 'suspend' ? '정지' : '운영 중'
    logChange(title, club.name)
    return true
  }
  if (arg === 'replay') ops.replay = 'pending'
  if (arg === 'grant' || arg === 'revoke') ops.granted = arg === 'grant'
  if (arg === 'cancelJob') {
    ops.cancelled = true
    ops.clubs[2].ai = 0
  }
  if (arg === 'acknowledge') ops.ack = true
  if (arg === 'resolve') ops.resolved = true
  logChange(title, target)
  return true
}
function logChange(title, target, actor = roleText[ops.role]) {
  ops.logs.unshift(['방금', actor, title, target])
  dialog.close()
  render()
  note(title + ' · 시안')
}
function updateClubList() {
  ops.query = $('#clubSearch').value
  for (const el of document.querySelectorAll('[data-act^="status:"]'))
    el.setAttribute('aria-pressed', el.dataset.act === 'status:' + ops.filter)
  $('.clubHits').innerHTML = clubHits()
  $('#hitCount').textContent = $('.clubHits').querySelectorAll('a').length + '곳'
}
const filters = (key, values, active) =>
  `<div class="inkFilters">${values.map(([v, label]) => `<button data-act="${key}:${v}" aria-pressed="${v === active}">${label}</button>`).join('')}</div>`
function filterClub(c) {
  return (
    (ops.filter === '전체' ||
      ops.filter === c.status ||
      (ops.filter === '조치 필요' && ((!ops.resolved && c.failed) || c.ai || c.setup))) &&
    c.name.includes(ops.query.trim())
  )
}
function clubHits() {
  return (
    ops.clubs
      .map((c, i) =>
        filterClub(c)
          ? entryLine(
              'club/' + (i + 1),
              c.status,
              esc(c.name),
              c.members + '명',
              c.failed
                ? ops.resolved
                  ? '해결 확인'
                  : '알림 2건 실패'
                : c.ai
                  ? 'AI 작업 지연'
                  : c.status === '설정 필요'
                    ? setupLabel(c)
                    : '정상',
              !!((c.failed && !ops.resolved) || c.ai || c.setup),
            )
          : '',
      )
      .join('') ||
    '<p class="prose">일치하는 클럽이 없어요.</p>' + btn('resetClubs', '검색과 필터 지우기', 'red')
  )
}
function entryLine(to, time, what, where, status, urgent = false) {
  const body = `<small>${time}</small><b>${what}</b><span>${where}</span><strong class="${urgent ? 'red' : ''}">${status}</strong>${to ? icon('next') : ''}`
  return to ? link(to, body, 'ledgerLine') : `<div class="ledgerLine">${body}</div>`
}
const columns = (a, b, c, d) =>
  `<div class="ledgerColumns" aria-hidden="true"><span>${a}</span><span>${b}</span><span>${c}</span><span>${d}</span></div>`
const opsLink = (k) => arrow(k, titles[k], 'red')
function adminContent() {
  const { granted, ack, resolved, cancelled, logs, period } = ops
  const wave = esc(ops.clubs[0].name),
    eveningName = esc(ops.clubs[1].name),
    forestName = esc(ops.clubs[2].name)
  const caseState = resolved ? '종료' : ack ? '확인함' : '미확인'
  const alerts = [
    ...ops.clubs.flatMap((c, i) => !c.setup && !c.recovered ? [] : [{
      closed: !!c.recovered, to: 'club/' + (i + 1), at: c.recovered ? '방금' : '어제',
      label: c.setup === 'unsent' ? '첫 호스트 초대 메일' : '첫 호스트 지정',
      club: esc(c.name), status: c.recovered ? '지정 완료' : setupLabel(c),
    }]),
    {
      closed: resolved,
      to: 'health',
      at: '09:18',
      label: '모임 공지 전달 실패',
      club: wave,
      status: resolved ? '종료' : ack ? '확인함' : '미확인 · 2건',
    },
    {
      closed: cancelled,
      to: 'jobs',
      at: '08:36',
      label: 'AI 피드백 생성 지연',
      club: forestName,
      status: cancelled ? '취소됨' : '대기 42분',
    },
  ]
  const open = alerts.filter((a) => !a.closed)
  const shown = alerts.filter(
    (a) => ops.queue === 'all' || (ops.queue === 'closed' ? a.closed : !a.closed),
  )
  switch (page) {
    case 'admin':
      return (
        sub(
          '처리할 일 <span class="count">' + open.length + '</span>',
          filters(
            'queue',
            [
              ['all', '전체'],
              ['open', '진행 중'],
              ['closed', '완료'],
            ],
            ops.queue,
          ),
        ) +
        (!open.length && ops.queue !== 'open' ? '<p class="queueDone">모두 확인했어요.</p>' : '') +
        (shown.length
          ? columns('시각', '항목', '대상 클럽', '처리 상태') +
            shown.map((a) => entryLine(a.to, a.at, a.label, a.club, a.status, !a.closed)).join('')
          : '<p class="queueDone">이 조건에 해당하는 작업이 없어요.</p>') +
        sub('다가오는 모임', opsLink('clubs')) +
        columns('날짜', '일정', '클럽', '멤버') +
        entryLine('club/1', '12.16', '수요일 20:00 · 온라인', wave, ops.clubs[0].members + '명') +
        entryLine('club/2', '12.23', '수요일 20:00 · 첫 모임', eveningName, '7명') +
        sub('최근 변경', opsLink('audit')) +
        columns('시각', '작업', '대상 클럽', '처리자') +
        auditRows(logs.slice(0, 3))
      )
    case 'clubs':
      return (
        sub(
          '클럽 <span id="hitCount" class="count">' + ops.clubs.filter(filterClub).length + '곳</span>',
          opsButton('add'),
        ) +
        `<div class="findClub"><label>${icon('search')}<input id="clubSearch" type="search" aria-label="클럽 이름 검색" placeholder="클럽 이름 검색" value="${esc(ops.query)}"></label>${filters(
          'status',
          ['전체', '조치 필요', '운영 중', '설정 필요'].map((v) => [v, v]),
          ops.filter,
        )}</div>` +
        columns('상태', '클럽 이름', '멤버', '최근 상태') +
        '<div class="clubHits" aria-live="polite">' +
        clubHits() +
        '</div>'
      )
    case 'club': {
      const c = ops.clubs[number - 1]
      if (!c) return opsLink('clubs')
      return (
        sub(esc(c.name), opsButton('rename')) +
        '<div class="clubStats"><span>멤버 <b>' +
        c.members +
        '명</b></span><span>클럽 상태 <b>' +
        c.status +
        '</b></span></div>' +
        hostPanel(c) +
        (ops.role === 'OWNER' && !c.setup ? sub('운영 권한과 클럽 상태', opsButton('transfer') + opsButton('suspend') + opsButton('restore')) : '') +
        sub('클럽 소개 공개', arrow('public', '공개 메인 확인', 'red')) +
        '<p class="prose">' + (c.listed && c.status === '운영 중' ? '목록에 표시 중' : '목록에서 숨김') + ' · 소개 동의는 호스트가 관리합니다.</p>' +
        sub('처리 현황', opsLink('audit')) +
        (c.failed
          ? entryLine('deliveries', '09:18', '알림 전달 실패', '2건', caseState, !resolved) +
            row('support', '지원 권한', granted ? '사용 중' : '없음')
          : c.ai
            ? entryLine('jobs', '08:36', 'AI 작업', '1건', '지연', true)
            : c.setup ? '<p class="prose">호스트 지정 전까지 비공개로 유지됩니다.</p>' : '<p class="prose">확인할 문제가 없어요.</p>') +
        opsLink('clubs')
      )
    }
    case 'health':
      return (
        sub('서비스별 상태', '09:18 기준') +
        entryLine('deliveries', '09:18', '알림 전달', wave, '실패 2건', true) +
        entryLine('jobs', '08:36', 'AI 작업', forestName, cancelled ? '취소됨' : '지연', !cancelled) +
        entryLine('', '09:18', '데이터베이스', '응답 시간', '정상') +
        sub('공지 2건 전달 실패', caseState) +
        entryLine('club/1', '09:18', wave, '알림', '2건') +
        '<p class="prose">공지 7건 중 5건이 전달됐고, 나머지 2건은 수신 서버에서 거절됐어요.</p>' +
        (resolved
          ? ''
          : '<p class="caseNote">호스트에게 수신 정보 확인을 요청한 뒤 해결 여부를 확인하세요.</p>') +
        row('deliveries', '발송 내역', '전달 실패 2건') +
        row('support', '지원 권한 확인') +
        (resolved
          ? '<p class="queueDone">해결한 것으로 기록했어요. 실패한 알림은 재발송되지 않았어요.</p>' +
            opsLink('audit')
          : opsButton(ack ? 'resolve' : 'acknowledge', 'write')) +
        historyForTask('delivery') +
        nextTask(!cancelled ? 'jobs' : 'admin')
      )
    case 'deliveries': {
      const reviewing = ops.replay === 'open'
      const pending = ops.replay === 'pending'
      return (
        sub(wave, '모임 알림 · 이메일') +
        entryLine('club/1', '09:18', '메일 서비스 일시 오류', '1건', reviewing ? '실패' : pending ? '발송 대기' : '발송 완료', reviewing) +
        entryLine('health', '09:18', '이전 발송 여부 불확실', '1건', '제외', true) +
        (ops.role === 'SUPPORT'
          ? '<p class="hint">소유자와 운영자가 재처리할 수 있어요.</p>'
          : reviewing
            ? sub('다시 보내기', '대상 1건 · 제외 1건') +
              '<p class="prose">처리 사유 · 메일 서비스 복구 확인</p><p class="hint">중복 발송을 막기 위해 이전 발송 여부가 불확실한 메일은 제외했어요.</p>' +
              btn('ops:replay', '대상 확인', 'write')
            : sub('재처리 결과', '접수 1건') +
              (pending
                ? '<p class="prose">메일 1건이 발송을 기다리고 있어요.</p>' + btn('checkReplay', '결과 다시 확인', 'write')
                : '<p class="prose">발송 완료 1건</p><p class="hint">메일 서비스 기준입니다. 수신함 도착 여부는 확인할 수 없어요.</p>' + opsLink('audit')))
      )
    }
    case 'jobs':
      return (
        sub('피드백 초안', cancelled ? '취소됨' : '대기 42분') +
        entryLine('club/3', '08:36', forestName, '생성 요청', cancelled ? '취소' : '지연', !cancelled) +
        (cancelled
          ? '<p class="prose">초안 생성을 취소했어요. 호스트가 다시 요청할 수 있어요.</p>'
          : '<p class="prose">생성 요청이 42분째 대기 중이에요. 멤버에게 공유된 문서는 없어요.</p><p class="caseNote">작업을 취소하면 호스트가 새로 요청해야 해요.</p>') +
        (cancelled ? opsLink('audit') : opsButton('cancelJob', 'write')) +
        historyForTask('generation') +
        nextTask(!resolved ? 'health' : 'admin')
      )
    case 'support':
      return (
        sub(wave, granted ? '사용 중' : '권한 없음') +
        entryLine('health', '09:18', '알림 전달 실패', '지원 문의', caseState) +
        '<p class="prose">지원 담당 · 클럽 기본 정보 읽기<br>허용 시간 30분 · 질문과 피드백 원문 제외</p>' +
        (ops.role === 'OWNER'
          ? opsButton(granted ? 'revoke' : 'grant', 'write')
          : '<p class="hint">소유자가 지원 권한을 발급하거나 회수할 수 있어요.</p>') +
        sub('지원 이력') +
        (auditRows(logs.filter((l) => l[2].includes('지원 권한'))) ||
          '<p class="prose">지원 이력이 없어요.</p>')
      )
    case 'audit':
      return (
        sub('변경 이력', '최근 순') + columns('시각', '작업', '대상 클럽', '처리자') + auditRows(logs)
      )
    case 'analytics': {
      const series = period === 7 ? [3, 5, 2, 6, 0, 4, 2] : [14, 18, 16, 22, 6]
      return (
        sub(
          '모임 참여 연인원',
          filters(
            'period',
            [
              [7, '7일'],
              [30, '30일'],
            ],
            period,
          ),
        ) +
        `<div class="bars">${series.map((v, i) => `<div><b>${v}</b><i style="height:${(v / Math.max(...series)) * 155}px"></i><small>${period === 7 ? 7 + i + '일' : i + 1 + '주'}</small></div>`).join('')}</div><p class="prose">최근 ${period}일 동안 총 ${series.reduce((a, b) => a + b, 0)}명이 참여했어요. 같은 사람이 여러 번 참석하면 회차마다 한 번씩 집계해요.</p>`
      )
    }
  }
}
const auditRows = (rows) =>
  rows.map(([when, who, what, where]) => entryLine('', when, what, esc(where), who)).join('')
function historyForTask(type) {
  const isAi = type === 'generation'
  const related = ops.logs.filter(([, , what]) =>
    (isAi ? /^AI 작업/ : /^(공지 전달|확인 처리|해결 확인|지원 권한)/).test(what),
  )
  return (
    sub('처리 이력', opsLink('audit')) + columns('시각', '기록', '클럽', '처리자') + auditRows(related)
  )
}
function nextTask(to) {
  return (
    '<div class="continueOps">' +
    arrow(
      to,
      to === 'jobs'
        ? '다음 · AI 작업 지연'
        : to === 'health'
          ? '다음 · 공지 전달 실패'
          : '오늘의 운영으로',
    ) +
    '</div>'
  )
}
const deskSection = { admin: '운영 현황', health: '문제 처리', audit: '이력과 분석' }
const adminNav = {
  admin: ['오늘의 운영', 'calendar'],
  clubs: ['클럽 목록', 'people'],
  health: ['서비스 상태', 'incident'],
  deliveries: ['알림 발송', 'letter'],
  jobs: ['AI 작업', 'time'],
  support: ['지원 권한', 'lock'],
  audit: ['감사 기록', 'list'],
  analytics: ['이용 분석', 'chart'],
}
function adminPanel() {
  const here = page === 'club' ? 'clubs' : page
  const count = Number(!ops.resolved) + Number(!ops.cancelled) + ops.clubs.filter(c => c.setup).length
  return `<article class="ledger"><div class="ledgerTitle"><div><h1>${page === 'admin' ? '오늘의 운영' : titles[page]}</h1><small>12월 13일 (일) · 09:18 기준</small></div>
 </div>
 <div class="ledgerBody"><aside aria-label="관리 메뉴">${Object.entries(adminNav)
   .map(
     ([k, [label, symbol]]) =>
       (deskSection[k]
          ? '<span class="deskSection">' + deskSection[k] + '</span>' : '') +
       `<a href="#${k}" ${k === here ? 'aria-current="page"' : ''}>${icon(symbol)}${label}${k === 'admin' && count ? '<b>' + count + '</b>' : ''}</a>`,
   )
   .join('')}</aside>
 <div class="ledgerMain">${adminContent()}</div></div></article>`
}
