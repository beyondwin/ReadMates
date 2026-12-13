# 이식 현황과 검증

진행 순서는 [B 시안 이식 플랜](PARITY-PLAN.md)을 따른다. 아래 표는 B 시안과 제품 경로의 대응 관계다. 같은 경로에서도 모임 유무와 권한, 저장 상태에 따라 화면이 달라진다. 시안과 비교할 때는 각 상태에서 읽을 내용과 다음 행동을 따로 확인한다. [R1 복구](ADMIN.md)는 첫 호스트를 위한 흐름이고 X2의 참여자 한줄평과 X3의 독자 초상은 적용했다. X1의 동의 목록, X3의 밑줄과 결산, 소유자의 운영 조치를 적용했다. 투표와 누적 AI 회고, 모임 진행 표시는 설계 제안이다. 시안의 해시, 예시 데이터와 역할 전환은 제품 라우트에 포함하지 않는다.

**독자·호스트 화면과 운영 조회 개선의 ADR 영향 · none** — 기존 클럽 범위와 공개 조건, 저장 및 발송 규칙을 유지한다.

**첫 호스트 복구의 ADR 영향 · new** — [ADR-0075](../../docs/development/adr/0075-first-host-recovery.md)에서 복구 권한과 동일 초대 재발송을 정한다. [ADR-0073](../../docs/development/adr/0073-reader-surfaces.md)과 [ADR-0074](../../docs/development/adr/0074-admin-workflows.md)를 유지한다. 새 권한이나 저장 규칙은 제품 구현 전에 [ADR 인덱스](../../docs/development/adr/README.md)에서 한 결정씩 검토한다.

**알림 재처리의 ADR 영향 · new** — [ADR-0077](../../docs/development/adr/0077-notification-replay-outcome.md)은 마지막 재처리와 발송 상태의 연결 범위를 정한다. AI·지원·도메인·호스트 여정은 기존 권한과 공개 정책을 유지한다.

**목록·운영·개인 기록의 ADR 영향 · new** — [목록 동의](../../docs/development/adr/0080-club-directory.md), [운영권](../../docs/development/adr/0081-club-stewardship.md), [내 밑줄](../../docs/development/adr/0082-private-passages.md), [연간 결산](../../docs/development/adr/0083-reading-year.md)의 경계를 [브라우저 검사](../../front/tests/e2e/reading-continuity.spec.ts)로 확인한다.

## 회차 상세와 피드백

ADR 영향은 `none`이다. [독자 초상](../../docs/development/adr/0076-reader-portraits.md)과 기존 응답의 클럽별 표시 이름을 사용한다. 개발 예시에서는 클럽의 첫 표시 이름을 예시 독자의 이름과 맞춘다. 실제 클럽의 프로필을 변경하거나 이름으로 계정을 추측하지 않는다.

- [회차 상세](../../front/features/archive/ui/member-session-detail-page.tsx)는 `#detail/3`과 `#guestRecord`가 한 구조를 쓴다. 저장된 요약의 첫 문장이 길면 본문으로 유지한다. 질문별로 초상과 이름, 원문을 표시한다. 앱의 `M/sessions/:sessionId#questions`와 이전 `M/sessions/:sessionId#mobile-questions` 링크는 나머지 질문까지 펼친다. 별도 개인 질문은 섞지 않는다.
- 한줄평은 본인 기록과 함께 남긴 글을 구분한다. 공유 목록의 글을 이름이나 본문만으로 내 글이라고 판단하지 않는다. 실제 다음 회차를 알 수 없을 때는 목록으로 연결한다. 출석·진행 상태와 호스트의 편집 경로는 본문 끝에 둔다.
- [게스트 안내](../../front/features/guest-browse/ui/guest-navigation-dialog.tsx)는 문서 유무와 세부 정보를 노출하지 않는다. [피드백 문서](../../front/features/feedback/ui/feedback-document-page.tsx)는 모임 전체를 먼저 열고 발언자를 선택하면 대화 근거를 접거나 펼칠 수 있다. 문서에 계정 연결 정보가 없으면 자동으로 내 발언을 고르지 않는다. 인쇄에는 접힌 내용도 포함한다.

## 화면과 제품 경로 대조표

`C`는 `/clubs/:clubSlug`, `M`은 `C/app`, `H`는 `M/host`, `A`는 `/admin`이다. 같은 행의 시안은 페이지 안의 탭·대화상자·실패 예시를 포함한다. 한 행의 모든 상태에 새 라우트를 만들 필요는 없다.

| 작업 | 시안 식별자 | 제품 진입점과 동작 |
| --- | --- | --- |
| 공개 | `#public` `#wave` `#forest` | `/`, `C`, `C/about`, `/about`. 클럽 소개와 공개 기록, 게스트 입구. 복수 목록은 X1 |
| 공개 | `#records` `#record` `#dispatch` | `C/records`, `C/sessions/:sessionId` 및 기존 비범위 경로. 게시된 공개 본문과 허용된 발췌만 표시 |
| 접근 | `#invite` `#invalid` `#login` `#recovery` `#authError` | 초대 링크, `/login`, `/reset-password/:token`, `/auth/error`. 실패해도 대상 클럽과 안전한 복귀 경로 유지 |
| 공개 | `#living` | `/living-archive-preview`의 추가 시안. 공개된 기록만 책등과 펼친 책에 배치하고 원문과 기록 목록으로 연결한다. |
| 접근 | `#guestCurrent` | `M/session/current`의 게스트용 추가 시안. 이번 모임의 책과 일정, 참석 독자, 열람이 허용된 질문과 서평을 표시한다. 개인 진도와 작성 도구는 표시하지 않는다. |
| 접근 | `#guestSpace` `#guestRecord` `#guestFeedback` | 로그인 전 `M/me`와 `M/me/records`는 같은 안내 화면을 사용한다. `M/archive?view=report`에서는 문서 내용을 표시하지 않는다. |
| 접근 | `#guest` `#viewer` `#pending` `#waiting` | `M`, `M/pending`, `/app/pending`. 익명 둘러보기, 로그인한 열람자, 승인 대기와 재조회 구분 |
| C1 | `#switcher` `#night` `#suspended` `#unjoined` | `/app`, `M`. 명시적 전환, 소속 없음, 정지 상태를 각각 처리 |
| M1 | `#betweenMeetings` | `M`에 열린 회차가 없으면 예정 도서, 이전 모임의 질문이나 문장과 기록을 안내한다. 호스트는 다음 회차를 만들 수 있다. 현재 회차 조회 실패 시 재시도를 먼저 제공한다. |
| M1 | `#home` `#current` `#board` `#write` | `M`, `M/session/current`. 질문 넘기기와 모아보기, 준비·참석·진행률·질문 수정. `?panel=write`는 한 번에 한 질문을 편집하고 `?panel=board`는 작성자와 질문을 함께 표시한다. 임시 저장은 현재 탭에서 이어 쓰는 용도다. 별도 쪽수 필드가 없어 [질문 끝의 쪽수](../../front/shared/model/question-page.ts)를 읽고 쓸 때 분리한다. |
| M1 | `#lines` `#reviews` | `M?panel=lines`에서 이번 모임의 공유 글을 읽고 바로 작성한다. 닫은 초안은 `M/session/current?panel=after`에서 이어 쓴다. 긴 서평은 `?panel=reviews`에서 읽는다. |
| M2 | `#archive` `#list` `#detail` `#notes` | `M/archive`, `M/sessions/:sessionId`, `M/notes`. 검색 열기와 닫기, 책등과 목록 전환, 상세에서 목록으로 복귀, 모임·글 종류별 노트와 빈 상태 |
| M2 | `#feedbackList` `#myQuestions` `#myReviews` | `M/archive?view=report`, `?view=questions`, `?view=reviews`. 모임 피드백은 문서로, 내가 쓴 글은 해당 회차의 질문·서평 구역으로 연결한다. |
| M2 | `#me` `#mine` `#settings` `#inbox` `#alerts` | `M/me`, `M/me/records`, `M/me/settings`, `M/notifications`, `M/notifications/settings`. 내 기록에서 최근 질문과 서평을 먼저 읽고 책별 기록으로 이어진다. 질문과 서평 한쪽의 조회가 실패해도 다른 글을 유지한다. 내 공간에는 열람 가능한 최신 피드백을 연결한다. 설정에서 클럽별 이름과 초상 편집 화면으로 각각 들어갈 수 있다. |
| F1 | `#report` `#feedback` `#follow` `#print` | `M/feedback/:sessionId` 및 `/print` 하위 경로. 참여자가 여러 명인 문서는 첫 사람부터 보여 준다. 로그인한 독자와 동일인이라고 추정하지 않는다. 모임 전체를 누르면 관찰 메모와 전체 문서가 열린다. 인쇄에는 현재 선택과 관계없이 모든 참여자가 포함된다. |
| M2 | `#portrait` | ADR 영향 new · [ADR-0076](../../docs/development/adr/0076-reader-portraits.md). `M/me` → 프로필 편집 → 독자 초상. 선택 완료 후 변경사항 저장으로 이름과 함께 반영한다. |
| X3 | `#passages` `#year` | `M/me/reading`과 `?view=year`. 소속별 밑줄, 질문 초안으로 복사, 연도별 회차, 내 기록 내려받기 |
| 확장 | `#growth` `#poll` | 누적 AI 회고와 투표는 제안이다. 미연결 진입점은 숨긴다. |
| H1 | `#host` `#members` `#invitations` `#send` | `H` 및 `members`, `invitations`, `notifications`. 신청 승인, 초대 생성·회수, 대상 확인 후 공지 |
| H1 | `#sessions` `#create` `#edit` `#round` | `H/sessions`, `new`, `:sessionId/edit`. 책과 회차, 날짜, 기록 상태, 다음 작업을 먼저 보여 준다. 일정·공개 범위를 펼쳐 장소와 수정 시각을 확인한다. 진행 중 질문 표시는 X3 |
| H2 | `#closing` `#publish` `#document` | `H/sessions/:sessionId/closing`, `feedback-document` 미리보기와 기존 기록 편집 흐름. 완료한 작업은 결과를 남기고 다음 작업의 버튼을 한 번만 보여 준다. 마감·공개·AI 확정을 구분한다. |
| A1 | `#admin` `#clubs` `#club` | `A/today`, `A/clubs`, `A/clubs/:clubId`. 작업에서 대상 클럽까지 연결 |
| A1 | `#health` `#deliveries` `#jobs` | `A/health`, `A/notifications`, `A/ai-ops`. 성공률은 기준 미만, 대기 건수는 기준 이상일 때 주의·위험을 표시한다. 발송 실패는 대상을 확인하고, AI가 꺼진 환경에서는 설정만 다시 확인한다. |
| A1 | `#support` `#audit` `#analytics` | `A/support`, `A/audit`, `A/analytics`. 지원 범위, 변경 이력, 기간 집계 |
| Q1 | `#empty` `#many` `#loading` `#offline` `#forbidden` `#timeout` `#missing` | 해당 화면 안에서 첫 질문, 장문, 로딩, 연결 실패, 권한 제한, 저장 실패, 찾을 수 없음을 재현 |
| Q1 | `#guide` `#index` `#parity` | 검토 전용. 미리보기의 역할 전환과 시안 목록을 제품 메뉴에 넣지 않는다. |

라우트 근거는 [공개](../../front/src/app/routes/public.tsx), [인증](../../front/src/app/routes/auth.tsx), [멤버](../../front/src/app/routes/member.tsx), [호스트](../../front/src/app/routes/host.tsx), [플랫폼](../../front/src/app/routes/admin.tsx)이다. `#night/home` 등 두 번째 클럽의 파생 화면은 동일한 제품 라우트에 다른 슬러그를 적용한다.

## 같은 주소의 상태별 비교

- 모임이 열려 있으면 `#home`, 회차 사이에는 `#betweenMeetings`와 비교한다. 예정 도서도 지난 기록도 없는 첫 방문, 일부 조회 실패와 권한 제한은 각기 다른 상태다.
- [책등](../../front/features/archive/ui/reading-shelf.tsx)에서 목록을 누르면 `?view=sessions`로 이동한다. [목록](../../front/features/archive/ui/archive-page-shell.tsx)은 같은 반응형 구조를 쓴다. 검색은 불러온 항목에 적용한다. 클럽·사용자·목록별 검색어는 메모리에만 둔다. 상세에서 돌아올 때 검색어와 선택한 책을 확인한다.
- 게스트에게는 개인 탭을 제공하지 않는다. 피드백 주소로 직접 들어가면 열람 조건과 모임 기록으로 돌아갈 길을 제공한다. 공개 사이트 게시 여부와 회차 마감 상태는 서로 다른 문구를 쓴다.
- 새 모임은 기본 정보부터 시작한다. 편집기의 명시적 탭과 기존 AI·JSON 작성 링크를 보존한다. 초대와 공지는 대상 확인 후 생성하거나 발송한다.
- [AI 작업](../../front/features/platform-admin/route/admin-ai-ops-data.ts)은 설정을 먼저 조회한다. 비활성 상태와 확인 실패를 구분하고, 활성화가 확인되기 전에는 비용과 작업 목록을 요청하지 않는다. [이용 분석](../../front/features/platform-admin/ui/admin-analytics-overview.tsx)은 측정값이 있는 지표의 그래프와 모든 지표의 날짜별 표를 제공한다. 데이터 부족과 측정 불가를 0으로 합산하지 않는다.

## 공개 범위는 세 곳에서 따로 확인한다

| 판단 | 기준 | 확인 화면 |
| --- | --- | --- |
| 플랫폼 홈 목록 | 활성·공개·호스트 동의를 모두 확인한 클럽의 이름·주소·한 줄 소개만 반환 | 목록에서 숨겨도 허용된 직접 주소와 소속은 보존 |
| 게스트 앱 | `HOST_ONLY`와 `GUEST_READABLE`을 구별하고 게스트 전용 조회 결과를 따른다. | 허용된 앱 목록과 상세, 차단된 직접 주소 |
| 공개 사이트 기록 | `PUBLISHED`와 `PUBLIC_RECORD`를 모두 충족하고 공개 조회가 반환한 기록만 표시한다. | 공개 목록, 상세, 숨김 뒤 이전 주소 재방문 |

`HOST_ONLY + PUBLIC_RECORD`는 허용되지 않는다. 마감 후 공개 설정을 저장한 상태와 실제 게시 완료를 구분한다. `CLOSED`만으로 공개 사이트에 올리지 않는다. 게스트 전용 응답에 계정·멤버 식별자, 이메일, 정확한 장소, 회의 접속 정보, AI 피드백을 담지 않는다. 공개 사이트에는 공개용으로 편집된 발췌만 전달한다. [노출 조합](../../server/src/main/kotlin/com/readmates/session/domain/SessionExposure.kt)과 [공개 조회 조건](../../server/src/main/kotlin/com/readmates/publication/adapter/out/persistence/JdbcPublicQueryAdapter.kt)을 함께 확인한다.

### 첫 회차의 원고 작성과 철회

ADR 영향은 `new`다. [게시 조건](../../docs/development/adr/0078-reviewed-publication.md)에 따라 검토한 버전과 수정 시각을 함께 보낸다. [직접 작성](../../front/features/host/ui/session-editor/session-record-draft-panel.tsx)과 [게시 확인](../../front/features/host/ui/session-editor/record-publication.tsx)은 기존 회차 참여자, 기록 버전과 공개 범위를 사용한다.

1. 회차를 마감하고 **기록 편집**에서 게스트 열람 여부를 선택한다. 사이트에 올릴 때만 **공개 기록에 게시**를 선택한다. 공개 요약과 참여자의 하이라이트 1~6개, 한 사람당 한 개의 한줄평, 피드백 문서를 작성한다. 빈 문서에는 v2 양식을 넣고 표시된 빈칸을 채울 수 있다.
2. **반영 검토**에서 작성자 표기와 범위를 확인한다. 마감 상태에서 반영한 뒤 멤버가 피드백을 열람할 수 있다. 알림 작성은 건너뛸 수 있다. 개요의 **게시 전 미리보기**는 현재 적용본의 요약과 발췌를 보여 준다. 확정 전에 클라이언트가 버전과 수정 시각을 재조회한다.
3. 게시 후 **게시 범위 변경**으로 들어가 **공개 기록에 게시**만 해제한다. 편집 중인 초안의 다른 변경도 함께 반영되므로 검토창에서 변경 항목을 확인하고 새 버전으로 반영한다. 회차는 게시 상태를 유지한다. 방문자가 목록·직접 주소·브라우저 기록으로 돌아와도 이전 원고가 보이지 않아야 한다. 게스트 앱에는 허용된 요약이 남는다.

[연속 시나리오](../../front/tests/e2e/club-publication.spec.ts)는 게시 직전 변경, 확인 취소와 철회 전후의 공개 응답도 검사한다. 재조회 후 다른 호스트가 회차나 원고를 바꾸면 게시 시 서버가 변경을 감지한다. 충돌 시 최신 원고를 다시 확인한다.

### 이번 모임의 한줄평

ADR 영향은 `new`다. [열람 조건](../../docs/development/adr/0079-session-lines.md)에 따라 열린 회차의 활성 참여자만 [한줄평 목록](../../front/features/member-home/ui/shared-lines.tsx)을 읽는다. [브라우저 검사](../../front/tests/e2e/next-reader.spec.ts)는 비공개 글 제외, 본인 표시, 다시 시도, 참여 제외, 긴 서평 이동과 클럽별 입력 복구를 다룬다. 목록의 [빠른 작성 창](../../front/features/current-session/ui/line-dialog.tsx)과 이번 모임에서 같은 편집기와 초안을 쓴다. 작성 창을 닫고 같은 탭에서 이어 쓰면 계정·클럽·회차가 같은 입력만 복구한다. 새로고침하면 메모리의 초안은 사라진다. 다른 회차가 열리면 이전 회차의 저장은 거절한다. 글자 수는 저장소의 500자 기준에 맞춘다.

## 운영 장부의 밀도와 권한

첫 화면은 ‘오늘의 운영’이다. 처음 세 건과 건수를 표시하고 ‘모두 보기’로 나머지를 펼친다. 직접 선택한 항목이나 유효한 상세 주소가 있을 때만 세부 내용을 조회한다. 해당 항목이 사라지면 다른 건을 자동으로 고르지 않는다. 문제 유형, 대상 클럽, 발생 시각, 상태, 다음 행동을 먼저 보여 준다. 목록에서 상세로 들어가면 같은 필터와 검색어로 복귀한다. 알림 전달 실패와 AI 지연은 별도 상세로 연결하고 읽던 항목을 식별할 수 있게 한다. 집계는 조회 기간과 기준 시점을 표기하고 원문은 표시하지 않는다.

| 작업 | OWNER | OPERATOR | SUPPORT |
| --- | --- | --- | --- |
| 운영 현황, 클럽, 상태, 알림, AI, 지원, 감사, 분석 조회 | 가능 | 가능 | 가능 |
| 클럽 생성·정보·공개 상태 변경, 도메인 준비 확인 | 가능 | 가능 | 제한 |
| 취소 가능한 AI 작업 강제 취소 | 가능 | 가능 | 제한 |
| 첫 호스트 복구·발송 실패 재시도 | 가능 | 제한 | 제한 |
| 지원 권한 발급·회수 | 가능 | 제한 | 제한 |

[권한표](../../front/features/platform-admin/model/platform-admin-permissions.ts)를 기준으로 서버 권한과 대상 상태를 함께 확인한다. 역할 전환은 시안 전용이다. 미지원 조작은 숨기고 직접 접근도 거절한다. 변경 확인창은 대상·기존값·새 값·영향·취소를 담는다. 성공하면 관련 행과 집계, 실제 감사 결과를 다시 읽고 실패하면 성공 표시를 만들지 않는다. 지원 만료, 이미 끝난 작업, 중복 회수, 권한 변경을 각각 시험한다.

호스트의 클럽 소개 동의는 `H`에서 처리한다. 관리자의 `publicVisibility` 변경과 별개다. 플랫폼 소유자는 `A/clubs/:clubId`에서 정지·복구·기존 호스트 이관을 확인한다. 첫 호스트 재발송은 서버가 발송 실패와 재시도 권한을 모두 확인한 경우에만 제공한다.

## 끝까지 걸어 볼 경로

| 검증 | 시작 → 조작 | 통과 기준 |
| --- | --- | --- |
| V1 · 첫 방문 | 공개 홈 → 소개 → 기록 → 게스트 → 초대 | 공개 결과와 게스트 결과가 각각 허용된 범위다. 만료 초대는 재요청 안내로 끝난다. |
| V2 · 클럽 변경 | 승인 대기 → 승인 후 재조회 → 클럽 A에서 작성 → B → A → 로그아웃 | 클럽명·역할·응답·초안이 섞이지 않는다. 로그아웃 뒤 뒤로 가기로 개인 본문이 보이지 않는다. |
| V3 · 움직임 | 참석 → 아직 미정 → 불참 → 참석. 질문과 한줄평을 왕복하고 긴 질문도 연다. | 선택 상태만 바뀌고 버튼과 인접 기준선은 1px 이내다. 포커스와 스크롤이 유지된다. |
| V4 · 실패 복구 | 한줄평 저장 중 연결 끊김 → 재시도 → 마감 또는 세션 만료 | 입력을 유지하고 중복 저장하지 않는다. 만료 후 같은 계정·클럽·회차인지 확인하고 다시 제출한다. |
| V5 · 회차와 피드백 | 다음 회차 작성 → 기존 회차 마감 → AI 검토 → 확정 → 멤버 읽기·인쇄 → 공개 원고 확인 | 대기·실패·근거 없음·중복 확정까지 구분한다. 게스트와 공개 기록에 피드백이 없다. |
| V6 · 플랫폼 | 알림·AI 문제 → 클럽 상세 → 허용된 조치 → 감사 → 오늘 | 세 역할의 조작 차이, 취소 시 무변경, 이미 처리된 작업과 지원 만료, 결과 갱신을 확인한다. |


## R1 구현 위치

| 책임 | 시작 파일과 검증 |
| --- | --- |
| 프런트 | [클럽 상세](../../front/features/platform-admin/route/admin-club-detail-route.tsx), [오늘의 운영](../../front/features/platform-admin/route/admin-today-route.tsx), [복구 API](../../front/features/platform-admin/api/first-host-api.ts), [조회 갱신](../../front/features/platform-admin/queries/refresh-admin-views.ts). 응답 검증과 클럽별 키, 확인 무효화, 실패 복구를 각각 검사한다. |
| 서버 | [클럽 관리](../../server/src/main/kotlin/com/readmates/club/adapter/in/web/PlatformAdminClubController.kt), [복구 서비스](../../server/src/main/kotlin/com/readmates/club/application/service/FirstHostService.kt), [저장소](../../server/src/main/kotlin/com/readmates/club/adapter/out/persistence/JdbcPlatformAdminClubAdapter.kt). 신규 개설과 기존 클럽 복구 명령을 구분한다. |
| BFF·저장 | 기존 동일 출처 `/api/bff/**`와 관리자 인증을 유지한다. 클럽 식별과 관리자 역할을 서버에서 다시 검증한다. V49에서 초대별 발송 결과를 추가한다. |
| 검증 | [관리자 진입](../../front/tests/e2e/admin-shell.spec.ts), [클럽 목록](../../front/tests/e2e/admin-clubs-triage.spec.ts), [개설 테스트](../../server/src/test/kotlin/com/readmates/club/application/service/PlatformAdminOnboardingServiceTest.kt)와 [첫 모임 인계](../../front/tests/e2e/admin-first-host.spec.ts), [MySQL 경합 테스트](../../server/src/test/kotlin/com/readmates/club/adapter/out/persistence/FirstHostRecoveryDbTest.kt)를 확인한다. |

## R2와 R3 검증 근거

| 흐름 | 확인 범위 |
| --- | --- |
| 알림 | [관리자 화면](../../front/tests/e2e/admin-notifications.spec.ts)에서 응답 유실, 조회 실패, 클럽 전환을 확인한다. [앱과 DB](../../front/tests/e2e/admin-replay-outcome.spec.ts)에서 새로고침과 이력 연결을, [발송 엔진](../../server/src/test/kotlin/com/readmates/notification/api/AdminNotificationReplayTransactionIntegrationTest.kt)에서 동시 처리·중단·후속 요청 결과 구분을 검증한다. 메일 전송은 테스트 대역이다. |
| AI | [운영자](../../front/tests/e2e/platform-admin-ai-ops.spec.ts)가 상태가 바뀐 작업을 취소하지 않는지 확인한다. [생성 통합 검사](../../server/src/test/kotlin/com/readmates/aigen/api/AiGenerateApiIntegrationTest.kt)는 모의 제공자와 Kafka·Redis·MySQL을 사용한다. 호스트 반영 전후 멤버 열람과 중복 반영, 자동 알림 미발송을 확인한다. |
| 지원과 주소 | [권한 이력](../../front/tests/e2e/admin-support.spec.ts)에서 확인 도중 만료를, [서버](../../server/src/test/kotlin/com/readmates/club/api/SupportAccessGrantControllerTest.kt)에서 만료 후 회수 거절을 확인한다. [도메인 등록](../../front/tests/e2e/admin-clubs-triage.spec.ts)은 요청 검토와 대표 주소 유지를 검증한다. |
| 독자와 호스트 | [회차 개설·초대·질문·마감](../../front/tests/e2e/google-auth-invite-flow.spec.ts)에서 Google 수락은 테스트 계정으로 대체한다. [기록 반영·멤버 열람·인쇄](../../front/tests/e2e/host-session-record-revisions.spec.ts)에서는 문서 반영과 알림 결정을 분리한다. |

## 검사 선택

[인수 기준](../../docs/development/acceptance-matrix.md)에서 R1은 역할·클럽·저장소·비동기 발송·UI 상태를 선택한다. 호스트 수락과 계정 전환은 인증과 OAuth, 목록 갱신은 커서, 공개 상태 보존은 게스트 DTO와 공개 노출을 추가한다. 회차 상태 자체는 바꾸지 않으며 첫 회차 진입까지 인접 회귀로 확인한다. 별도 DB와 포트를 사용하고 같은 테스트 출력이나 마이그레이션 번호를 동시에 쓰지 않는다.

**독립 시안** — `node design/next-reader/build.cjs` 뒤 `node design/next-reader/verify.cjs`, `node design/next-reader/rhythm.cjs`, `AXE=1 node design/next-reader/proof.cjs full`을 실행한다. 확인용 캡처는 검토본과 다른 폴더에 둔다.

**제품 변경 시** — `corepack pnpm --dir front test:e2e admin-`로 먼저 재현한다. 프런트 lint, typecheck, test, build, 전체 test:e2e와 test:ct:docker를 실행한다. 패키지 변경에는 `corepack pnpm design:check`를 추가한다.

**서버 변경 시** — `./server/gradlew -p server unitTest --tests '*PlatformAdminOnboardingServiceTest'`와 복구 전용 테스트부터 확인한다. `./scripts/server-ci-check.sh`와 `./server/gradlew -p server integrationTest`를 별도로 실행한다.

**중단 기준** — 대상과 권한을 재확인할 수 없거나 기존 초대와 발송 결과를 대조할 수 없으면 변경을 중단하고 다시 조회한다. 출시 전에는 중복 발급·발송 실패·권한 오류를 관찰할 수 있어야 한다. 출시 후 문제가 생기면 새 복구 동작을 멈추고 기존 초대와 처리 이력을 보존한 채 대조한다.
