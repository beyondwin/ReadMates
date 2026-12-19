# 리뉴얼 잔재 정리와 재발 방지 계획

- 작성일: 2026-12-17
- 상태: 진행 중. P0과 P1의 코드 변경을 마쳤다. 다음은 [출시 게이트](#출시-게이트)이며, P2부터는 리뉴얼 출시 뒤에 시작한다. 단계별 결과는 [진행 기록](#진행-기록)에 있다.
- 기준 커밋: `e869c38c2` (`main`)
- 근거 범위: 저장소 정적 조사와 일부 로컬 재현. 운영 DB, 배포 환경 변수, 외부 호출 로그는 확인하지 않았다. 독립 리뷰 결과는 [부록 D](#부록-d-독립-리뷰-반영-내역)에 있다.
- 폐기 조건: 모든 단계가 끝나거나 다른 계획으로 대체되면 남은 항목을 폐기 장부로 옮긴다. 이 파일과 [보고서 색인](README.md)의 행은 같은 변경에서 지운다.

## 결론

새 화면은 옛 구현을 대체하지 않고 그 위에 쌓였다. 파일을 한꺼번에 지우는 것만으로는 같은 일이 반복된다. 네 가지를 함께 진행한다.

1. **먼저 출시한다.** v2.5.1 이후 커밋 57개와 마이그레이션 V49~V59가 아직 릴리즈되지 않았다. 결함과 안전망만 처리해 리뉴얼을 출시하고, 대량 정리는 그 뒤에 시작한다. 정리 변경이 섞이면 문제가 생겼을 때 원인을 찾거나 되돌리기 어렵다.
2. **되돌리기 쉬운 것부터 지운다.** 호출자 없는 코드와 문서 → 구조 병합 → DB·API 계약 순이다.
3. **임시 호환에는 만료일을 둔다.** V45 호환 컬럼은 "한 릴리즈 유지"로 약속했지만 v2.2.0부터 v2.5.1까지 남았고, 지금도 주요 조회가 이 컬럼을 읽는다. 폐기 장부와 CI 검사로 같은 일을 막는다.
4. **새로 생기는 잔재를 자동으로 찾는다.** 확실한 것(정의 없는 변수, 버려지는 관측 이벤트, ADR 색인 불일치, 기한이 지난 호환 코드)은 CI에서 막는다. 오탐이 많은 죽은 코드와 미사용 CSS는 보고부터 시작한다.

## 현재 상태

| 영역 | 핵심 문제 | 근거 |
| --- | --- | --- |
| 결함 | 초대 목록이 첫 생성·취소 뒤 갱신되지 않는다. 숨김 클래스와 글자색 변수가 정의되지 않았다. 출시 후 이전 이미지로만 되돌리면 일부 화면이 실패한다. | D1~D6 |
| CSS | 옛 스타일 약 11,850줄 위에 새 스타일 약 6,400줄을 덮었다. 옛 파일은 리뉴얼에서 거의 바뀌지 않았다. | C1~C4 |
| 프런트엔드 | 이전 관리자 화면과 공개 셸, 실행되지 않는 라우트 분기가 남았다. | F1~F7 |
| 서버·DB | 공개 범위 컬럼이 이중으로 쓰이고, 호출되지 않는 알림 결정 게이트와 구 쓰기 API가 있다. | S1~S7 |
| 문서 | 라우트 표, 시각 방향, ADR 색인 설명이 현재 코드와 다르다. 안내 검사는 이 차이를 잡지 못한다. | M1~M8 |
| 운영·CI | 문서대로 동작하지 않는 롤백 경로가 있고, CI가 gitleaks를 설치하지 않는다. | O1~O8 |
| 저장소 | `redesign-v2`와 `backup/pre-trailer-fix`가 로컬에만 있다. | R1 |

## 진행 기록

2026-12-17 기준이며 로컬 브랜치에서 확인한 결과다.

| 작업 | 상태 | 남은 확인 |
| --- | --- | --- |
| P0 브랜치 보존 | 로컬 전용 브랜치와 stash를 비공개 bundle로 만들고 모든 ref의 복원을 확인 | bundle이 같은 디스크에 있다. 다른 저장 장치로 옮겨야 완료 |
| P0 gitleaks | 두 job에 설치 단계 추가. 네 경우를 fixture로 확인 | 설치 단계 자체는 CI에서 처음 실행됨 |
| P0 시각 기준 | 7개 검사를 실제 테마에서 렌더링 | 바뀐 기준 이미지를 사람이 확인 |
| P0 사전 점검 | 빠진 경로 추가 | 없음 |
| P1-1 초대 목록 | 수정. 리뷰에서 찾은 겹침 사례까지 실패 테스트를 먼저 추가 | 배포 뒤 실제 초대 생성·취소 확인 |
| P1-2 정의 없는 스타일 | 수정. 92개 화면의 전후 비교 | 사람이 화면을 확인 |
| P1-3 라우트 관측 | 빠진 패턴 22개와 관리자 클럽 상세를 수정하고, 등록된 모든 라우트를 검사 | 배포 뒤 지표 수집 확인 |
| P1-4 릴리즈 설명 | CHANGELOG `Unreleased`에 추가 | 버전을 정할 때 정식 항목으로 정리 |
| 출시 게이트 | V48→V59 업그레이드와 v2.5.1 복귀를 로컬에서 실행 | D6 처리, `v2.5.1..HEAD` 전체 검토, 서버 `integrationTest`, 운영 크기에서의 마이그레이션 시간, 배포 승인 |

**출시 전에 결정할 것 (D6):** 예행 중에 알림 발행 작업자가 등록되지 않는 문제를 찾았다. `NotificationEventRelayScheduler`의 `@ConditionalOnBean(Worker)`가 `Worker` Bean보다 먼저 평가된다. 알림과 Kafka를 모두 켜고 운영 이미지와 같은 배치로 실행해도, 현재 코드와 v2.5.1 모두 대기열의 알림을 발행하지 않았다. 이 조건은 v2.4.0부터 있었다. 임시 사본에서 조건만 빼면 작업자가 동작했다. 이 작업자가 대기열을 발행하는 유일한 경로다. 기존 `NotificationEventRelaySchedulerTest`는 `Worker` 설정을 먼저 등록해 실제 순서를 검사하지 못했다. 실제 환경의 대기열은 확인하지 않았다. 고치면 최근 24시간 안의 알림은 발송되고 더 오래된 알림은 만료 처리될 수 있으므로, 대기열을 먼저 확인하고 별도 변경으로 처리한다.

조건을 뺀 v2.5.1 사본에서는 대기 중인 `RSVP_PENDING` 알림이 섞인 배치는 전체가 실패해 정상 알림도 함께 멈췄다. D6을 고친 버전에서 이전 이미지로 되돌릴 때 같은 문제가 생길 수 있다.

독립 코드 리뷰의 지적 13건 중 11건을 반영했다. 관측 패턴은 BFF와 서버가 모두 등록 목록과 대조하고, 두 목록이 어긋나면 서버 계약 테스트가 실패한다. 목록 재조회 중 세션이 만료되면 로그인 화면으로 이동하는 동작은 앱 전체의 공통 처리이고 새 링크를 다시 발급할 수 있어 유지한다. 모바일 헤더 기준에 다중 클럽 상태를 추가하는 일은 P4-1에서 처리한다.

## 원칙

- **한 변경에는 한 종류만 담는다.** 결함 수정, 삭제, 구조 변경, 화면 변경을 같은 PR에 섞지 않는다.
- **삭제 전에 호출자를 다시 찾는다.** SPA, Functions, 서버, 스크립트, 워크플로, 문서, E2E와 문자열로 만든 이름까지 확인한다. 부록의 추정 수치를 삭제 근거로 쓰지 않는다.
- **삭제하는 코드의 테스트도 함께 지운다.** 살아 있는 동작을 검증하던 사례는 실제 모듈로 옮긴다.
- **적용된 마이그레이션은 고치지 않는다.** 컬럼과 테이블은 ADR-0007에 따라 두 번 이상의 배포로 제거한다.
- **기준 목록을 다시 생성해 부채를 숨기지 않는다.** 서버 품질 목록은 `retired` 장부로 옮긴다.

## 단계

### P0. 안전망 (리뉴얼 출시 전)

| 작업 | 예상 파일 | 완료 조건 |
| --- | --- | --- |
| 로컬 전용 브랜치 보존 | 없음 (Git 작업) | 결정 1에 따라 원격 또는 bundle에서 복원을 확인 |
| 공개 안전 검사를 호출하는 **모든** CI job(`scripts`, `public-release`)에 고정 버전 gitleaks 설치. CI에서 미설치면 실패하고 로컬 대체 검사는 유지 | `.github/workflows/ci.yml`, `scripts/public-release-check.sh`, `scripts/verify-public-release-fixtures.sh` | 설치됨, 미설치, 정상 예시, 실제 탐지의 네 경우를 fixture로 확인 |
| 시각 기준을 실제 테마 안에서 렌더링 | `front/**/*.ct.tsx` 7개 검사와 기준 이미지, 고아 이미지 `avatar-chip.png` | Docker CT 통과, 바뀐 이미지를 사람이 확인 |
| 사전 점검에 빠진 경로 추가 | `scripts/agent-preflight.py`, `scripts/pre-push-check.sh` | 사전 점검에서 `design/next-reader`, `compose.yml`, `package.json`, `.env.example`이 `unknown`이 아님. push 검사 조건에 `design/`, `ops/`, `PRODUCT.md`, `compose.yml` 포함 |

### P1. 결함 (리뉴얼 출시 전)

1. **초대 목록:** 실제 action을 쓰는 실패 테스트를 먼저 추가한다.
   - 조회 전에 무효화하거나 `staleTime: 0`으로 조회한다.
   - 생성·취소·재발급의 성공과 목록 재조회의 성공을 나누고, 발급된 링크는 재조회를 기다리지 않고 바로 보여 준다. 지금 구조에서 재조회만 강제하면, 초대가 만들어졌는데도 재조회 실패가 "초대 생성에 실패했습니다"로 표시되고 발급된 링크를 잃는다.
   - 갱신 경로의 응답도 상태 코드를 확인하고 기존 목록 파서를 쓴다.
   - query key와 요청에 같은 클럽 context를 넣고, 요청 중 다른 클럽으로 옮기는 사례를 확인한다.
2. **정의 없는 스타일:** `sr-only`를 `rm-sr-only`로 바꾼다. `--muted`, `--ink`, `--shadow-lg`와 `.muted`는 의도한 토큰을 정해 연결한다. 글자색이 바뀌므로 화면 비교를 함께 낸다.
3. **라우트 관측:** 빠진 화면의 패턴을 추가한다. `/admin/clubs/:clubId`는 패턴이 있어도 프런트와 서버의 안전 검사가 `/clubs/` 뒤에 `:slug`만 허용해 이벤트가 버려진다. `:clubId`를 명시적으로 허용하고, 실제 slug와 식별자를 거부하는 검사는 유지한다.
4. **릴리즈 설명:** CHANGELOG `Unreleased`에 V49~V59의 배포 순서, 되돌릴 때의 제한, 확인 항목을 적는다.

#### 출시 게이트

- [릴리즈 점검표](../development/release-readiness-review.md)로 `v2.5.1..HEAD` 전체를 검토한다. 이 계획은 출시를 승인하지 않는다.
- V48에서 V59까지 업그레이드한 DB로 새 이미지와 v2.5.1 이미지를 각각 기동해 조회·저장·마감·알림을 확인한다.
- **이미지만 v2.5.1로 되돌리는 방식은 안전하다고 보지 않는다.** 로컬 예행에서 v2.5.1은 V59 DB로 기동했지만, `RSVP_PENDING`이 저장된 뒤에는 알림 이벤트 목록, 수동 발송 내역, 발송 설정이 500으로 실패했다. 모임을 마감해도 비공개 질문 초안이 남아 ADR-0085의 보관 규칙을 어겼다. 따라서 새 버전으로 고쳐 배포하는 방식을 기본 복구 경로로 정한다.

### P2. 호출자 없는 코드 삭제 (출시 후 첫 정리)

아래 묶음마다 PR을 나눈다. 각 PR에는 지울 파일과 export 명단, 남길 타입과 실제 소비자, 옮길 테스트 이름을 붙인다. 명단이 없는 후보는 지우지 않는다.

| 묶음 | 대상 | 함께 고칠 것 |
| --- | --- | --- |
| A. 관리자 이전 구현 | F1 | `DomainProvisioningPanel` 등이 쓰는 타입을 먼저 이동. `AdminSupportWorkbench`는 유지 |
| B. 공개 셸과 게스트 내비게이션 | F2 | `.public-footer` CSS. `public-navigation-auth.test.tsx`에서 실제 공개 셸을 검증하는 사례와 게스트용 멤버 셸은 유지 |
| C. 라우트 죽은 분기 | F3의 1단계 | 라우트 순서 테스트 |
| D. 테스트만 쓰는 호환 파일과 남은 함수 | F4, F5 | 테스트 import를 실제 모듈로 변경. 401 처리와 요청 본문 검증은 실제 API 모듈의 테스트로 이동 |
| E. BFF 공개 캐시 종료 | F6 | 대상 경로가 서버에 없지만 BFF의 조회 순서가 바뀌므로 별도 PR로 처리. 클럽·게스트 경로의 서버 호출, `no-store`, 쿠키 전달을 확인하고 아키텍처의 캐시 절 수정 |
| F. 알림 결정 게이트 | S3 | 게이트 서비스와 전용 포트·어댑터만 제거. 콘텐츠 저장이 알림을 보내지 않는다는 회귀 테스트와 테이블은 유지. `findCompletedApply`는 별도 검토 |
| G. 작은 서버 타입·포트·설정, Flyway Gradle 플러그인 | S6 | 메트릭 문서 |
| H. 참조 없는 CSS | C2 | 클래스별로 정의 위치, 문자열로 조립하는 이름, 상태·반응형·인쇄·오류 화면을 확인한 명단만 삭제하고 CT 확인 |

### P3. 문서 정합 (P2와 병행 가능)

1. **현재 동작을 설명하는 문서부터 고친다.** 아키텍처의 라우트 표와 `/` 동작, README 기능 설명, 인수 기준의 본인 전용 데이터 행을 추가한다.
2. **시각 방향을 하나로 정한다.** 기준은 `design/next-reader/DESIGN.md`이며, 결정 3 전에는 옮기지 않는다. `.impeccable.md`는 이 문서를 가리키는 짧은 안내로 바꾸고 `docs/agents/design.md`도 같은 곳을 연결한다. 시안을 동결할 때 기준 문서를 `design/DESIGN.md`로 옮긴다면 `PRODUCT.md`, `design/README.md`, 시안 빌드 목록을 같은 PR에서 고친다.
3. **역할이 겹치는 문서를 합친다.** 먼저 의존성을 옮긴다.
   - 시안 문서 7개는 `design/next-reader/documents.cjs`가 읽는 빌드 입력이다. 옮기면 빌드 목록과 `#roadmap` 같은 화면 주소, 검증 스크립트를 함께 고친다. 동결만 한다면 그대로 둔다.
   - `technical-decisions.md`의 이관되지 않은 정책은 ADR이나 아키텍처로 먼저 옮긴다. 안내 검사는 이 문서와 `release-management.md`에 서버 검사 명령이 있는지도 확인하므로, 줄일 때 검사 계약을 함께 바꾼다.

| 주제 | 남길 기준 문서 | 정리할 문서 |
| --- | --- | --- |
| 버전 규칙 | `versioning.md` | 같은 규칙을 다시 쓴 절 |
| 릴리즈 절차 | `docs/deploy/release-publish-runbook.md` | `versioning.md`, `release-management.md`의 절차 |
| 결정 기록 | `adr/` | `technical-decisions.md`는 안내만 남김 |
| 서버 상태 관리 | 아키텍처의 한 절 | `server-state-migration.md` |
| 처음 읽는 안내 | `project-map.md`, `local-setup.md` | 온보딩 안내의 중복 표 |
| 시안 현황 | `design/next-reader/IMPLEMENTATION.md` | `PARITY-PLAN.md`, `ROADMAP.md`, `FEATURE-AUDIT.md` |

4. **ADR 색인을 바로잡는다.** 0012와 0017~0071은 `redesign-v2`에서 쓴 번호이므로 재사용하지 않는다고 적는다. ADR 본문은 고치지 않고 대체될 때 상태 표기만 바꾼다. 깨진 인용은 색인에 정정으로 남긴다.
5. **운영 문서와 설정을 실제 경로에 맞춘다.** 결정 4가 끝나면 O1~O4와 O6을 처리한다. 워크플로와 compose 변경은 문서 변경과 PR을 나눈다.

### P4. 구조 병합 (ADR 먼저)

1. **CSS 기준 통합:** 공개 → 멤버 → 호스트 → 관리자 순으로, 한 화면군의 옛 규칙과 새 규칙을 한 벌로 합친다. 로고 컴포넌트를 첫 사례로 삼는다. 인쇄와 `/living-archive-preview`가 쓰는 기본 값은 별도 범위로 보존한다. 테마 범위를 유지한 채 중복만 합치면 ADR-0073 안의 작업이다. 패키지 기본값이나 테마 범위를 바꾸려면 새 ADR로 대체한다.
2. **라우트 정의 통합:** 멤버와 호스트의 scoped·unscoped 표를 한 정의에서 만든다. 등록된 클럽 호스트가 쓰는 unscoped `/app/**`는 유지한다.
3. **디자인 패키지 범위:** 앱이 쓰는 `ReaderIcon`, `ReaderPortrait`, `ReaderAction`을 중심으로 줄인다. 실제로 공유할 부품만 추가한다.
4. **경계 검사 보완:** `features/host/aigen/**`와 `features/host/club/**`의 모든 계층을 검사 대상과 import 대상 양쪽에서 분류한다. UI는 props와 callback만 받고, API와 query 호출은 route나 조립 계층으로 옮긴다.
5. **큰 파일 분할:** `JdbcNotesFeedAdapter`와 `host-session-editor.tsx`를 우선 검토한다. P5의 조회 조건 변경과 같은 PR에 넣지 않는다. 줄 수만 줄이려고 나누지 않는다.

### P5. 계약 제거 (운영 증거 필요)

**진입 조건:** 리뉴얼이 배포돼 안정됐고, 이전 프런트엔드의 호출이 남지 않았으며, 소유자가 데이터 조회와 삭제를 승인했다.

| 순서 | 배포 | 내용 | 되돌리기 |
| --- | --- | --- | --- |
| 1 | 조사 | 신구 공개 범위 불일치와 사용하지 않는 테이블의 행 수를 읽기 전용으로 집계 | 해당 없음 |
| 2 | 릴리즈 N | 구 컬럼을 읽는 **모든** 실행 SQL과 게시 조건을 새 컬럼으로 전환. 이중 쓰기와 구 제약은 유지 | 이전 이미지가 후보 |
| 3 | 릴리즈 N+1 | 새 컬럼 기준의 제약을 추가하고 구 상태 제약을 제거한 다음 이중 쓰기를 중단 | N만 후보. N 이전 이미지는 낡은 값을 읽으므로 금지 |
| 4 | 릴리즈 N+2 | 남은 제약과 인덱스를 정리하고 구 컬럼을 삭제 | N+1만 후보. N은 이중 쓰기 SQL 때문에 실패 |

**복귀 후보는 검증을 통과해야 확정된다.** 배포할 때마다 새 스키마에서 이전 이미지를 기동해 회차 생성, 공개 범위 변경, 게시, 조회, 알림을 확인한다. 이전 브라우저 번들과 BFF 조합도 확인한다. 하나라도 실패하면 이미지 복귀를 막고 새 버전으로 고쳐 배포한다. N+1 배포 뒤에는 N으로 돌아가도 그사이 낡은 구 컬럼 값이 복구되지 않는다.

**N의 완료 조건:** 아래 경로까지 포함한 의존성 목록을 만들고, 조회 투영, `WHERE`·`EXISTS`, 잠금 조회, 쓰기, 개발 시드, 테스트 SQL로 나눠 모두 확인한다.

- archive, note, notification, 개인 독서 기록 조회
- 플랫폼 관리자의 미완료 집계와 공개 판정(`JdbcAdminClubOperationsAdapter.kt:157`, `:424`)
- 마감 현황, 공개 범위 잠금(`HostSessionWriteQueries.kt`), 기록 편집과 가져오기
- 개발 시드와 E2E의 직접 SQL

**N+1의 완료 조건:** 실행 SQL에서 구 컬럼을 읽거나 쓰는 곳이 0건이다. `HOST_ONLY` 회차에 `PUBLIC_RECORD` 기록이 붙은 조합은 한 테이블의 CHECK로 막을 수 없으므로, 쓰기 트랜잭션의 검사와 위반 데이터 조회로 확인한다.

**구 제약과 인덱스의 처리 시점**

| 대상 | 정의 | 시점 |
| --- | --- | --- |
| `sessions_published_visibility_check`, `sessions_draft_visibility_check` | V23 | N+1에서 이중 쓰기 중단 전에 교체·제거 |
| `public_session_publications_published_at_check` | V1 | N+1에서 `PUBLIC_RECORD`와 게시 시각의 관계로 교체 |
| `sessions_visibility_check`, `public_session_publications_visibility_check` | V15, V14 | N+2에서 컬럼과 함께 제거 |
| `sessions_club_state_visibility_number_idx` | V17 | N에서 대체 인덱스의 실행 계획과 쿼리 예산을 비교하고 N+2에서 제거 |

- 신구 컬럼은 일대일로 대응하지 않는다. 상태별로 회차 열람, 멤버 요약, 공개 사이트 노출, 게시 가능 여부의 기대값을 따로 적는다. `DRAFT`와 `OPEN`의 구 `PUBLIC` 기록, 마감 후 게시, 게시됐지만 `HIDDEN`인 회차를 포함한다. 기존 결과와 달라지는 사례는 ADR에서 승인한다.
- 읽기 전환에는 게시 동작도 포함한다. `HostSessionLifecycleWriteOperations.exposePublicPublication`은 구 `visibility = 'PUBLIC'`인 기록만 공개로 바꾼다. 이 조건을 `site_visibility`로 단순 치환하면 게시 전에 정한 공개 의도를 잃을 수 있으므로, 의도를 어디에 저장할지 ADR에서 정한다.
- `SessionRecordVisibility`는 API 응답, 가져오기 JSON, 저장된 스냅샷에서도 쓰므로 컬럼과 함께 지우지 않는다.
- 구 API와 플래그는 컬럼 제거와 별개로 네 가지를 각각 결정한다: `PATCH …/visibility` 제거, `PUT …/publication`의 구 요청 형식 제거, 같은 주소의 `siteVisibility` 요청 유지 여부, 확인 플래그와 capabilities 응답 변경. 플래그를 없애도 마감·게시된 회차의 검토 절차는 항상 적용한다.
- 구 API 제거가 호환성 파괴에 해당하면 [버전 규칙](../development/versioning.md)의 Major 절차를 따른다. 현재 계약 검사만으로는 같은 버전을 보내는 이전 번들을 구분하지 못한다.
- `notification_outbox`, `password_reset_tokens`, `notification_manual_dispatches.scheduled_at`은 필요할 때 서로 독립된 마이그레이션으로 제거한다. `feedback_reports`는 저장된 파일과 행의 보존 여부를 정하고, 삭제 미리보기 응답과 화면을 바꾸고, 읽기·삭제 SQL을 없앤 이미지를 배포한 다음 제거한다.
- 호출자를 찾지 못한 API(S4)는 HTTP 메서드와 경로별 표를 만들고 외부 호출 로그를 일정 기간 확인한 뒤 제거한다.

## 재발 방지

기존 검사에 붙이고, 네 가지를 먼저 도입한다. 나머지는 보고 결과를 보고 실패 처리 여부를 정한다. 이 검사들은 P5의 선행 조건이 아니다.

| ID | 검사 | 붙일 위치 | 동작 |
| --- | --- | --- | --- |
| G1 | **폐기 장부:** 호환 코드, 이중 쓰기, 구 라우트·API, 임시 문서 | 새 JSON과 검사 스크립트, CI `scripts` job | 제거 목표가 CHANGELOG의 최신 릴리즈 이하인데 대상이 남아 있으면 실패. 목표 변경과 항목 삭제는 기준 브랜치와 비교해 사유를 요구 |
| G3 | **정의 없는 CSS 변수** | `frontend` job | 대체값 없이 쓰인 미정의 변수가 있으면 실패 |
| G4 | **라우트 관측:** 라우터의 대표 URL → 패턴 → 이벤트 수락 | Vitest와 서버 계약 테스트 | `unknown`이 되거나 버려지는 경로가 있으면 실패 |
| G5 | **문서:** ADR 파일·색인·상태, 활성 문서의 저장소 경로 | `scripts/check-agent-guidance.py` | 불일치하면 실패. 기존 링크 검사는 유지. ADR 본문과 `docs/reports`는 제외 |

| ID | 보고 전용으로 시작할 검사 | 주의할 점 |
| --- | --- | --- |
| G2 | 도달하지 않는 파일과 export | 앱, Functions, 테스트, 시각 검사의 진입점을 나눠 본다. 개수가 아니라 새로 생긴 이름을 비교한다. |
| G3-2 | 참조 없는 클래스, 정의 없는 클래스 | 문자열로 조립하는 이름 때문에 실패 처리하지 않는다. |
| G4-2 | 아키텍처의 라우트 표 | 중첩·index 경로를 정규화한 목록끼리 비교한다. |
| G6 | 새 API의 메서드·경로·소비자 분류 | 분류가 없는 새 API만 대상으로 한다. 테스트 호출은 소비자로 세지 않는다. |
| G7 | 사전 점검에서 분류되지 않은 추적 경로, 호출자 없는 스크립트와 기준 이미지 | 경로를 하나씩 검사한다. 여러 경로를 함께 넣으면 미분류가 가려진다. |

**공개 후보와의 관계:** 공개 후보에는 CI 워크플로가 포함되지만 `scripts/`는 지정한 파일만 복사된다. G1과 G6처럼 공개 CI에서도 도는 검사는 스크립트와 데이터를 후보 목록과 fixture에 추가한다. G5와 G7은 기존의 비공개 안내 조건 안에서만 실행한다.

장부 항목의 최소 형식이다.

```json
{
  "id": "v45-visibility-columns",
  "kind": "dual-write",
  "check": "legacy-visibility-sql",
  "scope": ["server/src/main/kotlin", "server/src/main/resources/db/mysql/dev", "server/src/test", "front/tests/e2e"],
  "introduced": "v2.2.0",
  "removeBy": "<소유자가 정한 버전>",
  "removeWhen": "ADR에서 승인하지 않은 불일치 0건, 실행 SQL의 구 컬럼 참조 0건",
  "evidence": "production-read-only",
  "adr": "<새 ADR 번호>"
}
```

`check`는 별칭이 붙은 SQL까지 찾는 항목별 검사기를 가리킨다. 이미 적용된 마이그레이션은 범위에서 뺀다. 운영 증거는 자동으로 판정하지 않고 사람이 승인한다. 구 API, 확인 플래그, 사용하지 않는 테이블은 종료 조건이 다르므로 항목을 따로 만든다.

**새 기능의 완료 기준에도 한 줄을 추가한다.** 화면이나 계약을 교체하는 변경은 옛 구현을 같은 PR에서 지우거나 장부에 등록해야 한다. `vertical-slice-checklist.md`에 둔다.

## ADR 영향

새 번호는 실행 시점의 다음 번호를 쓴다. 현재 다음 번호는 0093이다.

| 결정 | 영향 | 시점 |
| --- | --- | --- |
| 호환 코드의 등록과 만료 정책 | `new` | G1 구현 전 |
| 초대와 멤버 query의 클럽 구분 | `none` (0008) | P1 |
| 테마 범위를 유지한 CSS 중복 제거 | `none` (0073) | P4-1 |
| 패키지 기본값이나 테마 범위 변경 | `supersede` (0073) | 변경 전 |
| 디자인 패키지의 공개 범위 | `new`. 0076의 초상 키와 대체 표시는 유지 | P4-3 전 |
| 공개 범위의 의미와 게시 의도 저장 | `new`. 0078의 원고 버전과 충돌 검사는 유지 | P5-N 전 |
| 구 공개 범위 API 종료 | `new`. 0007의 단계적 제거, 0009의 응답 계약, 0087의 알림 대상 확인 | P5-N+1 전 |
| 서평 공개 알림 폐기 (결정 6에서 선택할 때만) | `supersede` (0004, 0015) | 변경 전 |
| CI의 gitleaks 강제 | `none` (0010의 기존 결정을 실제로 적용) | P0 |
| 라우트 정의 통합, 경계 검사 보완 | `none` (0003 범위). `src/pages`의 책임을 바꾸면 `supersede` | P4 |
| 알림 결정 게이트 제거 | `none` (0004의 저장과 발송 분리를 유지) | P2 |
| 구 `notification_outbox` 제거 | `none`. 0015가 이 테이블을 근거로 적었으므로 색인에 현재 테이블을 정정 | P5 |
| BFF 공개 캐시 종료 | `none` (0001, 0080). 공개 응답을 저장하지 않는 정책은 유지 | P2 |
| 감사 범위 환경 변수를 배포 설정에 연결 | `none` (0005의 운영 절차를 실행 가능하게 함). rate limit 실패 정책은 기본값을 유지 | P3 |

## 검증

| 단계 | 필수 검사 |
| --- | --- |
| 프런트엔드 공통 | `corepack pnpm --dir front lint`, `typecheck`, `test`, `build` |
| P0 시각 기준, P1-2, P2-B·H, P4-1 | `corepack pnpm --dir front test:ct:docker`와 360px·1440px 화면 비교. P4-1은 인쇄와 프리뷰도 확인 |
| P1-1, P2-C·E, P4-2 | `corepack pnpm --dir front test:e2e` |
| 서버 공통 | `./scripts/server-ci-check.sh` |
| P2-F, P5 | `./server/gradlew -p server integrationTest`, 쿼리 예산, 이전 스키마에서의 업그레이드 |
| 디자인 패키지 | `corepack pnpm design:check`와 앱 검사 |
| 문서와 안내 | 링크·민감정보 검사, `python3 -B scripts/check-agent-guidance.py`. 시안 문서를 바꾸면 `node design/next-reader/build.cjs`와 `node --test design/next-reader/review.test.cjs` 추가 |
| P0, 스크립트, 공개 문서 | 공개 후보 생성과 검사 |

**인수 기준에서 고른 행**

- `Guest/public exposure`, `Guest DTO privacy`, `Session lifecycle`: P5가 조회 조건을 바꾼다.
- `Persistence or migration`: P5가 컬럼과 테이블을 제거한다.
- `Async, cache, or provider`: P2-E의 캐시 종료와 P5의 알림 대상 조회에 필요하다.
- `Club context`: P1의 query key와 P4의 라우트 통합이 영향을 준다.
- `UI or runtime state`: CSS 통합과 초대 목록 수정에 필요하다.

**제외한 인접 고위험 행**

- `BFF or OAuth`: 인증과 헤더 처리는 바꾸지 않는다. 캐시 분기만 제거하므로 P2-E에서 BFF 회귀 검사를 실행한다.
- `Cursor collection`: 목록 계약은 바꾸지 않는다. 초대 목록 수정에서 추가 페이지가 유지되는지만 확인한다.

## 의존성과 병렬 작업

```text
P0 ─ P1 ─ 리뉴얼 출시 ─┬─ P2 ─ P4 ─┐
                       ├─ P3       ├─ P5 (운영 증거 필요)
                       └─ G1·G3·G4·G5
```

- P2의 A~E는 프런트엔드 테스트 파일이 겹치므로 순서대로 병합한다. F·G는 서버 작업이라 병행할 수 있다.
- CSS 삭제(H)와 통합(P4-1)은 같은 파일을 고치므로 한 작업자가 맡는다.
- Docker CT 기준 이미지를 바꾸는 작업은 동시에 진행하지 않는다.
- 통합 테스트를 병행할 때는 컨테이너 프로젝트와 포트를 분리한다.

## 소유자 결정

| # | 결정할 것 | 권장 | 막히는 작업 |
| --- | --- | --- | --- |
| 1 | 로컬에만 있는 두 브랜치를 어디에 보존할까 | 비공개 bundle로 보관하고 복원을 확인. 원격이 공개 저장소이므로 push하려면 이력 전체의 안전 검사가 먼저 필요 | P0. **권장안으로 결정 (2026-12-17)** |
| 2 | 리뉴얼을 정리보다 먼저 출시할까 | 먼저 출시. 출시 전에는 복구 방식을 확정 | P2 이후 전체. **권장안으로 결정 (2026-12-17)** |
| 3 | `design/next-reader`를 계속 시안 원본으로 쓸까 | 리뉴얼 출시까지 유지한 뒤 동결. 화면 기준은 앱과 CT로 옮김 | P3-2, P3-3 |
| 4 | 이전 JAR 배포와 롤백, 로컬 운영 모사 스택을 지울까 | JAR 경로는 제거. 이미지 태그 롤백은 스키마 호환을 확인한 버전끼리만 허용 | P3-5 |
| 5 | `/living-archive-preview`를 유지할까 | 시안 목록에 등록된 화면이므로 3번과 함께 결정 | P4-1 |
| 6 | 장문 서평 공개와 `REVIEW_PUBLISHED` 알림을 화면에 연결할까 | 먼저 제품에 필요한지 결정. 폐기하더라도 새 알림 생성만 멈춘다. 저장된 이벤트의 표시와 재처리는 유지하고 수신 설정은 따로 결정 | P5의 일부 |
| 7 | 운영 DB의 읽기 전용 집계를 허용할까 | P5 직전에 쿼리를 검토하고 승인 | P5 |

## 하지 않을 것

- `redesign-v2`를 통째로 병합하거나 그 ADR을 일괄 이관하지 않는다. 별개의 개편 작업이다. 필요한 결정만 현재 코드와 대조해 새로 쓴다.
- 문서와 `docs/reports`의 과거 기록을 일괄 번역하거나 다시 쓰지 않는다.
- 정적 분석 기준 목록, 적용된 마이그레이션, ADR 본문을 소급해 고치지 않는다.
- 의존성 주 버전 올리기와 모듈 분리는 이 계획에 넣지 않는다.

## 부록 A. 발견 목록

신뢰도는 다음과 같다.

- **재현:** 실행해 확인했다.
- **확인:** 해당 코드를 직접 열어 확인했다.
- **조사:** 조사 보고에 근거가 있으나 실행 전에 다시 확인해야 한다. 수치는 추정이다.

| ID | 발견 | 근거 | 신뢰도 | 단계 |
| --- | --- | --- | --- | --- |
| D1 | 초대 화면 진입 후 30초 안의 첫 생성·취소 뒤 이전 목록이 표시됨 | `front/features/host/route/host-invitations-data.ts:37` `refreshInvitations`, `front/src/app/query-client.ts:9` `staleTime` | 재현 (함수 수준) | P1 |
| D2 | `sr-only` 규칙이 없어 숨길 제목과 설명이 보일 수 있음 | `front/features/host/ui/notifications/host-notification-composer-dialog.tsx:124` | 확인, 화면은 미확인 | P1 |
| D3 | `--muted` 22곳과 `--ink`, `--shadow-lg`에 정의가 없음 | `front/src/styles/globals.css:274`, `:1115` | 확인 | P1 |
| D4 | 새 화면의 관측 패턴이 없고, 관리자 클럽 상세 이벤트는 안전 검사에서 버려짐 | `front/shared/observability/route-patterns.ts:86`, `frontend-observability-contracts.ts:88` `safeRoutePattern`, `FrontendObservabilityController.kt:20` | 확인 | P1 |
| D6 | 알림과 Kafka를 켜도 발행 작업자가 등록되지 않음 | `NotificationEventRelayScheduler.kt:15`, `NotificationBacklogRefreshScheduler.kt:13`, `NotificationWorkerConfiguration.kt:14` | 재현 | 출시 게이트 |
| D5 | v2.5.1 이미지는 `RSVP_PENDING`을 읽지 못하고, 마감 때 비공개 초안을 지우지 않음 | `V56__unanswered_reminders.sql`, v2.5.1의 `ManualNotificationDispatchRows.kt:90`, `HostSessionLifecycleWriteOperations.kt:66` | 재현 | 출시 게이트 |
| C1 | 새 테마가 옛 스타일을 덮어쓰는 구조 | `front/src/main.tsx:6`, `front/src/styles/reader*.css` | 확인 | P4 |
| C2 | 참조 없는 클래스 후보 약 179개, 약 1,800줄. 규모 추정치이며 삭제 명단이 아님 | `globals.css`, `mobile.css`, `tokens.css` | 조사 | P2-H |
| C3 | 앱이 쓰는 디자인 패키지 부품은 3개 | `design/system/src/index.ts` | 확인 | P4 |
| C4 | 스크린샷 비교 11개 중 7개가 새 테마 밖에서 렌더링 | `front/**/*.ct.tsx`의 `toHaveScreenshot`과 `nr-reader` | 확인 | P0 |
| F1 | 이전 관리자 작업대, 지원 권한·공개 점검 패널, 클럽 목록 약 1,500줄 | `front/features/platform-admin/ui/support-access-grants-panel.tsx`, `club-publish-checklist.tsx`, `model/platform-admin-workbench-model.ts:178` | 컴포넌트 3개는 확인, 나머지는 조사 | P2-A |
| F2 | 공개 푸터와 모바일 헤더를 테스트만 사용. 내비게이션의 게스트 분기도 미사용 | `front/shared/ui/public-footer.tsx`, `public-mobile-header.tsx` | 확인, 분기는 조사 | P2-B |
| F3 | `scoped`면 먼저 반환해 이후 분기가 실행되지 않음. 라우트 표도 이중 정의 | `front/src/app/routes/member.tsx:395` `memberAppRoutes`, `host.tsx` | 확인 | P2-C, P4 |
| F4 | 화면 교체 뒤 남은 모델·표시 함수 약 600줄 | `front/features/archive/model/archive-model.ts`, `host/ui/dashboard/` | 조사 | P2-D |
| F5 | 테스트만 쓰는 호환 파일 8개 | `front/features/current-session/actions/`, `front/src/app/layouts.tsx` | 조사 | P2-D |
| F6 | 서버에 없는 경로만 캐시 대상으로 지정 | `front/functions/_shared/cache.ts:2`, `PublicController.kt:25` | 확인 | P2-E |
| F7 | 경계 검사가 중첩된 `ui` 폴더를 보지 않음 | `front/tests/unit/frontend-boundaries.test.ts`, `host/aigen/ui/AiGenerateTab.tsx:16` | import는 확인, 검사 공백은 조사 | P4 |
| S1 | V45 호환 컬럼이 남아 있고 archive·note·notification 조회가 사용 | `V45__*.sql`, `CHANGELOG.md`의 v2.2.0 Deployment Notes, `JdbcNotesFeedAdapter.kt` | 유지 약속은 확인, 조회 목록은 조사 | P5 |
| S2 | 구 공개 범위 쓰기 요청을 보내는 화면이 없음. `PUT …/publication`은 새 형식도 받음. 보호 플래그 기본값은 꺼짐이며 운영 문서 설명이 코드와 다름 | `HostSessionController.kt:125`, `HostSessionLifecycleService.kt:78`, `docs/deploy/oci-backend.md:357` | 확인 | P5 |
| S3 | 알림 결정 게이트를 주입하는 운영 코드가 없음 | `HostActionNotificationGateService.kt` | 확인 | P2-F |
| S4 | 저장소에서 호출자를 찾지 못한 요청이 있음. 예: `GET …/viewers`, `GET …/pending-approvals`, `POST …/approve`, `POST …/reject`. 같은 컨트롤러의 `activate`, `deactivate-viewer`와 프로필 `PUT`은 사용 중 | `HostMemberApprovalController.kt`, `MemberProfileController.kt:63` | 조사 | P5 |
| S5 | 실행 코드가 쓰지 않는 테이블 2개와 컬럼 1개. `feedback_reports`는 회차 삭제와 삭제 미리보기 화면이 아직 사용 | `V1`, `V16`, `V27` 마이그레이션 | 저장소 기준 확인 | P5 |
| S6 | 미사용 타입·포트·메트릭과 Flyway Gradle 플러그인 | `server/build.gradle.kts:6` 등 | 조사 | P2-G |
| S7 | 현재 설정에서 걸리지 않는 detekt 항목이 있을 가능성. 실제 측정 전에는 줄일 목표로 삼지 않음 | `server/config/detekt/baseline.xml`, `ServerQualityRatchetTest.kt` | 조사 | 별도 작업 |
| M1 | 라우트 표에 밑줄·회고·투표·질문 진행 화면이 없고 `/` 설명이 다름 | `docs/development/architecture.md:13`, `front/src/app/routes/member.tsx` | 확인 | P3 |
| M2 | ADR 번호 공백을 후보라고 설명. 색인도 0072에서 끝남 | `docs/development/technical-decisions.md:18` | 확인 | P3 |
| M3 | `.impeccable.md`가 이전 색과 분위기를 기준으로 안내 | `.impeccable.md`, `docs/agents/design.md:7` | 확인 | P3 |
| M4 | 시안의 완료 계획과 현재 상태가 섞임 | `design/next-reader/PARITY-PLAN.md`, `ROADMAP.md` | 조사 | P3 |
| M5 | 서버 상태 이관 문서가 남은 직접 호출을 설명하지 않음 | `docs/development/server-state-migration.md` | 조사 | P3 |
| M6 | 릴리즈 절차가 세 문서에 있고 일부는 `typecheck` 누락 | `versioning.md`, `release-management.md`, `release-publish-runbook.md` | 중복은 확인, 누락은 조사 | P3 |
| M7 | 새 ADR이 처음부터 Accepted로 추가됨 | ADR-0075, 0080, 0086, 0092의 첫 커밋 | 확인 (4건), 나머지는 조사 | PR 검토 |
| M8 | 안내 검사가 링크는 확인하지만 라우트, ADR 색인·상태, 백틱 경로는 확인하지 않음 | `scripts/check-agent-guidance.py` | 확인 | G5 |
| O1 | 이전 JAR 롤백은 VM에 남은 설정에 의존하는 미검증 경로. systemd unit이 저장소에 없고 Kafka 주소 설정도 빠짐 | `docs/deploy/compose-stack.md:161`, `.github/workflows/sync-config.yml:209` | 확인, 운영 결과는 미확인 | P3 |
| O2 | 관측용 compose가 운영 Redis·Redpanda를 다른 주소로 다시 정의. 배포 스크립트는 안전하지만 서비스명 없이 실행하면 위험 | `deploy/oci/compose.infra.yml:36`, `deploy/oci/compose.yml:74` | 확인 | P3 |
| O3 | 로컬 운영 모사 스택의 설정 검증이 문서 명령대로는 실패. 운영 전용 `env_file`이 필요함 | `deploy/oci/compose.yml`의 `env_file` | 조사 | P3 |
| O4 | 사고 대응용 환경 변수 2개를 설정 동기화가 쓰지 않아, 다음 동기화 때 수동 값이 사라짐 | `.github/workflows/sync-config.yml`, `docs/deploy/README.md:136` | 확인 | P3 |
| O5 | CI에 gitleaks 설치 단계가 없고 스크립트는 안내만 하고 계속 진행 | `.github/workflows/ci.yml:177`, `scripts/public-release-check.sh:508` | 확인 (기준 커밋의 CI 로그에서 대체 검사만 실행됨) | P0 |
| O6 | `VITE_PUBLIC_PRIMARY_DOMAIN`을 배포 빌드에 전달하지 않음 | `.github/workflows/deploy-front.yml`, `docs/deploy/cloudflare-pages.md:61` | 확인, 영향은 미확인 | P3 |
| O7 | 새 시안과 일부 루트 파일은 사전 점검에서, `design/`과 `ops/` 등은 push 검사 조건에서 빠짐 | `scripts/agent-preflight.py:124`, `scripts/pre-push-check.sh:209` | 확인 | P0 |
| O8 | 성능 예산과 시안 테스트가 CI에서 실행되지 않음 | `docs/development/performance-budget.md`, `.github/workflows/ci.yml` | 조사 | 시안은 결정 3 이후, 성능 예산은 현재 통과 여부 측정 후 결정 |
| R1 | `main`에 없는 커밋이 `redesign-v2`에 1,124개, `backup/pre-trailer-fix`에 774개 있으며 원격에는 없음 | `git rev-list --count main..<branch>`, `git ls-remote --heads origin` | 확인 | P0 |
| R2 | 병합이 끝난 로컬 브랜치 3개, 정리 대상 작업 트리 기록 1개, stash 2개, 약 900MB의 `.tmp` | `git branch -avv`, `git worktree list`, `git stash list` | 확인 | 결정 1 이후 |

## 부록 B. 잔재처럼 보이지만 유지할 것

| 대상 | 이유 |
| --- | --- |
| unscoped `/app/**` | 등록된 클럽 호스트와 서버가 만드는 링크가 사용한다. |
| `host_action_notification_*` 테이블 | 과거 이력과 관리자 장부가 읽는다. |
| 피드백 v1 처리 | 현재 저장된 문서 형식이다. |
| `/api/public/club`, `/internal/health` | 릴리즈와 배포 점검에 사용한다. |
| 지원 권한 생성·회수 API | 운영 문서의 절차가 사용한다. |
| 비밀번호 로그인과 초대 수락의 410 응답 | 종료된 경로를 알리는 의도된 응답이다. |
| `READMATES_BFF_SECRET`, `secret-status` | 비밀값 교체 절차에 필요하다. |
| 인쇄와 프리뷰용 기본 토큰 | ADR-0073이 별도 유지를 결정했다. |
| `ops/`와 `deploy/oci/`의 관측 설정 | 규칙과 대시보드는 `ops/`가 원본이고 배포 설정이 이를 마운트한다. |
| V2~V8 번호 공백 | 의도된 공백이다. |
| `admin-hardening-baseline.md`, `spring-ai-2-provider-architecture.md` | 현재 사용하는 기준 문서다. |

## 부록 C. 확인하지 못한 것

- 운영 DB의 행 수와 공개 범위 불일치, 운영 환경 변수, 외부 API 호출
- 수정 전 상태의 D1·D2를 브라우저에서 재현
- `.public-footer` 등 TypeScript 정리 뒤 추가로 지울 수 있는 CSS
- 응답 필드별 사용 여부, 모든 컴포넌트 내부의 사용하지 않는 prop

## 부록 D. 독립 리뷰 반영 내역

추적 파일만 담은 격리 사본에서 독립 리뷰를 두 번 받았다. 두 번 모두 판정은 **수정 후 실행 가능**이었다. 2차에서는 치명적 문제의 순서가 해결됐다고 확인했고, 남은 지적은 아래처럼 반영했다. 반영 뒤 3차 리뷰는 받지 않았다. 지적은 현재 코드와 Git 이력으로 다시 확인했다.

| 지적 | 처리 | 반영한 내용 또는 이유 |
| --- | --- | --- |
| 이중 쓰기를 먼저 멈추면 게시가 실패 | 반영 | P5의 제약 처리 시점. 리뷰와 별도로도 확인 |
| 구 컬럼을 읽는 관리자·마감·잠금 조회와 시드 누락 | 반영 | P5의 N 완료 조건 |
| 신구 공개 범위가 일대일로 대응하지 않음 | 반영 | 상태별 기대값과 ADR 승인 |
| 롤백 한계와 제약 목록이 부정확 | 반영 | P5 표 두 개 |
| 구 요청 형식과 API 전체를 혼동 | 반영 | 네 가지로 나눠 결정 |
| `feedback_reports`를 화면이 사용 | 반영 | P5와 S5 |
| 재조회 실패가 초대 생성 실패로 표시될 수 있음 | 반영 | P1-1 |
| 문서 이동이 시안 빌드와 안내 검사를 깨뜨림 | 반영 | P3-3 |
| gitleaks를 호출하는 job이 하나 더 있음 | 반영 | P0 |
| 게이트 삭제 때 지킬 테스트 | 반영 | P2-F |
| 서평 알림 폐기의 범위와 ADR 영향 | 반영 | 결정 6, ADR 표 |
| 리뉴얼 출시 자체의 롤백 위험 | 반영, 강화 | 추정으로 제시된 내용을 v2.5.1 소스에서 확인해 출시 게이트로 올림 |
| 관리자 클럽 상세의 관측 이벤트가 버려짐 | 반영 | P1-3, D4 |
| 삭제 명단과 수치의 근거 부족 | 반영 | P2는 명단을 요구하고 수치는 규모 추정으로만 사용 |
| BFF 캐시 제거는 동작 변경 | 반영 | P2-E를 별도 PR로 분리 |
| 중첩 폴더 경계 검사의 범위 | 반영 | P4-4 |
| 재발 방지 검사의 오탐과 공개 후보 충돌 | 반영 | 네 가지만 먼저 도입, 공개 후보 조건 추가 |
| 새 ADR이 Proposed를 거쳤는지 확인 불가 | 일부 반영 | 사본에 Git 이력이 없어서 생긴 한계. 4건의 첫 커밋이 Accepted임을 직접 확인 |
| 로컬 운영 모사 스택의 실행 실패는 미확인 | 일부 반영 | 설정 검증 명령의 실패로 표현을 좁힘 |
| 2차: 복귀 가능 범위를 단정함 | 반영 | 복귀 후보로 바꾸고 배포별 검증 조건 추가 |
| 2차: 장부의 종료 조건이 P5와 충돌 | 반영 | 승인된 차이를 제외하고 항목을 분리 |
| 2차: 문서 이전 목록과 ADR 분류 | 반영 | P3-2, P3-3, ADR 표 |
| 브랜치 보존을 단계에서 분리 | 기각 | 다른 작업을 막지는 않지만 로컬에만 있어 유실 위험이 가장 크므로 P0에 유지 |
