/* 부품 장: 실제 시안이 쓰는 부품을 그대로 불러온다 */
const sw1 = (v, n, u2) =>
  `<div class="tok" data-tok="${v}"><i style="background:var(${v})"></i><b>${n}</b><span>${u2}</span><code></code></div>`
const CLOTH = { forest: '숲', mustard: '겨자', mint: '박하', brick: '벽돌', plum: '자두', denim: '데님', clay: '점토' }
const ex = (label, html) => `<figure class="ex"><div>${html}</div><figcaption>${label}</figcaption></figure>`
const PARTS = [
  [
    '기준',
    '색, 글자, 선은 여기 있는 것만 써요.',
    [
      [
        '색',
        '--paper, --ink, --red',
        '화면은 종이, 먹, 주홍 셋으로 그려요. 나머지 색은 책 표지와 책등에서만 와요.',
        () =>
          `<div class="toks">${sw1('--paper', '종이', '바탕')}${sw1('--sheet', '새 종이', '편지, 미리 보기')}${sw1('--ink', '먹', '글자, 선, 호스트 머리')}${sw1('--ink-3', '옅은 먹', '덧붙이는 말')}${sw1('--red', '주홍', '지금 할 일 하나')}</div><p class="meta" style="margin:26px 0 10px">책의 천 색</p><div class="cloths">${Object.entries(
            CLOTH,
          )
            .map(
              ([c, n]) =>
                `<div data-tok="--c-${c}"><i style="background:var(--c-${c})"></i><b>${n}</b><code></code></div>`,
            )
            .join('')}</div>`,
        '색 표기 48가지',
      ],
      [
        '글자',
        '--t-state … --t-meta',
        '일곱 크기만 써요. 화면마다 가장 큰 문장은 하나예요.',
        () =>
          `<div class="types"><p class="state">이수현 님의 답만 남았어요.</p><small>상황 58 / 33</small><p class="t1">물고기는 존재하지 않는다</p><small>큰 제목 40 / 28</small><p class="t2">누가 오나요</p><small>구획 27 / 22</small><p class="t3">지진이 나던 밤, 왜 물고기부터 챙겼을까요?</p><small>줄 제목, 쪽지 20 / 18</small><p class="body">함께 나눈 질문과 서평은 클럽에 남아요.</p><small>본문 18 / 16.5</small><p>12월 30일 수요일 저녁 8시</p><small>기본 17 / 16.5</small><p class="meta">모임 전까지 고칠 수 있어요</p><small>덧붙임 15 / 14.5</small></div>`,
        '글자 크기 표기 45가지',
      ],
      [
        '선',
        'Section, Row, Table',
        '굵은 먹선은 장을 열고, 가는 선은 줄을 나눠요. 가장 굵은 선은 사람과 책이 놓이는 탁자예요.',
        () =>
          `<div class="lines"><i style="height:4px"></i><span>탁자와 책장</span><i style="height:2px"></i><span>장을 여는 선</span><i style="height:1px;opacity:.3"></i><span>줄 사이</span><i style="height:0;border-top:1.6px dashed;background:none;opacity:.5"></i><span>아직 비어 있음</span></div>`,
        '모서리 둥글기 28가지, 그림자, 카드',
      ],
      [
        '간격',
        '--gut, --sec, --row',
        '넓은 간격은 장 사이에만, 좁은 간격은 한 묶음 안에만 써요. 누르는 자리는 어디서나 44보다 작지 않아요.',
        () =>
          `<div class="gaps"><b></b><b>데스크톱</b><b>모바일</b>${[
            ['장 사이', 72, 52],
            ['화면 옆 여백', 90, 21],
            ['줄 하나의 높이', 68, 62],
            ['단추 높이', 52, 50],
            ['단추 사이', 14, 14],
            ['누르는 자리', 44, 44],
          ]
            .map(
              ([l, d, m]) =>
                `<span>${l}</span><i style="--w:${d}px"><em>${d}</em></i><i style="--w:${m}px"><em>${m}</em></i>`,
            )
            .join('')}</div>`,
        '여백 표기 64가지',
      ],
      [
        '움직임',
        'rm-draw, rm-stamp, rm-sit',
        '손이 한 일이 보일 때만 움직이고 0.5초 안에 끝나요. 움직임을 줄여 달라는 설정에서는 바로 바뀌어요.',
        (c) => {
          const T = c.db.mv ? 'section' : 'div'
          return `<${T} class="exs end mv">${ex('밑줄 긋기 0.42초', `<p class="t1 state-u">${u('지금 할 일')}</p>`)}${ex('동그라미 치기 0.24초', circle([['go', '참석']], 'go', 'noop'))}${ex('자리에 앉기 0.26초', table(['doyun'], { f: 84, mf: 70 }))}${ex('도장 찍기 0.22초', table(['yujin'], { f: 84, mf: 70, stamp: () => '출석' }))}</${T}><div class="btns" style="margin-top:26px">${btn('다시 보기', { sm: 1, act: 'mvAgain' })}</div>`
        },
        '시간 표기 5가지',
      ],
    ],
  ],
  [
    '책',
    '회차는 책이에요.',
    [
      [
        '표지',
        'BookCover',
        '회차를 가리킬 때 늘 함께 놓아요. 그림 표지가 없으면 천 색에 제목을 찍어요. 모임의 주인공일 때만 살짝 기울여요.',
        () =>
          `<div class="exs end">${ex('큰 표지', cover('fish', { w: 190, mw: 120, tilt: 1 }))}${ex('표지 그림이 없을 때', cover('voice', { w: 150, mw: 110 }))}${ex('줄 안에서', cover('goethe', { w: 56 }))}${ex('책을 아직 안 정했을 때', '<span class="cover blank" style="--dw:110px"></span>')}</div>`,
        'BookCover 12곳, 번호 알약 ledger-number 13곳',
      ],
      [
        '책등과 책장',
        'BookSpine, Bookshelf',
        '지난 회차가 늘어선 책장이에요. 고른 책만 표지로 바뀌고, 오지 못한 달은 빈자리로 둬요.',
        () =>
          `<div class="shelf">${cover('goethe', { w: 196, mw: 132 })}${['charlie', 'zidae', 'inside', 'winter', 'good', 'fact'].map((b) => spine(b, { act: 'noop', h: 300 - ((BOOK[b].n * 17) % 40) })).join('')}<span class="sit"><img src="${ART.catsleep}" alt="" style="width:150px"></span></div>`,
        '회차 목록 카드와 표',
      ],
      [
        '회차 여섯 단계',
        'SessionRail',
        '모임 운영과 회차 상세 어디서나 같은 줄이에요. 끝난 단계는 체크, 보고 있는 단계는 붓 밑줄, 회차가 와 있는 단계는 연필이에요. 누르면 그 단계로 가요.',
        () =>
          `<div class="exs wide">${ex('마감할 차례이고, 마감 화면을 볼 때', rail('close', 'close', 1))}${ex('마감할 차례인데, 준비 화면을 다시 볼 때', rail('close', 'prep', 1))}</div>`,
        '편집 탭, 마감 단계 목록, 다음 작업 단추',
      ],
    ],
  ],
  [
    '얼굴',
    '사람은 초상과 이름으로 불러요.',
    [
      [
        '초상',
        'ReaderPortrait',
        '상태는 색이 아니라 자세로 보여요. 앉아 있으면 온다는 뜻, 점선은 아직 답이 없다는 뜻이에요.',
        () =>
          `<div class="exs end">${ex('기본', face('yujin', { f: 104, mf: 72 }))}${ex('지금 말하는 사람', face('yujin', { f: 104, mf: 72, on: 1 }))}${ex('답이 없는 사람', face('suhyun', { f: 104, mf: 72, wait: 1 }))}${ex('출석 도장', face('haneul', { f: 104, mf: 72, stamp: '출석' }))}</div>`,
        'AvatarChip 29곳',
      ],
      [
        '탁자',
        'Table',
        '함께하는 사람이 한 선 위에 앉아요. 자리가 모자라면 줄을 나누고, 줄마다 선을 새로 그어요.',
        () => table(CAST, { f: 92, mf: 50 }),
        '이름만 있는 멤버 목록',
      ],
    ],
  ],
  [
    '쪽지',
    '누군가 쓴 말이에요.',
    [
      [
        '쪽지',
        'Slip',
        '질문, 한줄평, 밑줄이 모두 같은 모양이에요. 누가 썼는지가 먼저, 말은 자르지 않아요.',
        () => `<div class="cols">${slip(Q[3])}${slip({ p: 'yujin', t: LINES[1].t })}</div>`,
        'surface 98곳, 왼쪽 색 막대',
      ],
      [
        '줄 노트',
        'LinedPage',
        '멤버가 직접 쓰는 자리예요. 저장되면 바로 아래에 알려 줘요.',
        () =>
          `<label class="field"><span>두 번째 질문<small>21 / 300</small></span><textarea class="lined" rows="2">이름을 잃은 물고기는 자유로워졌을까요?</textarea></label><p style="margin-top:14px">${saved('방금 저장했어요')}</p>`,
        '회색 상자 입력칸',
      ],
    ],
  ],
  [
    '편지',
    '보내고 받는 일이에요.',
    [
      [
        '편지',
        'Letter',
        '초대, 공지, 피드백이 도착할 때의 모습이에요. 보내기 전에도 같은 모양으로 미리 봐요.',
        () =>
          letter({
            to: '안도윤 님께',
            art: 'crowmail',
            c: 'clay',
            body: `<h3 class="t1" style="margin:34px 0 12px">여덟 번째 모임의<br>피드백이 도착했어요.</h3><p class="body">세 번째 질문에서 나눈 이야기를 다시 꺼내 봤어요.</p>`,
            from: '<b>읽는사이</b>에서',
          }),
        '글자만 있는 미리 보기, 알림 표',
      ],
    ],
  ],
  [
    '연필',
    '지금, 끝, 몇 번째인지를 표시해요.',
    [
      [
        '표시',
        'Mark',
        '표식과 말을 함께 써요. 색만으로 뜻을 전하지 않아요.',
        () =>
          `<div class="exs">${mark('now', '지금 할 일')}${mark('done', '끝났어요')}${mark('wait', '기다리는 중')}${mark('warn', '확인해 주세요')}${mark('lock', '정식 멤버만')}</div>`,
        'badge 74곳, 색 점 41곳',
      ],
      [
        '동그라미와 도장',
        'PencilCircle, Stamp',
        '참석 의사는 멤버가 치는 동그라미, 출석은 호스트가 찍는 도장이에요. 둘은 다른 일이라 모양도 달라요.',
        (c) =>
          `<div class="exs">${ex('참석 의사', circle(RSVP, c.db.rsvp, 'rsvp'))}${ex('출석 확인', table(['doyun', 'yujin'], { f: 84, mf: 70, act: 'stampdemo', stamp: (p) => ((c.db.sd || { doyun: 1 })[p] ? '출석' : '') }))}</div>`,
        '세 칸 단추, 참석/불참 전환 단추',
      ],
      [
        '바를 정과 책갈피',
        'Tally, ReadingRibbon',
        '표는 다섯씩 묶어 세고, 읽은 만큼은 밑줄이 그어져요.',
        (c) =>
          `<div class="exs">${ex('세 표', tally(3))}${ex('일곱 표', tally(7))}<figure class="ex" style="flex:1;min-width:220px"><div style="padding-bottom:12px">${read(c.db.read)}</div><figcaption>62퍼센트 읽음</figcaption></figure></div>`,
        '진행률 막대, 숫자 상자',
      ],
    ],
  ],
  [
    '함께 쓰는 것',
    '모든 화면이 나눠 써요.',
    [
      [
        '단추와 링크',
        'Action',
        '주홍 단추는 한 화면에 하나예요. 다른 중요한 일은 테두리 단추, 나머지는 밑줄 링크예요.',
        () =>
          `<div class="exs mid">${btn('질문 쓰기', { kind: 'red', icon: 'pen', act: 'noop' })}${btn('초안으로 두기', { act: 'noop' })}${btn('작은 단추', { sm: 1, act: 'noop' })}${link('기록 읽기', { act: 'noop' })}${link('밑줄 남기기', { icon: 'plus', act: 'noop' })}</div><div class="sts">${[
            ['', '기본'],
            ['hover', '올렸을 때'],
            ['focus', '키보드로 왔을 때'],
            ['press', '누르는 동안'],
          ]
            .map(([k, l]) =>
              ex(l, `<span class="st-${k || 'rest'}">${btn('보내기', { kind: 'red', act: 'noop' })}</span>`),
            )
            .join('')}${ex('보내는 동안', btn('보내는 중', { kind: 'red', off: 1 }))}</div>`,
        'btn 194곳, 한 화면에 주홍 넷',
      ],
      [
        '구획과 줄',
        'Section, Row',
        '줄 하나에 제목, 덧붙임, 지금 상태, 갈 곳이 순서대로 들어가요.',
        () =>
          sec(
            '모임 전에 챙길 것',
            rows(
              row({
                t: '화상 모임 링크가 비어 있어요',
                s: '넣으면 멤버 화면에 들어가기 단추가 생겨요',
                end: mark('warn', '넣기'),
                act: 'noop',
              }),
              row({ t: '하루 전 알림', s: '모임 전날 모두에게 나가요', end: mark('done', '켜 둠'), act: 'noop' }),
            ),
          ),
        'rm- 줄 모양 여러 가지',
      ],
      [
        '분류',
        'Tabs',
        '화면의 큰 문장 아래에만 놓아요. 방향키로도 옮겨요.',
        (c) =>
          tabs(
            [
              ['q', '질문', { act: 'tabdemo', v: 'q', n: 14 }],
              ['l', '한줄평', { act: 'tabdemo', v: 'l', n: 7 }],
              ['r', '서평', { act: 'tabdemo', v: 'r', n: 3 }],
            ],
            c.db.td || 'q',
          ),
        '모양이 다른 탭 다섯 가지',
      ],
      [
        '입력',
        'Field',
        '이름은 위에, 선은 하나예요. 틀리면 선이 굵어지고 바로 아래에 이유를 적어요.',
        () =>
          `<div class="cols">${field('책 제목', { val: '여행의 이유' })}${field('화상 모임 링크', { val: 'zoom.example', bad: '주소가 https로 시작해야 해요.' })}</div>`,
        '브라우저 기본 입력칸',
      ],
      [
        '고르기와 켜고 끄기',
        'Choice, Switch',
        '하나를 고를 때는 동그라미, 여러 개는 네모, 바로 적용되는 것은 켬과 끔이에요.',
        (c) =>
          `<div class="cols"><div>${opt('온라인', { on: (c.db.where || 'on') === 'on', act: 'where', v: 'on', s: '멤버 화면에 들어가기 단추가 생겨요' })}${opt('한곳에 모여서', { on: c.db.where === 'off', act: 'where', v: 'off', s: '주소와 찾아오는 길을 적어요' })}</div><div>${opt('이번 모임에도 함께', { sq: 1, on: 1 })}<div class="row"><span class="grow t3">이메일로 받기</span>${sw(c.db.mailAll ?? 1, { act: 'mailAll', label: '이메일로 받기' })}</div></div></div>`,
        '기본 선택 상자 17곳',
      ],
      [
        '달력',
        'Calendar',
        '날짜는 한국어로 보고 눌러서 골라요. 지난 날은 고를 수 없어요.',
        (c) => `<div style="max-width:440px">${cal(2027, 1, c.db.day || 27, { min: 4, act: 'day' })}</div>`,
        '브라우저 날짜 창 5곳',
      ],
      [
        '창과 알림 줄',
        'Dialog, Toast',
        '되돌리기 어려운 일만 창으로 물어요. 끝난 일은 아래에 잠깐 알려요.',
        () =>
          `<div class="btns">${btn('창 열기', { act: 'layer', v: 'leave' })}${btn('알림 줄 보기', { act: 'toast', v: '질문을 저장했어요' })}</div>`,
        'dialog 21곳',
      ],
      [
        '문제와 빈자리',
        'Notice, Empty',
        '무엇이 안 됐는지, 쓰던 글은 어떻게 됐는지, 다시 할 일 하나를 적어요.',
        () =>
          `${alertLine('질문을 저장하지 못했어요.', '쓰던 글은 이 화면에 그대로 있어요.', btn('다시 저장', { sm: 1, act: 'noop' }))}${empty('catsleep', '아직 받은 편지가 없어요.', '모임 소식과 피드백이 도착하면 여기에 쌓여요.')}`,
        '빈 화면마다 다른 문구',
      ],
    ],
  ],
  [
    '묶음',
    '부품 몇 개가 늘 같이 다니는 자리예요. 화면을 새로 그릴 때 여기에서 먼저 골라요.',
    [
      [
        '첫머리',
        'LeadIn',
        '화면을 여는 문장 하나, 할 일 하나, 그림 하나예요. 탭 화면은 크게, 갈라져 나온 화면은 돌아갈 곳과 함께 작게 써요. 그림은 바로 아래 먹선 위에 서요.',
        () =>
          `<div class="exs wide">${ex('탭 화면', leadIn({ big: 1, say: `오늘 ${u('저녁 8시')}에<br>만나요.`, sub: '질문 여덟 개가 모였어요.', acts: [btn('모임 들어가기', { kind: 'red', icon: 'video', act: 'noop' })], art: 'caller' }) + '<i class="floor"></i>')}${ex('갈라져 나온 화면', leadIn({ back: '이번 모임', go: '', say: '여덟 번째 모임에서<br>무엇을 물어볼까요?', sub: '질문 두 개를 남겨요. 모임이 열리면 이 순서로 이야기해요.', art: 'crowpen' }) + '<i class="floor"></i>')}</div>`,
        'MeetingHeading, PollHeading, header 모양 25가지',
      ],
      [
        '쓰는 책상',
        'WriteDesk',
        '왼쪽은 줄 노트, 오른쪽은 곁에 두고 보는 것이에요. 휴대폰에서는 쓰는 곳이 먼저 와요.',
        () =>
          writeDesk(
            ruled({ act: 'noop', label: '질문', val: '이름을 잃은 물고기는 자유로워졌을까요?', rows: 3 }),
            `<div><h2>먼저 온 질문</h2>${slip(Q[0], { tight: 1 })}${slip(Q[2], { tight: 1 })}</div>`,
          ),
        '화면마다 따로 놓인 textarea 17곳',
      ],
      [
        '편지 책상',
        'MailDesk',
        '왼쪽에서 고르면 오른쪽 편지가 바로 바뀌어요. 휴대폰에서는 고르기, 편지, 보내기 순서로 읽혀요.',
        (c) =>
          mailDesk(
            `<div>${opt('참석할 수 있는지 묻기', { on: c.db.md !== 'n', act: 'mddemo', v: 'a' })}${opt('다음 책 알리기', { on: c.db.md === 'n', act: 'mddemo', v: 'n' })}</div>`,
            [
              mailSee('이렇게 도착해요'),
              letter({
                to: '이수현 님께',
                art: 'crowmail',
                c: 'mint',
                body: `<h3 class="t2" style="margin:26px 0 10px">${c.db.md === 'n' ? '아홉 번째 책은<br>여행의 이유예요.' : '30일 저녁 8시에<br>올 수 있나요?'}</h3><p class="body">${c.db.md === 'n' ? '1월 27일 수요일에 만나요.' : '못 와도 괜찮아요. 알려 주시면 자리를 비워 둘게요.'}</p>`,
              }),
            ],
            {
              cls: 'in-demo',
              end: `<div class="btns">${btn('보내기', { kind: 'red', icon: 'letter', act: 'noop' })}</div>`,
            },
          ),
        'ManualNotificationPreviewPanel, 글자만 있는 미리 보기',
      ],
      [
        '후보 책장',
        'Ballot',
        '표, 책, 이름이 같은 높이에 놓여요. 멤버는 책을 눌러 한 표를 주고, 호스트는 투표가 끝난 뒤 같은 책장에서 하나로 정해요.',
        (c) =>
          ballot(
            [
              ['voice', 1],
              ['light', 1],
              ['trip', 1],
            ].map(([b, n]) => ({ b, n: n + ((c.db.bd || 'trip') === b ? 1 : 0), mine: (c.db.bd || 'trip') === b })),
            { count: 1, vote: 'balldemo' },
          ),
        '제목과 표 막대만 있는 후보 목록(.poll-list)',
      ],
      [
        '한 장 화면',
        'OnePage',
        '잠겼거나, 비었거나, 아직 없는 화면이에요. 왜 그런지와 지금 갈 수 있는 곳을 한 번에 말해요.',
        () =>
          onePage(
            'catsleep',
            `아직 열린<br>${u('투표가 없어요.')}`,
            '김서우 님이 후보를 올리면 여기에서 고를 수 있어요.',
            btn('함께 읽은 책 보기', { act: 'noop' }),
          ),
        'EmptyState 등 빈 화면 부품 7가지, empty 클래스 14가지',
      ],
      [
        '일어날 일',
        'Effects',
        '되돌리기 어려운 창 안에 써요. 붉은 그림은 바뀌는 것, 체크는 그대로인 것이에요.',
        () =>
          `<div style="max-width:520px">${effects([
            ['lock', '참석 의사와 질문을 더 고칠 수 없어요.'],
            ['lock', '다시 열 수 없어요.'],
            ['', '아무것도 공개되지 않고 알림도 나가지 않아요.'],
          ])}</div>`,
        'HostConfirmation, LifecyclePolicyDialog 안의 설명 문단',
      ],
      [
        '기간 고르기',
        'PeriodPick',
        '해나 회차처럼 같은 화면의 기간만 바꿀 때 써요. 화면을 나누는 것은 분류예요.',
        (c) =>
          `<div class="years" role="group" aria-label="연도">${[2026, 2025].map((y) => `<button type="button" aria-pressed="${(c.db.yd || 2026) === y}"${on({ act: 'yrdemo', v: y })}>${y}년</button>`).join('')}</div>`,
        '책장과 결산에 따로 만든 연도 단추',
      ],
    ],
  ],
]
ACTS.mddemo = (c, v) => {
  c.db.md = v
}
ACTS.balldemo = (c, v) => {
  c.db.bd = v
}
ACTS.yrdemo = (c, v) => {
  c.db.yd = +v
}
ACTS.stampdemo = (c, v) => {
  const s = c.db.sd || (c.db.sd = { doyun: 1 })
  s[v] = !s[v]
}
ACTS.tabdemo = (c, v) => {
  c.db.td = v
}
ACTS.mvAgain = (c) => {
  c.db.mv = !c.db.mv
}
const LAYOUTS = [
  ['펼침면', '왼쪽은 모임, 오른쪽은 나. 두 쪽을 함께 봐야 할 때 써요.', ['m-now', 'm-session', 'h-new', 'h-review']],
  ['목록', '찾거나 훑어볼 때 써요. 지금 할 일이 맨 위에 있어요.', ['h-sessions', 'h-closing', 'm-inbox', 'm-archive']],
  ['읽기', '한 단으로 길게 읽을 때 써요. 한 줄은 서른다섯 자 안팎이에요.', ['m-feedback', 'm-change', 'm-write']],
  ['무대', '여럿이 같은 문장을 볼 때만 책의 천 색이 화면을 덮어요.', ['h-round', 'm-round']],
]
/* 쓰는 화면: 모든 화면의 모든 상태를 글자로 그려 보고 부품이 나오는지 센다 */
const USES = {
  BookCover: 'cover',
  BookSpineBookshelf: 'spine|shelf',
  SessionRail: 'rail',
  ReaderPortrait: 'face|av',
  Table: 'table',
  Slip: 'slip',
  LinedPage: 'lined',
  Letter: 'letter',
  Mark: 'mark',
  PencilCircleStamp: 'circle|stamp',
  TallyReadingRibbon: 'tally|read',
  Action: 'btn|link',
  SectionRow: 'sec|row',
  Tabs: 'tabs',
  Field: 'field',
  ChoiceSwitch: 'opt|switch',
  Calendar: 'cal',
  DialogToast: 'dialog',
  NoticeEmpty: 'alert|empty',
  LeadIn: 'lead-in',
  WriteDesk: 'desk',
  MailDesk: 'mail-desk',
  Ballot: 'ballot',
  OnePage: 'one-page',
  Effects: 'effects',
  PeriodPick: 'years',
}
let USED
const used = () => {
  if (USED) return USED
  USED = {}
  const all = {}
  for (const id of shown())
    all[id] = statesOf(SCREENS[id])
      .map(([, time, kv]) => {
        const db = setKV(Object.assign(fresh(), { time }), kv),
          c = {
            db,
            id,
            get time() {
              return db.time
            },
            go() {},
            A: { was: [], o: {}, el: document.createElement('div'), sync() {}, say() {} },
          }
        try {
          return f1(SCREENS[id].view(c)) + (db.layer && LAYER[db.layer[0]] ? LAYER[db.layer[0]](c, db.layer[1]) : '')
        } catch {
          return ''
        }
      })
      .join('')
  for (const [k, re] of Object.entries(USES)) {
    const r = new RegExp(`class="(?:${re})[ "]`)
    USED[k] = Object.keys(all).filter((id) => r.test(all[id]))
  }
  return USED
}
const usedIn = (k) => {
  const ids = used()[k]
  if (!ids) return ''
  const n = ids.length,
    all = shown().length
  return `<div class="used"><h4>${n === all ? `모든 화면 ${all}곳` : `화면 ${n}곳`}에서 써요</h4>${
    n && n <= 16
      ? ['host', 'member']
          .map((r) => {
            const mine = ids.filter((id) => SCREENS[id].role === r)
            return mine.length
              ? `<p><b>${roleName[r]}</b><span>${mine.map((id) => `<a href="#screen/${id}">${SCREENS[id].name}</a>`).join('')}</span></p>`
              : ''
          })
          .join('')
      : ''
  }</div>`
}
const partsHTML =
  () => `<section class="open"><h1>부품 ${PARTS.slice(1, -1).reduce((a, g) => a + g[2].length, 0)}개와 묶음 ${PARTS.at(-1)[2].length}개를<br>화면 ${shown().length}개가 나눠 써요.</h1><p>이름, 쓰는 때, 지금 코드에서 대신하는 것을 함께 적었어요. 여기 보이는 것은 시안에서 실제로 움직이는 부품이에요.</p></section>
  <div class="pgrid"><nav class="idx" aria-label="부품 목록">${PARTS.map(([g, , ps]) => `<h2>${g}</h2>${ps.map((p) => `<button type="button" data-jump="${p[1].replace(/\W+/g, '')}">${p[0]}</button>`).join('')}`).join('')}<h2>틀</h2><button type="button" data-jump="layouts">화면 틀 네 가지</button></nav><div>
  ${PARTS.map(([g, lead, ps], x) => `<section class="pg"><h2>${g}</h2><p class="bd-lead">${lead}</p>${ps.map((p, y) => `<article class="part" id="${p[1].replace(/\W+/g, '')}"><div><h3>${p[0]}</h3><p class="code">${p[1]}</p><p class="cap">${p[2]}</p><p class="old">지금 코드: ${p[4]}</p></div><div><div class="demo" data-g="${x}" data-p="${y}"></div>${usedIn(p[1].replace(/\W+/g, ''))}</div></article>`).join('')}</section>`).join('')}
  <section class="pg" id="layouts"><h2>틀</h2><p class="bd-lead">화면 폭은 1180으로 같고, 제목의 왼쪽 끝도 모두 같은 자리예요.</p><div class="tpl">${LAYOUTS.map(([n, d], k) => `<div><h3>${n}</h3><p class="cap">${d}</p><div class="tpl-in" data-l="${k}"></div></div>`).join('')}</div></section>
  <section class="pg"><h2>옮기는 순서</h2><p class="bd-lead">지금 호스트와 멤버 화면에는 옛 rm- 클래스가 파일 91개에 937번 쓰여요. 새 스타일은 그 위에 덧씌워져 있어요.</p><div class="moves">${[
    ['먼저', '기준과 연필', '색, 글자, 선, 표시를 디자인 시스템 패키지로 옮겨요. 화면은 아직 그대로예요.'],
    ['다음', '책과 얼굴', 'BookCover와 ReaderPortrait를 넓히고 책장, 탁자, 회차 여섯 단계를 더해요.'],
    [
      '그다음',
      '한 회차의 화면',
      '모임 운영, 이번 모임, 출석, 마감, 전달을 한 번에 바꿔요. 흐름이 이어진 화면이라 나누면 어색해져요.',
    ],
    [
      '끝으로',
      '나머지와 정리',
      '기록, 내 공간, 설정을 바꾼 뒤 rm-, btn, badge, eyebrow와 데스크톱·모바일로 나뉜 화면을 지워요.',
    ],
  ]
    .map(([a, b, w]) => `<div><p class="from">${a}</p>${i('next')}<p class="to">${b}</p><p class="why">${w}</p></div>`)
    .join('')}</div></section></div></div>`
const partsRun = () => {
  $$('.demo').forEach((e) => {
    const p = PARTS[e.dataset.g][2][e.dataset.p]
    mount(e, 'part', fresh(), { raw: p[3] })
  })
  const rgb = (x) => (x.match(/[\d.]+/g) || []).slice(0, 3).map(Number),
    lum = (x) => {
      const [r, g, b] = rgb(x).map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
  $$('[data-tok]').forEach((e) => {
    const v = getComputedStyle(e).getPropertyValue(e.dataset.tok).trim().toUpperCase(),
      a = lum(getComputedStyle(e.querySelector('i')).backgroundColor),
      b = lum(getComputedStyle(e.closest('.app')).backgroundColor),
      k = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
    e.querySelector('code').innerHTML = v + (/^--(ink|red)/.test(e.dataset.tok) ? `<br>대비 ${k.toFixed(1)}` : '')
  })
  $$('.tpl-in').forEach((e) =>
    e.replaceChildren(
      ...LAYOUTS[e.dataset.l][2]
        .filter((id) => SCREENS[id])
        .slice(0, 2)
        .map((id) => tile(id)),
    ),
  )
  $$('[data-jump]').forEach((b) => {
    b.onclick = () =>
      document
        .getElementById(b.dataset.jump)
        ?.scrollIntoView({
          block: 'start',
          behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
        })
  })
}
draw()
