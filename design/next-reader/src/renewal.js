const proposals = {
  ...Object.fromEntries(['growth', 'poll', 'round'].map(k => [k, 'X3 · 확장'])),
}
const reviewHeader = () => `<header class="reviewHead">${link('index', logo)}
  <div>${link('guide', '디자인') }${link('roadmap', '리뉴얼 플랜') }</div></header>`
function renderBar() {
  const bar = $('#reviewBar')
  bar.hidden = page === 'index'
  bar.innerHTML = page === 'index' ? '' : `<div>
    ${link('index', icon('previous') + '시안 목차')}
    <span>${manual[page] ? '설계 문서' : proposals[page] ? '제안 포함' : '시안'} <b>${titles[page]}</b></span>
    ${category(page) === '플랫폼 관리'
      ? `<select aria-label="시안 속 운영 역할" id="reviewRole">${Object.entries(roleText).map(([id, label]) =>
        `<option value="${id}" ${ops.role === id ? 'selected' : ''}>${label}</option>`).join('')}</select>`
      : link('roadmap', '플랜')}</div>`
}
document.addEventListener('change', event => {
  if (event.target.id !== 'reviewRole') return
  ops.role = event.target.value
  render()
  $('#reviewRole').focus()
})
function gallery() {
  const paths = [
    ['public', '첫 방문', '클럽을 둘러보고 초대장 열기'],
    ['switcher', '내 클럽', '소속과 역할을 확인하고 전환하기'],
    ['home', '멤버', '질문을 남기고 모임 준비하기'],
    ['host', '호스트', '출석을 확인하고 기록 마감하기'],
    ['feedback', '피드백', '근거를 읽고 지난 대화 돌아보기'],
    ['admin', '플랫폼 관리', '만료된 첫 호스트 초대 처리하기'],
  ]
  const groups = ['플랫폼 관리', '공개 · 초대', '내 클럽', '멤버', '호스트', '질문과 상태', '디자인', '리뉴얼 문서']
  return `<article class="editionIndex">
    <div class="coverStory"><div><p class="red">ReadMates &nbsp; / &nbsp; 제품 리뉴얼</p>
    <h1>다음 사람${brush}</h1>
    <p>초대장을 여는 순간부터, 다음 모임을 여는 사람까지.</p>
    <div class="reviewLinks">${arrow('admin', '오늘의 운영', 'write') }${arrow('public', '공개 홈')}</div></div>
    <div class="ensemble" aria-hidden="true"></div></div>
    ${sub('역할별로 살펴보기', link('adminPlan', '첫 호스트 복구 설계 ' + icon('next'), 'red'))}
    <div class="walkRoutes">${paths.map(([id, name, desc], i) => link(id,
      `<span>0${i+1}</span><div><strong>${name}</strong><p>${desc}</p></div>${icon('next')}`)).join('')}</div>
    <div class="catalogTitle">${sub('전체 화면과 문서')}<p>모든 내용은 검토용 예시입니다. ‘제안’은 제품 결정이 남아 있는 기능이며, 새로고침하면 시안이 초기화됩니다.</p></div>
    <div class="catalog">${groups.map(name => `<section>${sub(name)}${Object.entries(pagesByGroup[name])
      .map(([id,title]) => arrow(id, `<span>${title}${proposals[id] ? '<small>' + proposals[id].split(' · ')[0] + ' 제안</small>' : ''}</span>`)).join('')}</section>`).join('')}</div>
    </article>`
}
function chapter(key) {
  const keys = Object.keys(manual)
  const next = keys[keys.indexOf(key) + 1]
  return `<article class="chapter"><div class="chapters" aria-label="리뉴얼 문서" role="group">
    ${keys.map(k => `<a href="#${k}" ${k === key ? 'aria-current="page"' : ''}>${manual[k].title}</a>`).join('')}
    </div><div class="chapterBody"><h1>${manual[key].title}</h1>${manual[key].body}
    <div class="chapterNext">${arrow(next || 'index', next ? manual[next].title : '시안 목차')}</div></div></article>`
}

// R1 is a local walkthrough. Scenarios never accept or send personal data.
const setupLabel = c => ({
  expired: '초대 만료', invited: '수락 대기', unsent: '발송 실패', missing: '지정 필요',
})[c.setup]
function hostPanel(c) {
  if (!c.setup) return sub('첫 호스트', '지정 완료')
  const pending = c.setup === 'invited'
  const label = setupLabel(c)
  if (c.setup === 'unsent') {
    return sub('첫 호스트', '<strong class="red">발송 실패</strong>') +
      `<div class="repairPanel"><div><strong>초대는 유효하지만 메일을 보내지 못했습니다.</strong>
       <p>같은 주소로 새 링크를 다시 보낼 수 있습니다.</p></div>
       ${ops.role === 'OWNER' ? btn('retryInvite', '재발송 검토', 'write') : '<p>소유자에게 재발송을 요청하세요.</p>'}</div>`
  }
  const canRepair = ops.role === 'OWNER'
  return sub('첫 호스트', '<strong class="red">' + label + '</strong>') +
    `<div class="repairPanel"><div><strong>${pending ? '새 초대장을 보냈습니다.' : '첫 모임을 열기 전에 호스트가 필요합니다.'}</strong>
    <p>${pending ? '수락 전까지 비공개로 유지됩니다.' : c.setup === 'expired' ? '12월 12일에 초대가 만료됐습니다. 이전 링크는 사용할 수 없습니다.' : '활성 호스트와 유효한 초대가 없습니다.'}</p></div>
    ${canRepair ? btn(pending ? 'simulateAccept' : 'repair', pending ? '수락 결과 보기 · 시안' : '첫 호스트 지정', 'write') : '<p>소유자에게 복구를 요청하세요.</p>'}</div>`
}
function startRecovery(mode = 'invite') {
  const reason = ops.clubs[number-1].setup === 'expired' ? '초대 만료' : '첫 호스트 미지정'
  popup('첫 호스트 지정', `<p class="red">${esc(ops.clubs[number-1].name)} · ${reason}</p>
    <form id="hostReview"><fieldset><legend>누구에게 운영을 맡길까요?</legend>
    <label><input type="radio" name="mode" value="invite" ${mode === 'invite' ? 'checked' : ''}>새 독자에게 초대장 보내기</label>
    <label><input type="radio" name="mode" value="assign" ${mode === 'assign' ? 'checked' : ''}>기존 계정에 호스트 권한 부여</label></fieldset>
    <input type="hidden" name="reason" value="${reason}">
    <label>독자 이메일<input type="email" readonly value="autumn@example.com"></label>
    <label class="inviteName">초대받을 독자 이름<input readonly value="가을"></label>
    <p class="hint">시안에서는 가상 독자 ‘가을’로 진행합니다.</p>
    <button class="write">대상 확인</button></form>`)
}
function submitRecovery(form) {
  if (form.id !== 'hostReview') return false
  const mode = form.elements.mode.value, reason = form.elements.reason.value
  const c = ops.clubs[number - 1]
  if (ops.role !== 'OWNER' || !c?.setup || !reason) return true
  const assign = mode === 'assign'
  popup(assign ? '호스트로 지정할까요?' : '새 초대장을 보낼까요?',
    `<p class="prose">${esc(c.name)} · ${esc(reason)}</p><p>가을 · autumn@example.com</p>
    <p>${assign ? '기존 계정에 즉시 운영 권한을 부여합니다.' : '새 초대장의 유효 기간은 30일입니다. 초대를 수락하면 운영 권한이 생깁니다.'} 공개 범위는 바뀌지 않습니다.</p>
    <div class="reviewActions">${btn('revise', '수정') }${btn('commitRepair', assign ? '지정 확정' : '초대장 보내기', 'write')}</div>
    ${assign ? '' : btn('failedInvite', '메일 발송 실패 예시 보기', 'red')}
    ${btn('conflict', '다른 관리자가 먼저 처리한 경우 보기', 'red')}`)
  dialog.querySelector('.reviewActions').dataset.mode = mode
  dialog.querySelector('.reviewActions').dataset.reason = reason
  return true
}
function handleRecovery(key) {
  if (!['repair','revise','commitRepair','conflict','simulateAccept','failedInvite','retryInvite','sendAgain'].includes(key)) return false
  const c = ops.clubs[number-1]
  if (page !== 'club' || !c?.setup || ops.role !== 'OWNER') return true
  const review = dialog.querySelector('.reviewActions')?.dataset
  if (key === 'retryInvite' && c.setup === 'unsent') {
    popup('메일을 다시 보낼까요?', '<p class="prose">' + esc(c.name) +
      ' · 가을 · 기존 초대 1건<br>기존 링크는 즉시 무효가 됩니다. 같은 주소로 새 링크를 보내며 수락 기한은 그대로입니다.</p>' +
      btn('sendAgain','재발송 요청','write') + btn('close','취소','abort'))
  } else if (key === 'sendAgain' && c.setup === 'unsent' && dialog.open) {
    c.setup = 'invited'
    logChange('첫 호스트 초대 메일 재발송', c.name)
  } else if (key === 'failedInvite' && review?.mode === 'invite') {
    c.setup = 'unsent'
    logChange('초대 생성 · 메일 발송 실패', c.name, '시스템')
  } else if (key === 'repair' && ['expired', 'missing'].includes(c.setup)) startRecovery()
  else if (key === 'revise' && review) startRecovery(review.mode)
  else if (key === 'conflict' && review) {
    c.setup = 'invited'
    ops.logs.unshift(['방금','다른 소유자','첫 호스트 초대',c.name])
    dialog.close()
    render()
    popup('이미 처리된 요청입니다', '<p class="prose">다른 소유자가 초대장을 보냈습니다. 중복 발송하지 않고 최신 상태를 불러왔습니다.</p>' + btn('close','수락 대기 확인','write'))
  } else if (key === 'commitRepair' && review && c.setup !== 'invited') {
    if (review.mode === 'invite') {
      c.setup = 'invited'
      logChange('첫 호스트 초대 · ' + review.reason, c.name)
    } else activateClub(c, '첫 호스트 지정 · ' + review.reason)
  } else if (key === 'simulateAccept' && c.setup === 'invited') activateClub(c, '첫 호스트 초대 수락', '시스템')
  return true
}
function activateClub(c, title, actor) {
  c.setup = null
  c.recovered = true
  c.status = '운영 중'
  c.members++
  logChange(title, c.name, actor)
}
