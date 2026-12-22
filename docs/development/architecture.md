# 아키텍처

ReadMates는 여러 독서모임의 공개 소개, 멤버 세션 준비, 호스트 운영, 공개 기록, 클럽 멤버용 피드백 문서를 하나의 로그인 세션과 클럽별 권한으로 묶습니다.

- 이 문서는 현재 구조의 source of truth입니다. 다른 문서와 충돌하면 코드와 테스트를 확인한 뒤 함께 고칩니다.
- 아키텍처 변경은 frontend/server guide, 경계 테스트, 배포 문서까지 맞아야 완료입니다.
- 운영값과 외부 provider 설정은 실제 값 대신 placeholder나 runbook 링크로 적습니다.

## 제품 표면

| 표면 | 주요 route | 사용자 | 역할 |
| --- | --- | --- | --- |
| 공개 사이트 | `/clubs/:slug`, `/clubs/:slug/about`, `/clubs/:slug/records`, `/clubs/:slug/sessions/:sessionId`, `/`, `/about`, `/records`, `/sessions/:sessionId`, `/login`, `/auth/error`, `/clubs/:slug/invite/:token`, `/invite/:token`, `/reset-password/:token`, `/living-archive-preview` | 게스트, 로그인 사용자 | 클럽 소개와 `PUBLIC_RECORD` 공개 기록, Google OAuth 시작과 오류 안내, 클럽 context가 있는 초대 수락, 종료된 비밀번호 경로 안내. Unscoped route는 호환성을 위해 baseline club을 씁니다. `/living-archive-preview`는 직접 URL로만 여는 `noindex` 디자인 프리뷰입니다. |
| 클럽 게스트 앱 | `/clubs/:slug/app`, `/clubs/:slug/app/session/current`, `/clubs/:slug/app/notes`, `/clubs/:slug/app/archive`, `/clubs/:slug/app/sessions/:sessionId`, `/clubs/:slug/app/me`, `/clubs/:slug/app/me/records` | 로그인하지 않은 게스트 | `ACTIVE + PUBLIC` 클럽에서 `GUEST_READABLE` 현재·예정 세션과 기록을 읽습니다. 개인 화면은 preview, 설정·알림·피드백은 정식 멤버 안내, 호스트 route는 거절합니다. 공개 사이트의 `PUBLIC_RECORD` 배치와는 별도 표면입니다. |
| 로그인 후 진입 | `/app`, `/clubs/:slug/app`, 등록된 club host의 `/app` | 로그인 사용자 | 가입 클럽이 하나면 해당 클럽 앱으로 이동하고, 여러 개면 클럽 선택 화면을 보여주며, 선택한 클럽 context로 앱에 진입 |
| 멤버 앱 | `/clubs/:slug/app`, `/clubs/:slug/app/pending`, `/clubs/:slug/app/session/current`, `/clubs/:slug/app/notes`, `/clubs/:slug/app/archive`, `/clubs/:slug/app/sessions/:sessionId`, `/clubs/:slug/app/feedback/:sessionId`, `/clubs/:slug/app/feedback/:sessionId/print`, `/clubs/:slug/app/me`, `/clubs/:slug/app/me/records`, `/clubs/:slug/app/me/settings`, `/clubs/:slug/app/notifications`, `/clubs/:slug/app/notifications/settings`, 등록된 club host의 `/app/**` | 둘러보기 멤버(`VIEWER`), 정식 멤버, 호스트 | 현재 세션 확인, 게스트 공개 예정 세션 확인, 둘러보기 멤버 승인 안내, 정식 멤버의 RSVP·읽은 분량·질문·서평, 아카이브, 정식 멤버용 피드백 문서, 개인 기록과 계정·멤버십 정보, 알림 설정과 알림함을 제공합니다. |
| 호스트 앱 | `/clubs/:slug/app/host`, `/clubs/:slug/app/host/notifications`, `/clubs/:slug/app/host/members`, `/clubs/:slug/app/host/invitations`, `/clubs/:slug/app/host/sessions`, `/clubs/:slug/app/host/sessions/new`, `/clubs/:slug/app/host/sessions/:sessionId/edit`, `/clubs/:slug/app/host/sessions/:sessionId/closing`, `/clubs/:slug/app/host/sessions/:sessionId/feedback-document`, 등록된 club host의 `/app/host/**` | 현재 클럽의 호스트 | 전용 세션 기록 장부에서 과거/예정 회차 검색, 예정 세션 생성/수정, 공개 범위 설정, 현재 세션 시작, 참석 확정, 진행 세션 닫기, staged 기록 초안 검토·적용·revision 복원, AI 생성 또는 외부 JSON을 공통 초안으로 가져오기, live 피드백 문서 미리보기, 회차별 클로징 상태 확인, 초대 관리, 멤버 상태와 표시 이름 관리, 알림 발송 운영 |
| 플랫폼 관리 | `/admin`(→ `/admin/today`), `/admin/today`, `/admin/health`, `/admin/notifications`, `/admin/clubs`, `/admin/clubs/:clubId`, `/admin/support`, `/admin/ai-ops`, `/admin/audit`, `/admin/analytics` | platform admin | `/admin/today`는 클럽 readiness·domain·첫 호스트, 알림 실패, AI job 이상, 회차 마감 위험을 운영 케이스 queue로 보여주고 acknowledge·snooze·resolve를 처리합니다. 그 밖에 클럽 생성·공개 상태·소개 정보, domain alias, 첫 호스트 개설 및 복구, 운영 health, 알림 outbox/delivery, support access grant, AI job 조회·강제 취소, 통합 감사 ledger를 다룹니다. `/admin/analytics`는 활성 멤버, 세션 완료율, RSVP 응답률, AI 비용/세션, 알림 도달률을 7/30/90일 window로 보여주는 aggregate-only 표면입니다. 클럽 내부 운영(세션, 멤버, 알림 발송)은 호스트 앱 책임이고, platform admin은 aggregate 진단과 감사 가능한 복구만 다룹니다. |

## 프런트엔드 route-first 경계

프런트엔드는 React Router route를 중심으로 `front/src/app -> front/src/pages -> front/features -> front/shared` 방향을 목표 경계로 유지합니다. `front/tsconfig.json`과 Vite 설정에서 `@/*` alias는 `front/*`를 가리키므로, feature와 shared source는 `front/src` 안이 아니라 `front/features`, `front/shared` 아래에 있습니다. `src/app`은 router, layout, guard, provider wiring을 담당하고, `src/pages`는 route compatibility shell로서 feature route module을 re-export하거나 얇게 위임합니다.

`shared/ui`는 재사용 가능한 presentation primitive만 소유하며 `src/app`, `src/pages`, `features`를 import하지 않습니다. Router, route continuity, provider context처럼 app이 소유한 의존성은 app/page/feature route composition에서 주입하거나 shared boundary 밖의 primitive로 옮긴 뒤 사용합니다.

Feature는 가능한 범위에서 `api`, `queries`, `model`, `route`, `ui`로 나눕니다.

- `features/<name>/api`는 해당 feature의 BFF endpoint 호출과 request/response contract만 담당합니다.
- `features/<name>/queries`는 TanStack Query key, `queryOptions`, mutation hook, invalidation policy를 담당합니다. UI와 route module을 import하지 않습니다.
- `features/<name>/model`은 React, React Router, TanStack Query, API client를 import하지 않는 순수 화면 모델 계산만 둡니다.
- `features/<name>/route`는 loader/action, route error/loading state, query seeding, API/model 호출, UI props 조립을 담당합니다.
- `features/<name>/ui`는 props와 callback으로만 렌더링하며 `fetch`, `shared/api`, feature API, feature queries, route module을 직접 import하지 않습니다.

`shared/api/readmates` compatibility module은 제거되었고, feature route/page는 feature-owned API contract 또는 `shared/api` primitive를 사용해야 합니다. `features/*/components`는 `ui`로 이동하지 않은 legacy presentation surface에만 남길 수 있습니다. `ui` directory가 있는 feature에서는 외부 source가 `features/<name>/components`를 public surface처럼 import하지 않습니다. Host feature는 `features/host/ui`가 공개 presentation surface이며, host components legacy public surface는 없습니다.

이 경계는 `front/tests/unit/frontend-boundaries.test.ts`에서 일부 강제합니다 (ADR-0003). 테스트는 shared-to-app/page/feature import, feature 간 직접 import, feature `model/route/ui` layer import, 제거된 `shared/api/readmates` compatibility import, `ui`가 있는 feature의 `components` public import를 확인합니다.

## 요청 흐름

(ADR-0001: Cloudflare Pages Functions BFF 채택 이유와 보안 경계는 [adr/0001-cloudflare-pages-functions-bff.md](adr/0001-cloudflare-pages-functions-bff.md)를 참고합니다.)

```text
Browser
  |
  | same-origin SPA, /api/bff/**, /oauth2/**, /login/oauth2/**
  v
Cloudflare Pages
  |-- Vite SPA static assets
  |-- Pages Functions BFF and OAuth proxy
        |-- /api/bff/** -> Spring /api/**
        |-- /oauth2/authorization/** -> Spring OAuth start
        |-- /login/oauth2/code/** -> Spring OAuth callback
  |
  | X-Readmates-Bff-Secret, forwarded cookies
  v
Spring Boot API
  |-- Spring Security
  |-- optional Redis-backed rate limit and read-through cache
  |-- membership, role, session authorization
  |-- feedback document parser
  |-- Flyway migrations
  |---> Redis (optional, disabled by default)
  v
MySQL
```

Production에서 browser-facing origin은 Cloudflare Pages입니다. 브라우저는 직접 Spring API origin을 신뢰하지 않고, 같은 origin의 `/api/bff/**`로 요청합니다. Pages Functions는 upstream Spring `/api/**`로 전달하면서 `X-Readmates-Bff-Secret`을 붙이고 cookie를 전달합니다. 또한 path fallback의 `clubSlug` query와 요청 host에서 클럽 context를 계산해 Spring으로 신뢰 가능한 `X-Readmates-Club-Slug`, `X-Readmates-Club-Host` header를 전달합니다. Cloudflare Functions의 `front/functions/_shared/proxy.ts`는 upstream response header 복사, 내부 `x-readmates-*` response header 제거, host 정규화, client IP 계산, OAuth forwarded header 생성처럼 재사용되는 trusted header/cookie/host/IP helper policy를 제공합니다. `/api/bff/**` route 함수는 API path와 `clubSlug`를 검증한 뒤 shared helper와 route-local header 구성을 조합해 upstream trusted header를 만듭니다. browser가 보낸 내부 header를 신뢰값으로 전달하지 않는 정책은 shared helper와 route tests가 함께 지킵니다.

프런트 runtime telemetry는 같은 origin의 보조 경로입니다.

- SPA는 정규화한 route pattern, API group, status class, 안전한 error code, 짧은 message hash prefix만 `/api/bff/observability/frontend-events`로 보냅니다.
- BFF가 secret을 붙여 Spring에 전달하고, Spring(`observability` slice)은 `readmates.frontend.*` Micrometer metric으로 기록합니다.
- Raw URL, query, club slug, UUID, email, 사용자 식별자, stack trace, body, cookie, OAuth code, 배포 식별자는 보내지 않고 label로도 쓰지 않습니다.
- 실패해도 제품 흐름을 막지 않습니다(fail-open).
- 로컬 Vite는 이 route만 `/api/observability/frontend-events`로 정확히 rewrite합니다. 나머지 `/api/bff/api/**`는 기존 `/api/**` rewrite를 그대로 씁니다.

로컬 Vite dev server는 `front/vite.config.ts`의 proxy로 같은 구조를 흉내 냅니다. Cloudflare Pages Functions 코드는 production/preview 배포에서 실행되고, 로컬 개발에서는 Vite proxy가 `/api/bff/**`, `/oauth2/authorization/**`, `/login/oauth2/code/**`를 backend로 넘깁니다. 로컬 proxy도 browser-supplied club context header를 제거하고 `clubSlug` query에서 검증한 slug만 trusted header로 다시 붙입니다.

## 개인 회고의 AI 질문

[ADR-0092](adr/0092-local-reflection-insight.md)에 따라 회고 응답의 `analysisAvailable`로 기능 활성화 여부를 알린다. `POST /api/me/reflections/insight`는 본인의 두 발언 연결 ID와 명시적 동의를 받는다. 서버는 각 회차의 참석과 현재 소속, 수락한 연결, 원문을 확인하고 해당 인용문 두 개만 로컬 모델에 보낸다. 모델 대기 중에는 트랜잭션을 열어 두지 않는다. 새 트랜잭션에서 같은 조건과 원문을 다시 확인한 뒤 양쪽 근거가 각 원문에 포함된 결과만 `private, no-store`로 반환한다. 결과를 개인 회고나 피드백에 기록하지 않는다.

## API 오류 계약과 화면 경계

브라우저가 해석하는 API 오류는 public-safe JSON body를 기준으로 한다.

```json
{
  "code": "SESSION_NOT_FOUND",
  "message": "요청한 세션을 찾을 수 없습니다.",
  "status": 404
}
```

`code`는 stable uppercase identifier이고, `message`는 사용자에게 보여줄 수 있는 안전한 문구이며, `status`는 HTTP status code와 일치해야 한다. 서버는 stack trace, SQL detail, upstream host, SMTP detail, secret, token 원문, private member data, 내부 exception class name을 오류 body에 넣지 않는다.

Spring API의 application service는 Spring Web/HTTP type에 의존하지 않는다. 이번 전환 범위의 feature application/domain error는 `adapter.in.web`의 handler가 HTTP status와 `ApiErrorResponse`로 매핑한다. 이후 새로 추가하거나 전환하는 web handler도 이 contract를 따른다. 공통 framework error와 shared access-denied error는 shared web advice가 안전한 기본 code/message로 매핑한다.

Cloudflare Pages Functions BFF가 upstream Spring API에 도달하기 전에 거절하는 요청도 같은 shape를 사용한다. 예를 들어 invalid `/api/bff/**` path는 `404 RESOURCE_NOT_FOUND`, cross-origin mutation은 `403 PERMISSION_DENIED`, invalid `clubSlug`는 `400 INVALID_REQUEST`, 구 host-write client contract는 `409 HOST_CLIENT_UPGRADE_REQUIRED`를 반환한다. Upstream Spring API 응답은 status와 안전한 body를 유지하되, 내부 `x-readmates-*` response header와 secret은 계속 제거한다.

프런트엔드 `shared/api`는 non-OK 응답을 `ReadmatesApiError`로 변환하고 status, code, message, fallback 여부, response metadata를 보존한다. JSON body가 비어 있거나 잘못된 형태여도 HTTP status를 기준으로 안전한 fallback code/message를 만든다. React Router route boundary는 HTTP status와 public/member/host/auth context를 기준으로 404, 403, 409, 410, 5xx 화면을 보여주며, code와 message는 `ReadmatesApiError`에 보존한다.

OAuth start와 callback은 browser document navigation과 API-style request를 구분합니다. Pages Functions와 로컬 Vite proxy가 HTML navigation에서 invalid provider route, upstream 4xx/5xx 또는 network failure를 만나면 원래 body를 노출하지 않고 `Cache-Control: no-store`인 `/auth/error?kind=...`로 전환합니다. `kind`는 고정 allowlist이고 `returnTo`는 same-origin의 안전한 relative path만 보존하며 `/auth/error` 자체로의 재귀 복귀는 거절합니다. Non-HTML 요청은 `ApiErrorResponse`와 같은 public-safe JSON/status contract를 유지합니다.

보호 API의 401 기본값은 안전한 `returnTo`를 가진 login redirect입니다. 이미 성공한 내용을 화면에 유지하는 mounted current-session/archive/notes read만 `recover-read`, 작성 중 입력을 유지할 current-session mutation만 `recover-write`를 명시적으로 opt-in합니다. Read recovery는 현재 exact scoped URL의 guest capability와 public resource를 매 episode마다 다시 확인한 경우에만 `게스트로 계속 보기`를 제공하고, write recovery는 재로그인만 제공합니다. Host/admin/feedback/personal/profile/notification, loader-only member home과 opt-in하지 않은 호출은 기본 401 redirect를 유지합니다. Write expiry는 같은 episode의 후속 read 401로 guest 전환 상태로 낮아지지 않습니다.

Feature-specific unavailable state는 feature가 계속 소유한다. 공개 세션이 없는 상태, 피드백 문서가 없거나 권한이 없는 상태, 초대 링크 검증 오류처럼 제품 맥락이 있는 화면은 generic route error page로 대체하지 않는다.

## 멀티 클럽 context와 도메인 모델

`clubs.slug`는 클럽의 내부 canonical key입니다. Primary app origin의 공개 경로는 `/clubs/:slug`이고, 같은 path 전략은 primary domain을 붙였을 때도 유지됩니다. `club_domains.hostname`은 외부 진입 alias입니다. 등록된 alias는 Cloudflare Pages custom domain에 연결된 뒤 `ACTIVE` 상태일 때 host 기반으로 같은 클럽을 resolve합니다. Primary domain path fallback은 slug로 resolve하며 별도 `club_domains` row를 만들지 않습니다.

Platform admin의 domain 상태 확인은 `https://<hostname>/.well-known/readmates-domain-check.json` marker를 HTTPS로 가져와 `ACTIVE` 또는 `FAILED`로 저장합니다. Checker는 redirect를 따르지 않고, loopback/private/link-local/multicast/IPv6 ULA address와 4KB를 넘는 marker 응답을 실패로 처리합니다. 1차 구현은 Cloudflare account id, zone id, API token을 저장하지 않으며 Cloudflare API poller 대신 admin-triggered marker check를 사용합니다.

`clubs.status`는 운영 lifecycle이고, `clubs.public_visibility`는 공개 페이지 노출 여부입니다. 새 클럽은 `SETUP_REQUIRED`와 `PRIVATE`로 생성되며, 플랫폼 운영자가 필수 공개 정보와 활성 호스트를 확인한 뒤 `ACTIVE`와 `PUBLIC`으로 전환합니다. Public API는 `clubs.status = ACTIVE`와 `clubs.public_visibility = PUBLIC`을 모두 만족하는 클럽만 반환합니다.

클럽 context resolve 순서는 trusted `X-Readmates-Club-Slug`가 먼저이고, 없으면 trusted `X-Readmates-Club-Host`입니다. Spring은 BFF secret을 통과한 요청에서만 `X-Readmates-Club-Slug`와 `X-Readmates-Club-Host`를 신뢰합니다. browser가 직접 보낸 같은 이름의 header는 Pages Functions 또는 Vite proxy에서 제거되며, Spring API origin을 직접 호출하는 요청은 운영에서 BFF secret 검증을 통과할 수 없습니다.

로그인 세션은 플랫폼 전체에서 공유합니다. OAuth start는 현재 Pages 또는 registered host에서 시작될 수 있지만, Google callback `redirect_uri`는 `READMATES_AUTH_BASE_URL`의 primary auth origin으로 모읍니다. 성공 후 `returnTo`가 signed return state로 검증되면 클럽 path 또는 등록 host로 되돌리고, 없으면 `/app` smart entry로 이동합니다. Frontend guarded route, loader, API 401 흐름은 같은 origin의 안전한 relative path만 `/login?returnTo=...`와 OAuth start로 전달하고, absolute URL, protocol-relative URL, login/reset/invite/OAuth/root path, backslash, control character가 포함된 값은 버립니다. Absolute return URL은 primary app host, Cloudflare Pages 프로젝트 기본 origin, 또는 `ACTIVE` club domain이면서 session cookie domain 정책으로 세션을 공유할 수 있는 host만 허용합니다.

`멤버로 시작`은 일반 Google 로그인의 별칭이 아니라 명시적인 target-club join입니다. 브라우저는 먼저 same-origin JSON POST로 만료·1회용 join intent를 발급받고, 그 nonce와 `joinClub`을 OAuth start에 함께 전달합니다. 서버는 서명된 `returnTo`의 **exact raw** 경로가 `/clubs/{같은 canonical slug}/app` 또는 그 하위 경로이고 같은 session의 intent가 club·raw return path와 모두 일치할 때만 join context를 실제 provider OAuth `state`에 결합합니다. Callback은 해당 state의 context를 한 번만 소비하므로 crafted top-level GET, nonce 재사용, 다른 탭의 state 혼선, dot segment, percent-encoding, 대소문자 변형, 중복 separator, cross-club target은 join 권한을 만들지 않습니다. 한 탭의 성공 또는 실패 callback은 정상 redirect뿐 아니라 principal 해석이나 응답 작성 중 예상 밖 예외에서도 하나의 `finally` 경계로 소비한 state와 request-local context만 정리하고, Spring Security context를 제거한 뒤 servlet session ID를 정확히 한 번 회전합니다. 따라서 다른 탭의 pending authorization request/context는 보존됩니다. Provider 취소와 인지된 도메인 오류는 요청에 실린 기존 `readmates_session`이 여전히 유효하면 유지하며, 서버 검증에서 invalid/stale로 판명된 cookie만 명시적으로 만료합니다. 성공 시에도 target club이 `ACTIVE + PUBLIC`이고 정확한 `(user_id, club_id)` membership이 없을 때만 계정 이름·사용자 ID와 무관한 중립 표시 이름의 `VIEWER`를 생성합니다. 기존 `VIEWER`·`ACTIVE`는 보존하고 `LEFT`·`SUSPENDED`·`INACTIVE`·`INVITED`는 fail closed합니다. 같은 row의 동시 생성은 unique conflict 뒤 exact target을 다시 읽어 수렴합니다. raw `inviteToken` parameter가 존재하면 blank·malformed를 포함해 유효성 여부와 관계없이 guest join intent를 억제하며, 초대 수락 흐름이 항상 우선합니다. 초대 링크는 token만으로 전역 membership을 만들지 않고 초대가 속한 club context로 돌아오도록 return URL을 보존합니다.

사용자 역할은 club membership마다 독립적입니다. 현재 club membership role은 `HOST`와 `MEMBER`이고, platform admin 권한은 `platform_admins`의 `OWNER`, `OPERATOR`, `SUPPORT`로 별도 판정합니다. Platform `OPERATOR`는 club host가 아니며, 특정 클럽의 호스트 도구를 쓰려면 그 클럽 membership에서도 `HOST` 권한이 있어야 합니다.

플랫폼 소유자는 설정 중인 클럽에서 첫 호스트를 복구할 수 있습니다. `GET /api/admin/clubs/{clubId}/first-host`는 현재 상태와 역할에 맞는 조치를 제공하고 하위 `POST /preview`는 입력한 대상과 사유를 검토합니다. 원래 주소에 POST하면 해당 클럽을 잠그고 검토 결과를 다시 대조합니다. 변경과 감사 이벤트를 함께 저장하고 메일은 저장 후 발송합니다. 유효한 초대는 발송 실패가 확인된 경우에만 같은 수신자와 만료일로 링크를 교체합니다. 같은 확인을 다시 제출하면 기존 조치만 반환합니다. 직접 지정과 초대 수락은 클럽을 활성화하며 공개 범위를 바꾸지 않습니다. [ADR-0075](adr/0075-first-host-recovery.md)에 권한과 처리 범위를 정리했습니다.

오늘의 운영은 클럽별 확인 사항에 관리자 클럽 목록을 사용하고, 운영 사건은 `admin.operations`의 `/api/admin/operations/cases` 목록·상세와 acknowledge/snooze/resolve API로 처리합니다. 이 slice는 클럽 readiness·domain·첫 호스트, 알림 실패·backlog, AI failed/stale job, 회차 마감 위험의 네 source를 allowlist된 signal로 투영하고 Flyway V47의 `admin_operation_cases`, immutable `admin_operation_case_events`, `admin_operation_source_status` ledger를 소유합니다. Case는 `OPEN`, `ACKNOWLEDGED`, `SNOOZED`, `RESOLVED`로 전이하며 동일 source identity가 다시 나타나면 같은 case가 재개방됩니다. Source 조회 실패는 `UNAVAILABLE`, 정책상 AI 비활성은 `DISABLED`로 구분하고 어느 쪽도 가짜 incident나 해결 이력을 만들지 않습니다.

[운영 사건 수집 범위](adr/0095-operation-case-coverage.md)에 따라 마감 요약과 사건 수집을 구분합니다. 활성 클럽의 마감·게시 회차를 날짜·회차 번호·ID 역순으로 200개씩 읽습니다. `GET /api/admin/today/closing-risks`는 미완료 25건을 확보하거나 후보를 모두 확인하면 멈추고 조회한 범위에서 긴급도순으로 최대 25건을 반환합니다. 클럽 상세 요약은 최근 50회 중 최대 5개입니다. 운영 사건은 모든 후보를 조회한 뒤에만 이전 신호를 종료합니다. 조회 실패는 해소 근거가 되지 않습니다.

[마감 확인 대상 제외](adr/0097-closing-scope.md)에 따라 확인한 회차에서 문제가 사라진 경우와 회차 자체가 수집 범위에서 빠진 경우를 구분합니다. V61 이후 후자는 `CLOSING_OUT_OF_SCOPE` 이력과 `outOfScope=true`로 표시합니다. V63부터 [마감 대상 제외 당시 정지 확인](adr/0100-suspended-closing.md)에 따라 정지된 클럽과 해당 마감·게시 회차가 모두 확인되면 `CLOSING_CLUB_SUSPENDED`와 `clubSuspendedAtExclusion=true`로 구분합니다. 정지 여부는 제외된 사건 200건씩 일괄 조회합니다. 이력은 당시 확인한 사실만 나타냅니다.

[마감 업무 회차 식별](adr/0101-closing-case-number.md)에 따라 V64의 `closing_session_number`에 활성 마감 신호의 회차 번호를 남깁니다. 업무 목록·상세·변경 응답의 `closingSessionNumber`는 번호를 확인할 수 없으면 null입니다. 대상 제외와 해결 이력에는 책 제목을 불러오지 않습니다. 화면에서는 번호가 없는 건과 같은 클럽에서 회차 번호가 겹치는 건에 관리 번호를 붙입니다. 이전 사건의 번호는 추정하지 않습니다. 상태 필터는 `RESOLVED`를 공유하고 화면에서는 해결과 대상 제외 건수를 나눕니다. 과거 종료 사유는 유지합니다. 재확인할 수 없는 회차의 수동 해결은 `CASE_SOURCE_UNAVAILABLE`로 거절합니다.

[동시 조회](adr/0098-operation-refresh.md)에서 사건 반영은 신호 종류별 상태 행을 잠그며 해당 쓰기 트랜잭션만 READ COMMITTED를 사용합니다. 기존 사건을 200개씩 확인하고 표시 정보가 그대로인 미확인·확인 사건은 관측 시각만 묶어 갱신합니다. 생성과 보류 만료, 해결과 재발생은 개별 이력을 보존합니다. 수집 순서가 뒤집혀도 이미 종료된 마감 사건을 과거 신호로 다시 열지 않습니다.

[관리자 미해결 업무와 이력](adr/0104-admin-inbox.md)은 기본 목록에 OPEN, ACKNOWLEDGED, SNOOZED를 요청해 첫 페이지부터 미해결 업무를 확인합니다. 상단의 미해결·긴급·미배정·내 담당·보류는 플랫폼 전체에 대한 집계입니다. 집계와 회차 마감, 해결·대상 제외를 선택하면 기존 조건과 커서를 교체합니다. 상태 없는 기존 상세·커서 주소에는 전체 상태를 허용합니다. 보류는 담당자를 바꾸지 않습니다. 확인 처리할 때 담당자가 비어 있으면 처리한 사람을 지정합니다.

[담당 구분](adr/0129-operation-assignment.md)은 업무 목록·상세·변경 응답의 `assignment`로 제공합니다. 서버가 저장된 담당자와 현재 관리자를 비교해 `UNASSIGNED`, `ME`, `OTHER` 중 하나를 정하며 담당자의 이름, 이메일, 식별자는 반환하지 않습니다. `counts.unassigned`는 담당자가 없는 전체 미해결 업무 수이고, `assignee=UNASSIGNED`는 페이지를 나누기 전에 적용합니다. 이전 서버의 응답에 `assignment`가 없으면 미배정으로 추정하지 않고 `assignedToMe`를 따릅니다. `counts.unassigned`가 없으면 미배정 집계 버튼을 숨깁니다. 이전 서버가 저장된 미배정 주소를 400으로 거절하면 조건 초기화를 제공합니다. 호스트가 이어서 할 일은 담당 구분과 별도로 표시합니다.

[목록 밖의 관리자 업무](adr/0106-admin-linked-case.md)는 목록 조회가 성공한 뒤 주소에 지정된 업무 한 건을 별도로 확인합니다. 이 업무를 조회한 목록의 행이나 건수에 합치지 않습니다. 상세 식별자 불일치, 접근 거부, 없는 업무는 같은 안내로 처리합니다. 상세가 목록 버전보다 오래되면 갱신될 때까지 변경을 막습니다. 충돌이 발생하면 목록과 상세를 다시 읽고 변경 명령은 재전송하지 않습니다. 상태와 커서가 없는 기존 상세 주소를 닫을 때 전체 상태를 명시해 같은 범위로 돌아갑니다.

[마감 수집 시각과 사건](adr/0103-closing-scan-commit.md)은 수집 성공 시 한 트랜잭션에서 반영합니다. 동시에 목록을 조회해도 사건보다 성공 시각이 먼저 보이지 않습니다. 신규 생성과 동일 조건의 재발생, 해결 및 제외를 200개씩 처리하고, 표시 정보가 바뀐 재발생은 개별 처리합니다. 저장 실패 시 성공 시각과 사건, 이력이 함께 이전 상태로 돌아갑니다.

오늘 업무 목록은 미해결 회차의 ID를 중복 제거한 뒤 같은 API의 `sessionId`에 최대 25개씩 쉼표로 연결해 조회합니다. 회차·클럽·호스트 마감 경로가 모두 일치한 경우에만 책 이름을 붙입니다. 조회 권한은 요약과 동일하며 지정 조회와 해결 재검증은 마감 추적 원장을 갱신하지 않습니다. 회차 자체를 확인할 때 해당 클럽의 활성 호스트는 호스트 마감으로, 그 외 관리자는 `closingSession`으로 지정한 클럽 운영 현황으로 이동합니다. 클럽과 회차가 일치하지 않으면 확인 불가로 표시합니다. 모바일의 `case` 주소는 상세를 열고 목록 복귀 시 `view=list`로 선택과 필터를 보존합니다. 해결 확인은 해당 사건을 재검증하고 발송이나 마감을 실행하지 않습니다.

OWNER와 OPERATOR만 case lifecycle을 변경하고 SUPPORT는 safe projection만 읽습니다. Resolve는 exact source identity가 사라졌음을 authoritative하게 재검증해야 하며 active 또는 확인 불가 signal은 fail closed합니다. Case API는 safe summary code, aggregate impact, source freshness, canonical detail link만 노출하고 raw email·recipient·transcript·provider error·생성 JSON·private member content를 투영하지 않습니다. Frontend는 feature-owned operations API/query/model을 거쳐 queue와 inspector를 구성하며 기존 club publication, notification replay, AI recovery, support grant mutation route는 그대로 각 domain이 소유합니다. 범용 execute endpoint는 없습니다.

Platform admin club operations는 `/api/admin/clubs/{clubId}/operations`에서 현재 클럽의 readiness, lifecycle, host/member/session counts, notification health, AI usage summary를 aggregate-only read model로 반환합니다. Support workbench는 `/api/admin/support/search`, `/api/admin/support/grants`를 사용해 masked email 중심 사용자 검색, active grant ledger, grant create/revoke를 처리합니다. Support access grant 생성은 OWNER 권한, 활성 platform admin grantee, eligible club, 중복 active grant 없음, 24시간 이내 만료, non-blank reason을 모두 만족해야 합니다.

Platform admin AI Ops는 `readmates.aigen.enabled=true`일 때 `/api/admin/ai-generation/summary`, `/api/admin/ai-generation/jobs`, `/api/admin/ai-generation/jobs/{jobId}`, `/api/admin/ai-generation/jobs/{jobId}/force-cancel`을 사용합니다. 요약과 job ledger는 provider/model/status/error/cost 중심의 안전한 projection만 반환하고, force-cancel은 platform admin actor, 이전/다음 상태, 결과, 안전한 error code를 Flyway V34 `ai_generation_admin_action_audit`에 기록합니다.

Public cache, 멤버 알림 deep link, host 알림 운영 ledger는 club id 또는 club slug를 포함해 scope를 나눕니다. 공개 cache key는 club id 기준으로 분리하고, 알림 link는 `/clubs/:slug/app/**` canonical path를 사용해 로그인 후에도 원래 클럽 화면으로 복귀합니다.

## 서버 내부 구조

Backend는 단일 Spring Boot 모듈을 유지하면서 feature package 안에서 클린 아키텍처 경계를 나눕니다. 완전히 전환된 서버 API slice는 feature별로 아래 방향을 따릅니다.

```text
adapter.in.web
  -> application.port.in
  -> application.service
  -> application.port.out
  -> adapter.out.persistence
```

현재 이 chain을 따르는 slice는 `publication`, `archive`, `browse`, `feedback`, `session`, `sessionclosing`, `sessionrecord`, `sessionimport`, `note`, `auth`, `notification`, `club`, `admin.audit`, `admin.analytics`, `admin.health`, `admin.operations`, `aigen`, `observability`입니다. 전체 목록과 유형은 `ServerArchitectureBoundaryTest`의 slice registry가 기준입니다. Disabled password/password-reset/dev-invitation accept endpoint는 `410 Gone` stub으로 남습니다. Auth의 OAuth filter, success handler, cookie/session 보안 구성은 `auth.infrastructure.security`와 `auth.adapter.in.security`에 따로 둡니다.

Application authorization에는 Spring principal 자체가 아니라 capability-only 순수 Kotlin 값인 `ClubActor`와 `PlatformActor`를 사용합니다. 두 actor는 식별자와 capability 집합만 가지며 Spring, role/status enum, email, account name, display name, avatar 또는 profile data를 소유하지 않습니다. `CurrentMember`, `CurrentPlatformAdmin`, `CurrentUser`는 아직 다른 slice의 inbound carrier로 사용되므로 유지하고, 전환된 controller와 security boundary에서 필요한 actor로 변환합니다.

Auth는 trusted club slug/host header의 HTTP 추출과 우선순위를 `auth.adapter.in.security`에서 소유하고 club의 resolve input port를 호출합니다. 같은 auth feature의 web/security inbound package는 이 helper를 공유할 수 있지만 다른 feature의 inbound helper를 import할 수 없습니다. Auth servlet-security filter와 OAuth success handler는 concrete service가 아니라 auth input port와 application model을 주입받습니다. Membership/access policy는 club이 소유하고, application feature 방향은 `auth -> club`만 유지합니다. Club은 invitation-token output port를 소유하고 auth가 구현하므로 역방향 `club -> auth`는 없습니다.

Notification slice는 MySQL `notification_event_outbox`를 이벤트 source of truth로 유지합니다. Relay scheduler가 publish 가능한 row를 Kafka topic `readmates.notification.events.v1`로 발행하고, 같은 Spring Boot 모듈의 Kafka consumer가 이벤트별 수신자를 계산해 멤버 선호도를 적용한 뒤 `notification_deliveries`와 `member_notifications`를 만듭니다. 이메일 발송은 `notification_deliveries`의 `EMAIL` row를 기준으로 재시도 가능한 side effect로 처리하고, in-app 알림은 `member_notifications`가 멤버 inbox source of truth입니다. 이벤트 발행 상태는 `notification_event_outbox`, 채널별 발송/skip 상태는 `notification_deliveries`, 멤버 inbox 상태는 `member_notifications`에 저장합니다.

알림과 Kafka가 켜지면 알림 소비자는 AI 기능과 독립적으로 등록됩니다. 중계는 여기에 작업자 활성화가 필요합니다. 알림과 작업자가 켜진 경우 전달 스케줄러가 같은 고정 간격으로 처리 시점이 된 이메일을 가져옵니다. 운영자가 재처리한 이메일도 같은 전달 행에서 다시 처리합니다. Kafka 발행 작업자는 만료된 발행 건을 회수할 때 다른 트랜잭션이 잠근 행을 건너뜁니다. 잠금이 풀린 다음에도 임대가 만료된 상태면 다음 조회에서 다시 회수할 수 있습니다. Kafka 발행 직후 성공 상태를 저장하다 잠금 충돌이 발생하면 기존 소유 시각을 조건으로 그 저장만 한 번 더 시도합니다.

[마감 알림의 완료 근거](adr/0110-closing-after-email-skip.md)는 같은 클럽·회차의 최신 피드백 공개 또는 기록 수정 공지입니다. 호스트 마감 응답의 최근 알림에는 앱 등록 수 `inAppSent`, 메일 서비스 수락 수 `emailSent`, 수동 요청의 예상 수 `expectedInApp`과 `expectedEmail`이 포함됩니다. 예상 수가 없는 경우에는 null입니다. 최근 요청은 중계 성공, 실제 전달 한 건 이상, 미처리와 실패 없음, 채널별 예상 수 일치를 모두 확인한 뒤 `PUBLISHED`가 됩니다. 메일 수락 수에는 수신 조건 변경으로 생략한 건을 넣지 않습니다. 예상 메일 수를 검증할 때만 [첫 발송 또는 자동 재시도에서 자격을 잃은 건](adr/0112-email-claim-eligibility.md)인 `sendSkipped`와 관리자 재처리 이력과 사유가 확인된 `replaySkipped`를 수락 수에 합산합니다. 최초 수신 제외는 계산에 쓰지 않습니다. 실패·중단은 우선 표시됩니다. 미완료 응답의 `deliveryIssue`가 `NO_DELIVERY`이면 실제 전달이 없고, `SOURCE_UNAVAILABLE`이면 원문 확인이 필요합니다. 이전 공지의 미해결 이메일 건수 `previousFailedEmails`는 같은 클럽과 회차의 기록 공지에 한정하며 최신 요청의 완료 여부와 별개입니다. 클럽 운영 현황은 `notificationHealth.recordFailures`에 해당 클럽의 기록 공지 중 실패한 이메일이 남은 요청을 최근 변경 순으로 최대 다섯 개까지 제공합니다. 요청 번호와 회차 번호, 공지 종류, 실패 이메일 수만 포함합니다. `/app/host/sessions/:sessionId/closing?view=notifications`에서 해당 회차의 발송 요청과 최근 결과를 확인합니다. 운영 사건에서 전달 실패·중단, 임대 시간이 지난 전송, 재처리 대기·진행을 클럽별로 집계합니다. 조건이 겹치는 전달은 한 건으로 셉니다. 플랫폼 사건에는 발행 실패·중단과 발행 지연만 포함합니다. 클럽별 알림 요약의 25건 제한은 사건 수집에 적용되지 않습니다.

호스트가 다음 책을 공개하거나 피드백 문서·세션 기록을 적용하는 콘텐츠 mutation은 알림 발송과 분리됩니다. 다음 책 변경은 콘텐츠 revision만 갱신하고, 세션 기록 적용은 콘텐츠·immutable revision·`session_record_apply_receipts`만 한 트랜잭션에서 갱신합니다. 이 경로는 legacy host-action decision이나 outbox row를 만들지 않고 현재 `contentRevision`을 가진 composer context만 반환합니다. `readmates.host-action-confirmation.required`는 staged session-record capability 노출만 제어하며 dispatch를 다시 결합하지 않습니다.

호스트 수동 알림은 별도 composer를 통해 같은 outbox 파이프라인에 들어갑니다. 호스트는 `/api/host/notifications/manual/options`에서 세션별 템플릿, 현재 `contentRevision`, 대상 멤버, 최근 수동 발송 이력을 읽고, `/api/host/notifications/manual/preview`로 대상 수와 이메일 선호도 skip/missing 경고를 확인한 뒤, `/api/host/notifications/manual`로 확정합니다. Preview는 selection hash와 10분 TTL을 가진 `notification_manual_dispatch_previews` row로 저장되고, 확정 시 `notification_manual_dispatches`와 `notification_event_outbox` row가 같은 트랜잭션에서 만들어집니다. Stale content revision, 만료된 preview, 선택 대상 변경, 클럽 밖·비활성 회원, 같은 session/template/revision의 중복 발송은 fail closed하며, 재발송은 명시적인 `resendConfirmed`가 필요합니다. `NEXT_BOOK_PUBLISHED`, `SESSION_REMINDER_DUE`, `FEEDBACK_DOCUMENT_PUBLISHED`, `SESSION_RECORD_UPDATED`만 수동 템플릿으로 열리며, `REVIEW_PUBLISHED`는 사용자가 작성한 서평 이벤트에 묶인 자동 알림으로 유지합니다.

```text
content mutation -> content/revision/apply receipt only
manual options -> preview -> confirm -> manual dispatch + outbox
policy ON scheduler -> automatic reminder outbox
```

`NotificationDeliveryEngine`은 claimed email delivery의 SMTP 전송, retry/dead 전환, redacted error 저장, metrics/logging을 한 곳에서 처리하고, automatic event dispatch path, manual event dispatch path, pending-delivery worker path가 같은 engine을 사용합니다. 이메일 copy는 `notification.application.model`의 순수 template helper가 in-app 제목/본문/deep link, 이메일 subject, plain text, HTML을 함께 렌더링하고, SMTP adapter는 HTML이 있으면 plain text fallback을 포함한 multipart MIME으로 발송합니다. 호스트 알림 상세 API는 subject, masked recipient, deep link, allowlist metadata만 노출하고 plain/HTML body는 노출하지 않습니다. 테스트 메일 audit은 별도 `notification_test_mail_audit` table에 masked email과 hash만 저장합니다. 발행 조건, 생성 시점, relay/consumer 주기, 재시도 정책은 [OCI backend runbook](../deploy/oci-backend.md#email-notification-operations)을 기준으로 운영합니다. 패키지 경계는 아래처럼 web/scheduler/Kafka inbound adapter, application service, outbound port, persistence/mail/Kafka adapter로 나눕니다.

Platform admin 알림 운영은 `/api/admin/notifications/snapshot`, `/api/admin/notifications/events`, `/api/admin/notifications/deliveries`, `/api/admin/notifications/replay-preview`, `/api/admin/notifications/event-replay-preview`, `/api/admin/notifications/stopped-event-replay-preview`, `/api/admin/notifications/replay-confirm`, `/api/admin/notifications/replay-outcome`을 사용합니다. Snapshot과 ledgers는 outbox/delivery 상태, relay lag, 실패 cluster, club별 health를 aggregate 중심으로 보여주며 raw email body나 원문 recipient를 노출하지 않습니다. Replay는 OWNER/OPERATOR만 사용할 수 있고, preview는 최대 1,000개(설정 범위 `1..5000`)의 byte-exact `EMAIL` + `FAILED|DEAD` + `MAIL_RETRYABLE|MAIL_PERMANENT` delivery identity와 상태를 10분 TTL, actor, optional club scope, canonical selection hash에 고정합니다. Ambiguous·expired·invalid-content·null/blank·unknown·case/padding lookalike는 고정 warning count로만 남고 target에서 제외됩니다.

[마감 공지 진단](adr/0115-admin-closing-notification.md)은 오늘의 회차 정보와 클럽 운영 현황에서 멤버 알림이 남은 회차에만 `notificationIssue`로 제공합니다. 같은 클럽·회차의 최신 피드백 또는 기록 수정 요청을 고릅니다. 미요청, 중계 대기·실패·중단, 원문 확인, 실제 전달 없음, 전달 수 확인, 메일 처리 중·재시도·지연·중단을 구분합니다. 해결 이력에 현재 진단을 붙이지 않습니다. 이전 서버에서 진단이 없으면 기존 마감 사유를 보여줍니다.

대기와 실패 상태인 메일의 처리 예정 시각에서 DB 시각으로 5분 이상 지났다면 `overdueEmails`와 `oldestOverdueMinutes`에 건수와 최장 경과 분을 제공합니다. 전송 중인 메일은 제외합니다. 중단과 지연이 함께 있으면 중단을 먼저 표시하고 지연 수를 남깁니다. 작업자의 가동 상태와 마감 업무 심각도는 이 값으로 변경하지 않습니다.

소유자와 운영자가 마감 업무에서 요청 내역을 열면 `review=inspect`에서 재처리 도구를 숨깁니다. 중단된 메일을 확인할 때는 `review=stopped`에서 `POST /api/admin/notifications/stopped-event-replay-preview`를 사용합니다. 클럽·요청을 모두 검증하고 기존 재처리 가능 조건에서 상태를 `DEAD`로 제한합니다. 지원 담당자에게 같은 권한을 주지 않습니다. 일반 알림 원장의 재처리 경로는 유지합니다.

전달 이력에서는 페이지를 나누기 전에 이메일 채널과 재시도 대기 또는 중단 상태를 함께 조회합니다. 발송 요청 한 건을 선택하면 클럽과 요청 식별자를 함께 보내며, 요청 전용 미리보기는 두 값이 모두 필요합니다. 다른 클럽의 요청이면 404를 반환합니다. 요청별 미리보기 실패 시 클럽 또는 전체 미리보기로 자동 전환하지 않습니다. 재처리 후보와 제외 수, 선택 해시 및 확정 시점 검증을 같은 범위에 맞춥니다. 이전 미리보기의 저장 형식은 그대로 유지합니다.

관리자 재처리 이메일을 가져갈 때 작업자가 현재 클럽과 소속의 활성 상태, 이메일 유무, 전체 및 종류별 수신 설정을 확인합니다. 미응답자 공지에는 회차와 현재 응답 조건도 적용합니다. [기록 공지 재처리](adr/0111-replay-record-access.md)는 피드백 문서나 모임 기록을 멤버 앱에서 열 수 있는 회차인지 확인합니다. 공개 사이트 게시 상태는 판단에 사용하지 않습니다. 자동 피드백은 문서 버전을 대조합니다. 수동 피드백은 최초 발송과 동일하게 반영된 기록 버전을 우선하고 없으면 문서 버전을 사용합니다. 원문이 없거나 지정한 버전이 바뀐 경우 `REPLAY_SOURCE_UNAVAILABLE`로 생략합니다. 자동 피드백과 참석 확정자 공지는 실제 출석을, 참여자 공지는 활성 참여를 재확인합니다. 자격을 잃으면 해당 행을 `SKIPPED`로 처리하고 영수증에 발송 생략으로 표시합니다. 만료된 발송 작업을 회수할 때는 다른 작업자가 잠근 행을 건너뛰고 선택한 행의 기한과 범위를 다시 검사해 기본 키 기준으로 최대 200건씩 갱신합니다.

Confirm은 live filter를 다시 실행하거나 새 event/outbox row를 만들지 않습니다. Preview target 중 status, attempt count, failure code, `updated_at`, lease가 그대로인 delivery만 직접 `PENDING`으로 되돌리고 달라진 row는 skip합니다. Delivery reset, 단일 `ADMIN_NOTIFICATION_REPLAY_CONFIRMED` platform audit, immutable confirmation receipt, preview consume는 하나의 트랜잭션이며 같은 actor/hash 명령의 응답 유실 재시도는 저장된 receipt를 반환합니다. Flyway V48은 exact targets와 receipt를 추가하고, V35 legacy v1 preview는 확정 결과를 지어내지 않으며 새 preview가 필요합니다.

[V50](../../server/src/main/resources/db/mysql/migration/V50__track_notification_replay_outcome.sql)은 재처리한 전달 행에 마지막 미리보기 ID를 저장합니다. `GET /api/admin/notifications/replay-outcome`은 `previewId`와 선택한 `clubId`로 확정한 본인과 당시 역할·범위를 확인합니다. 전체 클럽으로 확정한 경우에만 `clubId`를 생략합니다. 응답은 확정 시각과 접수·확정 시 제외 수, 접수한 메일의 상태별 건수입니다. 재처리 접수와 메일 서비스의 발송 완료를 구분합니다. 호스트가 중단된 메일을 복구하면 기존 연결을 해제합니다. 과거 자료, 후속 재처리 또는 연결이 사라진 건은 미확인으로 남깁니다. [ADR-0077](adr/0077-notification-replay-outcome.md)을 따릅니다.

Platform admin 감사 ledger는 `/api/admin/audit/events`와 `/admin/audit`에서 기존 `platform_audit_events`, `club_audit_events`, `ai_generation_audit_log`, `admin_notification_replay_previews`를 읽기 전용 cursor ledger로 통합합니다. Replay preview row는 v2 prepared/consumed 또는 v1 legacy evidence로만 투영하고, 확정 성공은 `platform_audit_events.ADMIN_NOTIFICATION_REPLAY_CONFIRMED` 한 건만 투영합니다. Persisted actor role과 optional club scope를 보존하며 source별 allowlist projection만 응답하므로 raw confirm reason, recipient/email, provider response, delivery ID list, raw metadata JSON, email body, transcript, generated result JSON은 노출하지 않습니다. Analytics와 호환되도록 date range, club scope, source slice, action category, actor role, outcome 필터 이름을 고정합니다.

```text
notification
  adapter.in.web / adapter.in.scheduler / adapter.in.kafka
  application.port.in
  application.service
  application.port.out
  adapter.out.persistence / adapter.out.mail / adapter.out.kafka
```

| 영역 | 현재 패키지 | 역할 |
| --- | --- | --- |
| Web/scheduler/Kafka adapter | `publication.adapter.in.web`, `archive.adapter.in.web`, `feedback.adapter.in.web`, `session.adapter.in.web`, `session.adapter.in.scheduling`, `sessionclosing.adapter.in.web`, `sessionimport.adapter.in.web`, `note.adapter.in.web`, `auth.adapter.in.web`, `notification.adapter.in.web`, `notification.adapter.in.scheduler`, `notification.adapter.in.kafka`, `admin.audit.adapter.in.web`, `admin.health.adapter.in.web`, `admin.operations.adapter.in.web`, `aigen.adapter.in.web`, `aigen.adapter.in.messaging`, `aigen.adapter.in.scheduling`, `shared.adapter.in.web` | HTTP request validation, `CurrentMember` 주입, input use case 호출, scheduler trigger, Kafka listener dispatch, response mapping; shared health endpoint |
| Security adapter/infrastructure | `auth.adapter.in.security`, `auth.infrastructure.security` | Spring Security `Authentication` 해석, OAuth/session filter, cookie/security wiring |
| Inbound port | `publication.application.port.in`, `archive.application.port.in`, `feedback.application.port.in`, `session.application.port.in`, `sessionclosing.application.port.in`, `sessionimport.application.port.in`, `note.application.port.in`, `auth.application.port.in`, `notification.application.port.in`, `club.application.port.in`, `admin.audit.application.port.in`, `admin.health.application.port.in`, `admin.operations.application.port.in`, `aigen.application.port.in` | controller, messaging adapter, scheduler가 concrete service 대신 의존하는 use case contract |
| Application service | `publication.application.service`, `archive.application.service`, `feedback.application.service`, `session.application.service`, `sessionclosing.application.service`, `sessionimport.application.service`, `note.application.service`, `auth.application`/`auth.application.service`, `notification.application.service`, `club.application.service`, `admin.audit.application.service`, `admin.health.application.service`, `admin.operations.application.service`, `aigen.application.service` | command/query orchestration과 권한 확인, retryable side effect 처리 |
| Outbound port | `publication.application.port.out`, `archive.application.port.out`, `feedback.application.port.out`, `session.application.port.out`, `sessionclosing.application.port.out`, `sessionimport.application.port.out`, `note.application.port.out`, `auth.application.port.out`, `notification.application.port.out`, `club.application.port.out`, `admin.audit.application.port.out`, `admin.health.application.port.out`, `admin.operations.application.port.out`, `aigen.application.port.out` | application service가 persistence/mail/HTTP 세부사항 없이 호출하는 contract와 adapter-facing model을 소유하며, outbound adapter는 concrete application service가 아니라 이 contract/model에 의존 |
| Persistence/mail/Kafka/HTTP adapter | `publication.adapter.out.persistence`, `archive.adapter.out.persistence`, `feedback.adapter.out.persistence`, `session.adapter.out.persistence`, `sessionclosing.adapter.out.persistence`, `sessionimport.adapter.out.persistence`, `note.adapter.out.persistence`, `auth.adapter.out.persistence`, `club.adapter.out.persistence`, `club.adapter.out.http`, `notification.adapter.out.persistence`, `notification.adapter.out.mail`, `notification.adapter.out.kafka`, `admin.audit.adapter.out.persistence`, `admin.health.adapter.out`, `admin.operations.adapter.out.persistence`, `admin.operations.adapter.out.source`, `admin.operations.adapter.out.observability`, `aigen.adapter.out.persistence`, `aigen.adapter.out.redis`, `aigen.adapter.out.messaging`, `aigen.adapter.out.llm` | JDBC query와 row mapping, domain marker HTTP check, 외부 provider/mail/Kafka publish 세부 구현을 소유하는 outbound adapter |
| Closing read model | `sessionclosing.adapter.in.web`, `sessionclosing.application.*`, `sessionclosing.adapter.out.persistence` | 기존 세션·기록·피드백·알림·공개 기록 데이터를 조합해 host-safe 회차 클로징 상태를 계산하는 read-side slice |
| Redis adapter | `auth.adapter.out.redis`, `publication.adapter.out.redis`, `note.adapter.out.redis`, `aigen.adapter.out.redis`, `shared.adapter.out.redis` | 선택적 Redis rate limit/cache/invalidation, AI generation job handoff/cost counter 구현. application service는 Redis adapter가 아니라 port에만 의존 |

표는 대표 package입니다. `browse`, `sessionrecord`, `admin.analytics`도 같은 `adapter.in.web -> port.in -> service -> port.out -> adapter.out.*` 구조이고, `observability`는 outbound 없이 inbound web과 application만 둡니다.

전환된 controller는 legacy repository, `JdbcTemplate`, persistence adapter를 직접 주입받지 않습니다. 인증된 사용자는 controller method에서 `CurrentMember`로 받으며, resolver가 `ResolveCurrentMemberUseCase`를 통해 멤버 정보를 조회합니다.

새 기능이나 전환된 slice에서는 기존 repository를 controller에 다시 주입하지 않고, 필요한 경우 inbound port, application service, outbound port와 adapter를 먼저 둡니다.

Messaging/Kafka 및 scheduling inbound adapter도 같은 방향을 따릅니다. transport와 cadence는 adapter가 소유하고 application input port만 호출하며, concrete application service나 sibling outbound adapter를 직접 주입하지 않습니다. 안전한 queue/provider/delivery failure 분류, Kafka routing envelope, Redis job-list availability 같은 내부 모델은 application이 소유합니다. 따라서 adapter는 raw provider/Redis/transport 예외나 그 message를 HTTP detail이나 metric tag로 전달하지 않습니다.

Application package는 Spring Web/HTTP type, HTTP client, adapter 구현체에 의존하지 않습니다. Application service는 feature application error를 던지고, HTTP status와 response mapping은 `adapter.in.web`의 controller 또는 error handler가 맡습니다. 외부 HTTP가 필요한 기능은 application outbound port를 정의하고 `adapter.out.http` 구현으로 분리합니다.

Outbound adapter(외부 HTTP/Redis)는 `shared.adapter.out.resilience.OutboundCircuitBreakers`를 통해 Resilience4j CircuitBreaker로 감싼다. CircuitBreaker 타입은 `adapter.out` 안에만 존재하며(application/domain 의존 금지, ArchUnit `application packages do not depend on resilience4j types`로 강제), 회로가 열리면 기존 fail-open 결과를 반환한다. 상태 전이는 `readmates.resilience.state_transition` / `readmates.resilience.short_circuited` Micrometer 카운터와 `/admin/health`의 `outbound-resilience` 카드로 관측한다.

Notification scheduler는 inbound adapter입니다. Relay/delivery deadline, retry, failure 분류, backlog snapshot은 notification application이 소유하고, SMTP/Kafka transport 예외는 adapter에서 bounded application result로 바꿉니다.

Notification Kafka transport도 방향별로 분리합니다. producer configuration은 `notification.adapter.out.kafka`에 남고, consumer factory, error handler, DLT recoverer, listener container와 consumer failure classification은 `notification.adapter.in.kafka`가 소유합니다. inbound consumer configuration은 producer configuration이나 outbound-owned properties alias를 경유하지 않습니다.

아키텍처 경계는 `ServerArchitectureBoundaryTest`에서 강제합니다 (ADR-0002). 이 테스트의 all-inbound slice registry는 web, messaging/Kafka, scheduler, adapter security, auth servlet-security package와 `sessionimport` `WORKFLOW` slice를 포함한 전환 surface를 등록합니다. 등록된 inbound adapter가 legacy repository, `JdbcTemplate`, outbound persistence/Redis adapter, Spring Data Redis에 직접 의존하지 않는지, application package가 adapter, Spring JDBC, Spring DAO, Spring Data Redis, Spring Web/HTTP 세부사항에 의존하지 않는지 확인합니다. `admin.operations`에는 같은 application dependency 규칙을 직접 적용하고, `aigen.application`은 `CurrentMember` 같은 web/session carrier 대신 application-safe actor value를 사용해야 하며, domain package는 web/JDBC/persistence 세부사항에 의존하지 않습니다.

`ServerArchitectureInventoryTest`(boundary/feature)와 `ServerQualityRatchetTest`(Detekt/ktlint)는 부채 ledger를 고정합니다. 목표 구조가 아니라 줄여 나갈 debt inventory입니다.

| Ledger | current + retired = approved |
| --- | --- |
| Boundary import (`server/config/architecture/`) | `0 + 39 = 39` |
| Application feature dependency | `37 + 4 = 41`, cyclic component 0개 |
| Detekt baseline (`server/config/detekt/`) | `437 + 24 = 461` |
| ktlint baseline (`server/config/ktlint/`) | `171 + 0 = 171` |

- 부채를 없애면 같은 변경에서 current baseline의 identity를 지우고 retired ledger에 그대로 옮깁니다.
- retired identity 삭제, approved seed 증가, 같은 크기 identity 바꿔치기, baseline 재생성은 허용하지 않습니다.
- Detekt rule threshold(`server/config/detekt/detekt.yml`)는 v2.5.0에서 완화됐지만 baseline 파일과 위 partition은 그대로입니다.
- Feature ledger의 retired edge는 `club|auth`, `sessionrecord|sessionimport`, `sessionrecord|session`, `aigen|session`입니다. 순방향 `sessionimport|sessionrecord`, `session|sessionrecord`는 current입니다.

Session-record 경계의 핵심 계약:

- Session-record application이 소유한 `ReplaceSessionRecordContentPort`를 `sessionimport`가 구현해 live content를 교체합니다.
- `SessionRecordApplyService.apply`의 바깥 `@Transactional`이 live 교체, immutable revision, receipt, draft 삭제를 한 transaction으로 묶습니다. Cache invalidation은 after-commit입니다.
- Snapshot codec은 output port `SessionRecordSnapshotCodec`와 Jackson adapter가 소유합니다. Schema `readmates-session-record:v1`, deterministic JSON, exact-byte SHA-256 계약을 유지합니다.
- History 정렬(`HostSessionHistoryType.typeSort`), `SessionRecordVisibility`, `InvalidHostSessionHistoryCursorException`은 session-record application model이 소유합니다.

큰 persistence/service class는 책임별 협력 객체로 나뉘어 있습니다(수동 알림 persistence, 호스트 세션 write, 플랫폼 관리자 알림 replay, Redis AI job store, 세션 기록 persistence). 각 façade(`JdbcManualNotificationDispatchAdapter`, `JdbcHostSessionWriteAdapter`, `JdbcSessionRecordAdapter` 등)가 기존 port bean과 transaction 경계를 유지합니다.

## CQRS Read vs Write Package Split

ReadMates 서버는 도메인 패키지를 다음 두 형태로 운영합니다.

### Write-side (domain/ 포함)
- `auth`, `club`, `session`, `notification`
- 상태를 가진 entity, 도메인 enum, 비즈니스 invariant
- `application/` 은 command use case와 도메인 객체 조작
- 트랜잭션 mutation을 수행

### Read-side (domain/ 없음)
- `note`, `publication`, `archive`, `browse`, `sessionclosing`, `admin.audit`, `admin.analytics`
- `application/model/` 의 read DTO + `JdbcXxxAdapter` 직접 query
- 도메인 엔티티 없이 query result 모델만 정의
- 순수 read-only service에는 `@ReadOnlyApplicationService`(`shared/architecture/`)를 붙입니다. 현재 `note`, `publication`, `archive`, `browse`, `admin.audit`, `admin.health`에 있습니다. 규칙은 이 marker가 붙은 service에 적용됩니다.

### Ops Read-side
- `observability` — 프런트 telemetry batch를 받아 Micrometer metric으로 기록합니다. 영속 상태가 없습니다.
- `admin.health` — 운영 상태 snapshot과 deploy ledger를 provider/adapter에서 읽어 aggregate card model로 반환합니다.
- Mutation surface가 아니며, `@ReadOnlyApplicationService`인 application service는 provider 결과를 card-local failure로 격리합니다. `PlatformAdminHealthRefreshScheduler`는 `admin.health.adapter.in.scheduling`의 인바운드 어댑터이며 `RefreshPlatformAdminHealthUseCase`만 호출합니다. scheduler와 HTTP controller는 concrete service나 provider에 직접 의존하지 않습니다.

`readmates.admin.health`는 typed startup configuration입니다. 기본값은 `refresh-interval=10s`, `freshness=30s`, `provider-deadline=2500ms`, executor `threads=4`, `queue-capacity=16`, `shutdown-await=5s`, Prometheus `base-url=http://prometheus:9090`, `connect-timeout=500ms`, `connection-request-timeout=500ms`, `read-timeout=2000ms`입니다. 모든 duration은 양수여야 하고 `refresh-interval < freshness`, 각 Prometheus timeout은 `provider-deadline` 이하여야 합니다. executor thread는 1–16, queue capacity는 1–1024 범위이며 base URL은 host를 가진 absolute HTTP(S) URL이어야 합니다. 이 조건 중 하나라도 어기면 Spring context가 health executor를 만들기 전에 startup을 실패시킵니다.

Prometheus transport의 connect/socket timeout은 전용 Apache HttpClient connection configuration이 소유하고, connection-request와 response/read timeout은 Apache request configuration 및 Spring request factory에 명시적으로 설정합니다. 이는 `provider-deadline`의 논리 fallback과 별개로 blocking HTTP 작업을 실제로 제한합니다. health executor는 `platform-admin-health-` daemon thread를 쓰는 fixed-size `ThreadPoolTaskExecutor`이며, bounded queue와 `AbortPolicy`를 사용합니다. 따라서 포화 때 caller-runs로 요청 thread를 점유하지 않고 즉시 rejection을 provider-local `UNKNOWN` 결과로 바꿉니다. 종료 시에는 진행 task 완료를 기다리되 `shutdown-await`까지만 기다립니다.

lazy 및 scheduled trigger는 CAS로 설치한 정확히 하나의 in-flight future를 공유합니다. 전체 provider wave가 성공하면 snapshot과 `lastSuccessfulAt`을 갱신해 `FRESH`가 되고, 하나라도 실패하면 이전의 완전한 last-known-good snapshot은 `STALE`로 보존합니다. 첫 성공 전 실패는 성공한 card와 provider-local `UNKNOWN` card를 포함한 `UNAVAILABLE` snapshot을 반환합니다. stale read는 하나의 lazy refresh를 시작하되 last-known-good을 즉시 반환하며, 늦은 supplier completion은 이미 결정된 결과를 덮어쓰지 못합니다.

`GET /api/admin/health/snapshot`의 기존 `schema`, `generatedAt`, `cards`는 유지되고 `lastSuccessfulAt`(첫 성공 전 `null`), `refreshState`(`FRESH`/`REFRESHING`/`STALE`/`UNAVAILABLE`), `staleAgeSeconds`가 additive metadata로 제공됩니다. platform-admin authorization, database schema, migration, live AI-provider invocation과 email-send behavior는 변경하지 않습니다. frontend는 server-supplied state와 age를 표시하며 TanStack Query의 fetching 상태는 새로고침 버튼의 transport hint일 뿐 server freshness를 대체하지 않습니다.

### Mixed / Workflow-side
- `admin.operations` — 네 운영 source의 allowlist signal을 case/event/source-freshness ledger로 조정하고, 낙관적 version을 가진 lifecycle mutation과 exact-source resolve 검증을 수행합니다. Application layer는 source adapter, JDBC, Micrometer, Spring Web detail이 아니라 outbound port에 의존합니다.
- `feedback` — 피드백 문서 조회, 호스트 미리보기·상태, template parser를 소유합니다. 별도 업로드 API는 없고 live 문서 교체는 session-record apply가 맡습니다. ArchUnit registry 유형은 `WORKFLOW`입니다.
- `sessionrecord` — `/app/host/sessions` 장부와 editor/history API가 기본 정보·출석의 metadata-only audit, 공개 기록 공통 draft, immutable applied revision, restore-to-draft를 소유합니다. 적용 전 member/public live projection은 변경하지 않습니다.
- `sessionimport` — 호스트 세션 편집기의 preview는 검증 전용 read path이고 commit은 공개 요약, 공개 범위, 하이라이트, 한줄평, 피드백 문서를 `sessionrecord` 공통 draft에 원자적으로 저장합니다. live 반영은 별도의 검토·알림 결정·apply 단계입니다.
- `aigen` — 외부 LLM provider, Redis job handoff, Kafka worker, commit/recovery orchestration을 포함합니다. AI 결과 commit은 `sessionrecord` 공통 draft에 저장하고 live 반영을 수행하지 않습니다. Application layer는 provider SDK, Redis, JDBC, Kafka detail이 아니라 outbound port에 의존합니다.

### 강제 규칙
- ArchUnit `ServerArchitectureBoundaryTest` 가 다음을 차단:
  - read-only service의 mutation port 의존 (`read-only application services must not depend on mutation ports` — `*SavePort`, `*UpdatePort`, `*DeletePort`, `*WriterPort`, `*StorePort`, `*WritePort` suffix 의 `*.port.out.*` 클래스)
  - read-only service의 `@Transactional` 부착 (`read-only application services must not be Transactional`)
- 위반 사례: `archive/application/service/MemberArchiveReviewService` 는 `MemberArchiveReviewWritePort` 의존 + `@Transactional` 이므로 marker를 부착하지 않음 (write-side service).

## Flyway migration 불변성

운영 schema의 source of truth는 `server/src/main/resources/db/mysql/migration/`이다. 현재 catalog는 `V1`, `V9`~`V68`의 61개 versioned SQL이며 `V2`~`V8` gap은 의도적으로 유지한다. `V48`은 기존 migration을 수정하지 않고 관리자 알림 재실행의 exact target과 confirmation receipt schema를 additive하게 추가한다. V49는 [첫 호스트 복구](adr/0075-first-host-recovery.md)를 위해 초대에 마지막 발송 결과를 추가한다. 과거 발송 여부는 알 수 없으므로 빈 값으로 둔다. V50은 관리자 알림 재처리와 전달 상태를 연결한다. [V51](../../server/src/main/resources/db/mysql/migration/V51__club_directory_and_passages.sql)은 소개 동의와 운영 변경 버전, 개인 밑줄을 추가한다. 기존 클럽은 모두 미동의로 시작한다.

V52와 V53은 질문 식별과 비공개 초안, V54는 모임 진행, V55는 책 투표, V56은 미응답자 공지, V57은 피드백 발언 연결을 추가한다. V58은 발행 대기·실패 상태를 하나의 조건으로 묶어 다음 시도 시각 순으로 조회하는 인덱스를 추가한다. 알림 릴레이는 `READ COMMITTED`에서 발행할 건수만큼 잠그고 다른 작업자가 점유한 행은 건너뛴다.

과거 migration은 두 개의 보완 통제로 보호한다. `scripts/check-flyway-migration-immutability.py`는 명시한 trusted base ref의 merge base에 존재하던 migration을 현재 index와 worktree까지 비교해 수정·삭제·rename·이동을 merge 전에 차단한다. pre-push hook은 `origin/main`을 기준으로 비교한다. 수동 실행 CI는 입력한 기준 ref(브랜치에서는 `origin/main`, `main`에서는 직전 release tag)를 쓰고, 비교 job에 complete Git history를 제공한다([ADR-0093](adr/0093-manual-ci-dispatch.md)). Flyway는 적용된 database의 `flyway_schema_history` checksum을 startup에 검증해 repository gate 이후의 runtime drift를 다시 차단한다.

위반을 `flyway repair`, baseline 증가, 과거 파일 복원 없는 삭제·rename, 낮거나 재사용한 version으로 우회하지 않는다. checker가 보고한 base 최고 version보다 큰 새 `V{N}__{lower_snake_case_description}.sql` forward-only migration으로 보정한다. Testcontainers는 clean install과 populated V42/V44 schema에서 V59까지의 upgrade를 유지하고, 합성 checksum fixture는 변조 거부와 정상 successor 적용을 검증한다.

## 인증과 세션

운영 로그인은 Google OAuth입니다.

1. 브라우저가 `/oauth2/authorization/google`로 이동합니다. 초대 수락처럼 원래 클럽으로 돌아와야 하는 흐름은 `returnTo`를 함께 보냅니다.
2. Pages Functions가 Spring `/oauth2/authorization/google`로 proxy하고, 현재 host 또는 slug에서 계산한 club context header를 붙입니다.
3. Spring Security가 Google OAuth flow를 시작합니다.
4. callback은 `READMATES_AUTH_BASE_URL`이 가리키는 primary auth origin의 `/login/oauth2/code/google`로 돌아옵니다. Primary auth origin을 따로 두지 않은 환경은 Cloudflare Pages 프로젝트 기본 origin(`https://<pages-origin>/login/oauth2/code/google`)을 씁니다.
5. Pages Functions가 callback을 Spring으로 proxy합니다.
6. Spring이 Google 사용자 정보를 확인하고 platform session을 복원하거나 생성합니다.
7. `returnTo`가 검증된 signed return state로 저장되어 있으면 허용된 primary origin, Pages 기본 origin fallback, 또는 등록된 active club host로 redirect합니다. 없으면 `/app` smart entry로 redirect합니다.

`readmates_session` cookie는 `HttpOnly`, `SameSite=Lax`, production `Secure` posture를 사용합니다. 서버는 raw token을 저장하지 않고 hash를 `auth_sessions`에 저장합니다. API 요청마다 session cookie에서 현재 사용자를 복원하고, membership/role 상태를 기준으로 route와 API 접근을 제한합니다.

`/clubs/:slug/app/**`의 멤버·호스트 화면, 호환 route인 `/app/host/**`와 `/app/` 하위 멤버 화면, `/admin/**`은 창이나 탭으로 돌아올 때 `GET /api/auth/me`로 계정과 권한을 다시 확인합니다. 확인이 끝날 때까지 화면 조작과 쓰기 요청을 막고, 결과가 같으면 작성 내용을 유지한 채 이어 갑니다. 계정이나 권한이 바뀌었으면 현재 주소를 새 문서로 열고, 확인하지 못하면 화면을 가린 뒤 다시 확인하게 합니다. 호환 route는 클럽을 지정하지 않고 조회해 진입할 때의 계정과 멤버십을 비교합니다. 게스트 화면과 클럽 선택 화면 `/app`에는 적용하지 않습니다. 서버의 요청별 권한 확인을 대신하지 않으며, 세부 기준은 [ADR-0131](adr/0131-return-access-check.md)에 있습니다.

Password login과 password reset endpoint는 현재 운영 경로가 아니며 `410 Gone`을 반환합니다. Dev-login은 `dev` profile의 fixture flow입니다. production auth로 취급하지 않습니다.

## BFF 보안 경계

Spring은 `/api/**` 요청에서 `X-Readmates-Bff-Secret`을 검사할 수 있습니다. 운영 기본값은 `READMATES_BFF_SECRET_REQUIRED=true`이며, `READMATES_BFF_SECRETS`가 있으면 쉼표로 구분된 후보 목록 전체를 허용하고 없을 때만 `READMATES_BFF_SECRET`을 fallback으로 사용합니다. Cloudflare Pages Functions는 같은 목록의 첫 번째 non-empty 값을 primary secret으로 Spring에 전달합니다.

Mutating method인 `POST`, `PUT`, `PATCH`, `DELETE`는 `Origin` 또는 `Referer`가 `READMATES_ALLOWED_ORIGINS` 또는 `READMATES_APP_BASE_URL`에서 파생된 허용 origin에 포함되어야 합니다.

Production은 `READMATES_HOST_WRITE_CLIENT_CONTRACT_REQUIRED=true`로 mutating `/api/host/**`에 현재 client contract를 추가로 요구합니다. 새 browser bundle은 `X-Readmates-Client-Contract: v2`를 선언하고 Pages Functions는 정확한 선언만 새 upstream header로 재생성합니다. BFF가 값을 무조건 부여하지 않으므로 구 browser + 새 BFF, 새 browser + 구 BFF, 구 browser + 구 BFF는 모두 새 backend에서 409로 fail closed하고 새 browser + 새 BFF만 통과합니다. 이 header는 인증이나 권한을 대신하지 않으며 BFF secret, same-origin 검증, session, club-scoped HOST 권한을 모두 통과해야 합니다.

클럽 context header도 BFF 신뢰 경계 안에 있습니다. Spring은 `X-Readmates-Club-Slug`와 `X-Readmates-Club-Host`를 browser input으로 취급하지 않고, BFF secret을 통과한 요청에서만 context resolve 입력으로 사용합니다. 허용 origin은 primary auth/app origin, Pages 기본 origin, 등록된 active club host를 명시적으로 포함해야 하며 wildcard suffix로 넓게 열지 않습니다.

BFF secret audit은 `readmates.security.bff.audit-mode`로 조정합니다. 기본값 `rotation-only`는 `secondary`/`index_N`처럼 non-primary alias 사용만 비동기로 기록하므로 평상시 `bff_secret_rotation_audit` 적재량은 0에 수렴합니다. `all`은 짧은 incident window에서만 사용하고, `off`는 audit table이나 DB 압박이 있을 때의 임시 우회로 취급합니다. Cloudflare 진단 라우트 `GET /api/bff/__internal/secret-status`는 configured secret count, rotation stage, primary fingerprint 앞 6자만 반환하고 raw secret은 노출하지 않습니다.

`READMATES_BFF_SECRET`과 `READMATES_BFF_SECRETS`는 Cloudflare Pages Functions와 Spring runtime 설정에만 둡니다. `VITE_` 또는 `NEXT_PUBLIC_` 접두사로 만들어 브라우저 bundle에 노출하지 않습니다.

## Optional Redis 계층

Redis는 선택 계층이며 기본 설정에서는 꺼져 있습니다. Redis가 없어도 서버는 MySQL을 source of truth로 사용해 session, membership, publication, notes 데이터를 읽고 씁니다. AI generation처럼 Redis를 handoff/state store로 쓰는 기능은 별도 feature flag까지 켜진 환경에서만 동작합니다. Redis-backed 기능은 `READMATES_REDIS_ENABLED=true`와 기능별 flag를 함께 켰을 때만 동작합니다.

Redis 사용 범위는 재생성 가능한 보조 데이터 또는 짧은 TTL의 비동기 workflow 상태로 제한합니다. Redis 유실이 핵심 session/publication/member 데이터를 손상시키면 안 됩니다.

| 기능 | 저장/사용 데이터 | 장애 기준 |
| --- | --- | --- |
| Rate limit | hash된 client/session 식별자 기반 counter | 기본 fail-open, 민감 요청은 설정으로 fail-closed 가능 |
| Auth session cache | `sessionId`, `userId`, `expiresAt` 같은 session metadata | MySQL session row를 계속 검증하고, cache 유실 시 MySQL fallback |
| Public cache | 공개 API read model | decode 실패 또는 Redis 장애 시 key 삭제/best-effort 후 MySQL fallback |
| Notes cache | 멤버 공개 `PUBLISHED` notes feed/session 목록 read model | decode 실패 또는 Redis 장애 시 key 삭제/best-effort 후 MySQL fallback |
| Read-cache invalidation | public/notes cache key 삭제 | mutation commit 이후 best-effort, 실패해도 domain mutation은 유지 |
| AI generation job handoff | content-free job hash, transcript/turns/result/evidence TTL payload, revision/CAS, LLM call counter, cost admission counter/lease | Redis가 불명확하면 provider 호출 전에 fail closed. Commit한 검토 완료 snapshot은 MySQL staged draft에 유지하고, commit/cancel에서 네 Redis payload 정리를 시도합니다. Commit cleanup 실패는 재시도하고 TTL을 backstop으로 사용합니다. |

Redis key와 metric label에는 raw session token, 초대 token 원문, BFF secret, OAuth code, private feedback document body, 이메일, 표시 이름을 넣지 않습니다. AI generation의 transcript, parsed turns, evidence와 검토 전 result는 job-store adapter가 관리하는 `:transcript`, `:turns`, `:result`, `:evidence` 네 값에만 짧은 TTL로 저장하고 Kafka, MySQL audit/receipt, metrics, metadata hash, operator log로 복사하지 않습니다. Commit한 검토 완료 snapshot만 공통 `session_record_drafts`에 내구 저장됩니다. Cache invalidation은 command transaction commit 이후 실행해 pre-commit DB 상태가 cache로 다시 채워지는 race를 줄입니다.

AI Kafka exhaustion과 restart recovery는 application input port를 호출하는 두 scheduling adapter와 단일 Redis authority로 구성합니다. Generic Kafka failure는 총 10회 뒤 content-free routing identity가 안전할 때만 hash-only recovery를 수행하고, durable terminal/no-op 결과 뒤에만 offset을 commit합니다. 살아 있는 provider attempt, 상태 변경, 아직 deadline 이전 job, corrupt/persistence failure는 commit하지 않으며 DLT를 두지 않습니다. Scheduler는 `processing-deadline`의 inclusive cutoff(`lastUpdatedAt <= cutoff`)를 쓰고 provider attempt stale 판정은 기존 strict cutoff(`startedAt < providerStaleBefore`)를 유지합니다.

현재 writer는 active/processing index와 epoch를 상태 변경 Lua 안에서 함께 갱신합니다. Legacy self-healing은 global active set을 최대 `recovery-index-repair-max-members`로 제한한 persisted worklist로 snapshot하고 wave마다 `recovery-index-repair-batch-size`만 처리합니다. `completedEpoch == activeIndexEpoch`인 full pass가 있고 ceiling 이내이며 quarantine이 비어 있을 때만 queue depth가 authoritative합니다. Redis failure, epoch 미완료, over-cap, quarantine은 0이 아니라 unavailable(`NaN` depth, availability 0)이며, sampling service가 injected `Clock`과 하나의 immutable snapshot을 소유해 gauge callback에서 Redis I/O를 하지 않습니다. 이 경계는 single-node Redis 전용이고 mixed-version writer overlap과 wall-clock repair 완료 시간은 보장하지 않습니다.

## 공개 API 2계층 캐시

[목록 동의](adr/0080-club-directory.md)에 따라 `GET /api/public/clubs`는 활성·공개·동의 조건을 모두 충족한 클럽의 주소, 이름과 한 줄 소개만 조회합니다. 직접 주소는 동의 여부와 무관하게 활성·공개 조건을 적용합니다. 목록·클럽·회차 응답은 `no-store`입니다. 서버 내부 공개 데이터 캐시가 적중해도 활성·공개 여부를 DB에서 다시 확인합니다. Pages Functions는 클럽 관련 경로에서 기존 응답 캐시를 사용하지 않습니다.

Cloudflare Pages Functions BFF의 캐시 대상은 `/api/public/records/`로 시작하는 GET 요청입니다.

- 캐시 히트 시 upstream fetch 없이 즉시 반환합니다.
- 캐시 미스 시 upstream을 fetch하고, 응답이 캐시 가능한 조건(`response.ok`, `Cache-Control: public` 또는 `max-age` 포함, `Set-Cookie` 없음, `Vary: Cookie/Authorization` 없음)을 만족하면 `context.waitUntil`로 비동기 저장합니다.
- 캐시 키는 pathname과 search만 포함하고 cookie, authorization 같은 사용자 컨텍스트를 제거합니다.
- 저장하는 응답은 `copyUpstreamHeaders`로 내부 `x-readmates-*` 헤더와 `set-cookie`를 제거한 sanitized 응답입니다.
- 변이 메서드(`POST`, `PUT`, `PATCH`, `DELETE`)와 prefix에 해당하지 않는 경로는 캐시 계층을 거치지 않습니다.

## 클럽 운영권과 개인 기록

[클럽 운영권](adr/0081-club-stewardship.md) 변경은 플랫폼 소유자가 검토한 버전에 한정합니다. 정지한 클럽은 공개·게스트·멤버·호스트 조회와 초대 수락에서 제외하며 운영자용 상세는 유지합니다. 진행 중인 외부 작업을 취소하는 동작은 포함하지 않습니다.

[개인 밑줄](adr/0082-private-passages.md)은 `reading_passages`에 클럽·소속·회차를 함께 묶고 작성자만 변경할 수 있습니다. `GET /api/me/reading`은 실제 활성 소속이 있는 본인의 읽기 활동과 글만 반환합니다. 호스트 대리 접근은 허용하지 않습니다. [연간 결산](adr/0083-reading-year.md)은 마감 후 기록이 있는 회차를 모임 날짜로 나눕니다. 내려받기는 현재 클럽에서 조회할 수 있는 모든 연도의 내 글과 진행률, 출석, 밑줄을 포함하며 다른 사람의 글과 피드백 문서를 제외합니다. 소속 종료 시 밑줄을 삭제합니다.

## 멤버십과 역할 모델

ReadMates의 사용자 상태는 club membership의 status와 role을 함께 봅니다. Membership row는 club별로 독립적이고, platform admin 권한은 `platform_admins`에서 별도로 확인합니다.

| 상태/역할 | 의미 |
| --- | --- |
| `GUEST` | 로그인과 membership row가 없는 익명 audience입니다. 공개 사이트와 club-scoped 게스트 앱의 허용된 읽기만 사용하며 모든 응답 capability는 `canWrite=false`입니다. |
| `VIEWER` | 해당 클럽에 둘러보기 멤버로 가입한 사용자입니다. 일반 Google 로그인만으로 이 상태가 생기지는 않습니다. 읽기 가능한 일부 멤버 화면과 멤버 공개 예정 세션은 볼 수 있지만 현재 세션 쓰기, 피드백 문서 열람, 호스트 도구는 제한됩니다. |
| `ACTIVE` + `MEMBER` | 정식 멤버입니다. 현재 세션 참여, 멤버 공개 예정 세션 확인, RSVP, 체크인, 질문, 한줄평, 장문 서평, 클럽 피드백 문서 열람이 가능합니다. |
| `ACTIVE` + `HOST` | 호스트입니다. 정식 멤버 권한에 운영 권한이 추가됩니다. |
| `SUSPENDED` | 제한된 멤버 상태입니다. route guard와 API authorization에서 쓰기/운영 권한을 제한합니다. |
| `LEFT`, `INACTIVE` | 떠났거나 비활성화된 계정 상태입니다. 멤버 앱과 쓰기 기능에서 제외됩니다. |
| `INVITED` | 초대 발급 또는 수락 전후의 중간 상태로 사용됩니다. |

같은 사용자라도 클럽마다 다른 role과 status를 가질 수 있습니다. 예를 들어 한 사용자는 `reading-sai`에서는 `HOST`, `sample-book-club`에서는 `MEMBER`일 수 있고, platform admin이라도 특정 클럽에서 호스트 API를 쓰려면 해당 클럽 membership 권한을 별도로 통과해야 합니다.

프런트엔드의 club app audience는 `GUEST | VIEWER | MEMBER | HOST` 네 가지입니다. 익명 `GUEST`는 membership status가 아니며, 로그인된 `VIEWER`와 같은 것으로 취급하지 않습니다. 네 audience의 `/clubs/:slug/app/**`는 모두 검색 결과용 공개 페이지가 아니므로 route가 mount된 동안 `robots=noindex`를 적용합니다. 서버가 반환하는 게스트 내비게이션 capability는 홈·현재 세션·노트·아카이브·회차 상세를 `OPEN`, 내 공간·개인 기록을 `PREVIEW`, 설정·알림·피드백을 `LOCKED`, 호스트를 `DENY`로 고정합니다. 게스트 direct URL도 같은 capability를 적용하므로 메뉴를 숨겨 우회시키지 않고, 잠긴 표면은 정식 멤버 안내를 보여주며 protected API를 호출하지 않습니다.

현재 세션 참여 여부는 `session_participants`와 `SessionParticipationStatus`로 관리합니다. 호스트는 같은 클럽의 정식 멤버를 현재 세션에 추가하거나 제거할 수 있고, 참석 확정 후 공개 기록과 멤버 활동 통계에 반영됩니다.

## 세션 lifecycle과 공개 범위

ReadMates는 클럽별로 하나의 현재 `OPEN` 세션과 여러 개의 예정 `DRAFT` 세션을 함께 다룹니다. 호스트가 새 세션을 만들면 기본 상태는 `DRAFT`, canonical app access는 `HOST_ONLY`, public-site placement는 `HIDDEN`입니다. 앱 열람과 공개 사이트 배치는 서로 독립된 두 축입니다.

- `sessions.access_scope`: `HOST_ONLY | MEMBER_ONLY | GUEST_READABLE`. `GUEST_READABLE`은 익명 게스트 앱, `VIEWER`, 정식 멤버와 호스트의 공통 읽기 후보입니다.
- `public_session_publications.site_visibility`: `HIDDEN | PUBLIC_RECORD`. `PUBLIC_RECORD`는 `CLOSED` 또는 `PUBLISHED`에서만 저장할 수 있고, 실제 공개 사이트 query는 `PUBLISHED + PUBLIC_RECORD`만 반환합니다.
- [모임 사이의 최근 기록](adr/0105-member-recent-archive.md)은 활성 멤버에게 현재 회차가 없을 때 같은 클럽의 앱 아카이브 첫 항목을 사용합니다. 아카이브는 회차 번호 내림차순입니다. 같은 회차의 노트만 인용하고 피드백 문서가 있으며 읽을 수 있을 때만 바로가기를 표시합니다. 아카이브가 문서 상태를 제공하지 않는 경우에는 최근 문서 목록으로 확인합니다.
- [진행 중인 모임과 최근 기록](adr/0107-active-home-record.md)은 질문과 참석 응답 아래에서 이어집니다. 활성 멤버 홈은 현재 모임과 최근 기록 두 건을 병렬로 요청합니다. 같은 회차를 제외한 첫 기록을 표시하며 해당 회차의 피드백이 있고 열람 가능하다고 확인한 경우에만 문서를 연결합니다. 기록 요청의 일시 오류는 해당 영역에서 재시도합니다. 클럽 노트와 다음 모임은 별도로 펼칩니다.
- [정식 멤버 전용 회차 기록](adr/0096-members-only-records.md)은 마감 후 원고를 검토·반영해 설정하거나 해제합니다. V60부터 `MEMBER_ONLY + HIDDEN`은 `MEMBER_ONLY/MEMBER/false`로 함께 저장합니다. 기존 `MEMBER` 원고는 게스트 열람을 유지합니다. 새 값을 사용하기 전에 모든 서버와 클라이언트의 호환성을 확인합니다.
- 그 외 범위에서 호스트는 `/api/host/sessions/{sessionId}/access-scope`로 app access를, publication request의 `siteVisibility`로 public-site placement를 저장합니다. 호스트 목록·상세 응답은 `accessScope`, `siteVisibility`와 rolling-deploy용 legacy `visibility`를 함께 반환합니다.

`sessions.state`는 운영 단계를 구분합니다.

| 상태 | 의미 | 주요 전환 |
| --- | --- | --- |
| `DRAFT` | 예정 세션입니다. `GUEST_READABLE`이면 scoped 게스트 앱과 로그인된 reader의 예정 목록에 보입니다. Public site record가 될 수는 없습니다. | `/api/host/sessions/{sessionId}/open`으로 `OPEN` 전환 |
| `OPEN` | 현재 참여 세션입니다. RSVP, 읽은 분량, 질문, 서평, 참석 확정이 이 상태를 기준으로 동작합니다. | `/api/host/sessions/{sessionId}/close`로 `CLOSED` 전환 |
| `CLOSED` | 모임은 끝났지만 기록은 아직 최종 발행 전입니다. `MEMBER_ONLY` 원고는 반영 직후 해당 클럽의 활성 정식 멤버와 호스트가 읽을 수 있습니다. `GUEST_READABLE`이면 게스트·멤버 archive에서 읽을 수 있지만 notes와 공개 사이트에는 아직 나오지 않습니다. | 공개 요약과 허용된 exposure를 저장한 뒤 `/api/host/sessions/{sessionId}/publish`로 `PUBLISHED` 전환 |
| `PUBLISHED` | 기록 발행이 완료된 세션입니다. `MEMBER_ONLY`는 정식 멤버와 호스트의 기록 보관함에서만 열리고 공용 노트에는 노출되지 않습니다. `GUEST_READABLE`은 게스트·멤버 notes/archive를 열고, `PUBLIC_RECORD`가 추가된 경우에만 공개 사이트에도 배치됩니다. | 되돌림 API는 없습니다. |

Canonical source of truth는 `access_scope`와 `site_visibility`입니다. V45는 기존 `sessions.visibility in (MEMBER, PUBLIC)`을 `GUEST_READABLE`로 backfill하고, 기존 공개 publication 중 허용된 lifecycle만 `PUBLIC_RECORD`로 backfill합니다. 한 릴리즈의 rolling deploy와 rollback을 위해 `sessions.visibility`, `public_session_publications.visibility`, `is_public`을 유지하며 모든 새 host write가 같은 transaction에서 dual-write합니다. Mapping은 `HOST_ONLY + HIDDEN -> HOST_ONLY/MEMBER/false`, `GUEST_READABLE + HIDDEN -> MEMBER/MEMBER/false`, `GUEST_READABLE + PUBLIC_RECORD -> PUBLIC/PUBLIC/true`입니다. `HOST_ONLY + PUBLIC_RECORD`와 `DRAFT/OPEN + PUBLIC_RECORD`는 거절합니다. 구 `{visibility}` request도 이 호환 기간에만 받으며, 다음 릴리즈에서 old frontend 사용이 없음을 확인한 뒤 request parser와 compatibility column read/write를 별도 migration으로 제거합니다. V45 column을 이번 rollout에서 즉시 제거하거나 legacy 값만 source of truth로 되돌리지 않습니다.

호스트는 `/api/host/sessions/{sessionId}/open`으로 `DRAFT` 세션 하나를 현재 세션으로 시작합니다. 같은 클럽에 이미 `OPEN` 세션이 있으면 다른 draft를 동시에 열 수 없습니다. 이미 열린 세션에 대한 open 요청은 같은 세션 detail을 반환하고, `CLOSED`나 `PUBLISHED` 세션을 현재 세션으로 되돌리지는 않습니다.

호스트는 `/api/host/sessions/{sessionId}/close`로 `OPEN` 세션을 닫습니다. 이미 `CLOSED`인 세션에 대한 close 요청은 같은 detail을 반환하지만, `DRAFT`나 `PUBLISHED` 세션은 닫을 수 없습니다. 닫기 SQL은 `state='OPEN'` 조건이 맞을 때만 `CLOSED`로 바꾸므로, 다른 트랜잭션이 먼저 `PUBLISHED`로 바꾼 상태를 덮어쓰지 않습니다.

호스트는 `/api/host/sessions/{sessionId}/publish`로 `CLOSED` 세션을 발행합니다. 발행은 같은 club의 publication row가 있고, canonical `access_scope=GUEST_READABLE`이며, `public_summary`가 비어 있지 않을 때만 허용됩니다. `HOST_ONLY`, `DRAFT`, `OPEN`, publication row가 없는 `CLOSED` 세션은 발행할 수 없습니다. `site_visibility=PUBLIC_RECORD`면 compatibility `is_public`과 `published_at`도 함께 맞춥니다.

게시 요청에는 검토한 `liveRevision`과 `liveSessionUpdatedAt`을 보냅니다. [게시 조건](adr/0078-reviewed-publication.md)에 따라 같은 회차의 최신 버전과 수정 시각을 상태 전환 SQL에서 비교합니다. 값이 달라졌거나 반영 이력이 있는데 요청 본문이 없으면 마감 상태를 유지하고 409를 반환합니다. 이미 게시했다면 다시 쓰지 않습니다.

[이번 모임 질문](adr/0084-question-identity.md)은 열린 회차에서 허용된 목록 안에서만 식별합니다. 멤버와 호스트에게는 질문별 `questionId`와 `questionVersion`을 제공합니다. 앱은 질문을 한 번에 등록할 때 `PUT /api/sessions/current/questions`로 작성 중인 `sessionId`, 본인의 `submissionVersion`, `draftVersion`과 질문 목록을 보냅니다. 기존 항목에만 ID를 넣습니다. 순서와 본문을 바꿔도 해당 질문에 담긴 생각은 유지됩니다. ID가 없는 이전 요청은 일치하는 문장이 유일한 경우에만 기존 질문을 유지합니다. 예전 앱은 회차를 생략할 수 있어 오래 열린 탭에는 새로고침이 필요합니다.

[비공개 질문 초안](adr/0085-private-question-drafts.md)은 `preparation_drafts`에 별도로 보관합니다. 홈은 `GET /api/sessions/{sessionId}/me/preparation-drafts`로 본인 원고의 버전과 수정 시각만 조회합니다. 편집과 밑줄 가져오기는 같은 경로 뒤에 `/questions`를 붙여 조회·저장·삭제합니다. 활성 클럽의 열린 회차에서 참여 중인 본인만 접근할 수 있습니다. 등록과 원고 정리는 한 트랜잭션에서 이루어집니다. 버전이 다르면 409로 거절합니다. 삭제 후에도 참여 행의 버전은 유지합니다. 모임 마감, 참여 제외, 소속 종료 또는 마지막 수정 후 30일이 지나면 본문을 삭제합니다. 미등록 원고는 준비율·질문판·게스트 열람 및 기록 내려받기에서 제외합니다. 게스트에게 보일 수 있는 `questions.draft_thought`는 등록한 질문의 부연 설명입니다.

[질문 진행](adr/0086-meeting-round.md)은 참여 중인 호스트가 현재 질문을 고르고 다른 참여자가 따라 읽는 기능입니다. 같은 회차의 진행 버전과 요청 ID로 충돌과 재시도를 처리합니다. 수정한 질문은 다시 대기하고 회차 마감 시 진행 정보를 지웁니다. 지난 기록에서는 본인에게 허용된 질문에 한해 회차와 질문 ID로 원문을 찾습니다.

[미응답자 공지](adr/0087-pending-reminders.md)는 열린 회차의 `RSVP_PENDING` 수신자를 서버에서 결정합니다. 미리보기와 확정 사이에 대상이 바뀌면 다시 확인합니다. 실제 처리 전에도 참석 의사와 발송 자격을 확인합니다. 자동 알림과 겹치거나 정책을 확인할 수 없으면 요청을 거절합니다.

[다음 책 투표](adr/0088-book-polls.md)는 활성 클럽마다 한 건만 진행합니다. 마감과 투표 변경은 같은 행에서 직렬화합니다. 마감 시 유효한 표만 집계하고 개인 표는 지웁니다. 선정한 책의 제목과 저자만 새 모임에 가져옵니다. [선정 결과와 모임 연결](adr/0099-poll-session.md)에 따라 기본 날짜를 비워 두며 호스트가 독서 예정일을 적용하거나 직접 선택한 뒤 저장해야 회차가 생깁니다. V62의 `book_poll_sessions`가 같은 클럽에서 한 투표와 한 회차를 연결합니다. `POST /api/host/sessions`에 `sourcePollId`가 있으면 클럽 잠금 아래 최신 선정 결과와 활성 호스트를 확인하고 중복·불일치는 409로 거절합니다. 일반 생성에는 이 제약을 적용하지 않습니다. 투표 응답의 `hostSessionId`는 호스트만 받습니다. 멤버에게는 열린 모임의 활성 참여자일 때만 `currentMeeting=true`와 `meetingDate`를 보냅니다. 모임을 열면 현재 활성 멤버의 참여 상태를 새로 만들며 지난 회차의 참석 응답은 이어지지 않습니다.

[지난 모임과 같은 요일](adr/0102-previous-weekday.md)을 선택하는 기능은 새 모임 입력에만 있습니다. 호스트가 같은 클럽의 마감·게시 회차를 고르면 시작·종료 시간만 가져오거나 같은 요일의 날짜까지 변경할 수 있습니다. 한국 날짜로 오늘과 원본보다 늦은 네 날짜를 제안합니다. 적용 직전에 날짜를 재확인합니다. 새 날짜 전날 23시 59분의 질문 마감을 미리 보여 줍니다. 원본의 ID·제목·장소·접속 정보는 저장 요청에 복사하지 않습니다. 저장과 개설은 각각 호스트가 직접 실행합니다.

[책 추천](adr/0090-book-suggestions.md)은 열린 투표에서 `POST /api/book-polls/{id}/candidates`로 제목과 저자를 받습니다. 투표 행을 잠근 후 현재 클럽과 마감 여부를 확인합니다. 같은 책을 다시 보내도 기존 후보와 표를 유지하며 서로 다른 책은 여덟 권까지 추가합니다.

[내 발언 연결](adr/0089-feedback-links.md)은 마감·게시 회차의 최신 피드백 문서에서 호스트가 제안하고 해당 참석자가 수락합니다. 문서 버전과 발언자 키로 연결하고 이름으로 추정하지 않습니다. 다른 독자와 인쇄본에는 개인 연결을 노출하지 않습니다. 철회해도 원문은 남습니다.

[두 모임의 회고](adr/0091-private-reflections.md)는 `/api/me/reflections`에서 읽고 씁니다. 해당 소속의 수락된 연결과 출석 여부를 최신 피드백 문서에 대조하고 발언자의 인용, 관찰, 다음 제안만 반환합니다. 개인 회고는 V59의 `private_reflections`에 연결 ID 순으로 저장합니다. 수정과 삭제에는 이전 버전이 필요합니다. 두 연결 중 하나라도 삭제되면 외래 키로 회고도 삭제합니다. 회고와 원문을 외부 AI로 전송하지 않습니다.

[이번 모임 한줄평](adr/0079-session-lines.md)은 `GET /api/sessions/current/one-line-reviews?sessionId={sessionId}`를 별도로 사용합니다. 조회자와 작성자가 모두 같은 클럽의 활성 소속이고 열린 회차의 활성 참여자인 경우에만 `SESSION`과 `PUBLIC` 글을 제공합니다. 표시 이름, 초상 키, 본인 여부, 본문으로만 구성한 전체 배열입니다. 참여 자격이 없으면 거절합니다. 홈과 이번 모임에서 한줄평을 저장하는 POST는 `sessionId`를 함께 보냅니다. 작성 중에 다른 회차가 열리면 해당 요청으로 새 회차의 한줄평을 변경할 수 없습니다. 회차 ID를 생략한 이전 요청은 현재 회차를 대상으로 합니다. 저장한 글은 공개 가능한 글이며 공개 사이트 노출에는 회차와 사이트의 공개 조건도 필요합니다.

호스트 앱은 `/clubs/:slug/app/host/sessions/:sessionId/closing`에서 회차별 클로징 상태를 보여줍니다. 이 화면은 세션 종료, 기록 패키지, 피드백 문서, 멤버 알림, 공개 기록 노출을 하나의 host-safe read model로 묶고, member/public 표면에는 권한에 맞는 진입과 공개 가능한 기록만 노출합니다. 서버의 `sessionclosing` slice는 새 영속 상태나 DB migration 없이 기존 세션·공개 기록·피드백 문서·알림 outbox/inbox 데이터를 읽어 checklist, next action, Host/Member/Public surface 상태, evidence ledger를 계산합니다.

호스트 홈에서 현재 모임이 없으면 불러온 초안 중 서울 날짜 기준 오늘 또는 이후의 가장 이른 일정을 먼저 표시합니다. 지난 일정만 있으면 날짜 수정부터 안내합니다. 현재 모임을 시작할 때 서버는 클럽을 잠그고 기존 열린 모임을 다시 확인합니다. 멤버 홈은 쓰기 가능한 참여자의 질문 초안 메타데이터와 실제 등록 수를 분리해 보여줍니다. 초안 본문은 홈에서 요청하지 않습니다.

로그인 audience의 멤버 홈은 `/api/sessions/upcoming`, 익명 audience의 scoped guest app은 `/api/public/clubs/{slug}/browse/sessions/upcoming`을 사용합니다. 두 경로 모두 `DRAFT + GUEST_READABLE`인 같은 클럽 세션을 반환하며 public-site placement를 요구하지 않습니다. 공개 클럽에 `OPEN + GUEST_READABLE` current session이 없으면 guest current API는 `404`가 아니라 `{currentSession:null}`을 반환해 정상 empty state를 표시하고, 존재하지 않거나 비공개·비활성인 클럽만 `404`로 숨깁니다. `GUEST`와 `VIEWER`는 읽을 수 있지만 RSVP/체크인/질문/서평 쓰기와 `/api/host/**` 운영 도구는 사용할 수 없습니다.

발행된 회차의 장문 서평은 archive-owned endpoint인 `PUT /api/archive/sessions/{sessionId}/my-long-review`에서 저장합니다. 이 경로는 `PUBLISHED + GUEST_READABLE` 세션에 참여한 정식 멤버만 사용할 수 있으며, 새로 저장한 서평은 `PUBLIC` long review가 됩니다. 기존 `PRIVATE`/`SESSION` row를 migration으로 일괄 공개하지 않고 작성자가 다시 저장한 뒤부터 guest projection에 포함합니다. 같은 작성자의 같은 세션 서평은 처음 공개 상태가 될 때만 `REVIEW_PUBLISHED` 알림을 만들고, 작성자 본인은 수신 대상에서 제외합니다.

## 이메일 알림, 멤버 알림함, 호스트 운영

멤버 알림 설정은 `/api/me/notifications/preferences`에서 읽고 저장합니다. 선호도 row가 없으면 운영 알림(`NEXT_BOOK_PUBLISHED`, `SESSION_REMINDER_DUE`, `FEEDBACK_DOCUMENT_PUBLISHED`, `SESSION_RECORD_UPDATED`)은 켜짐, 서평 공개 알림(`REVIEW_PUBLISHED`)은 꺼짐으로 해석합니다. `FEEDBACK_DOCUMENT_PUBLISHED`와 `SESSION_RECORD_UPDATED`는 같은 `feedback_document_published_enabled` 선호도를 공유합니다. `/app/notifications/settings`는 정식 멤버와 호스트에게 이 설정을 보여주며, 둘러보기 멤버는 저장 가능한 알림 설정을 보지 않습니다.

멤버 알림함은 `/api/me/notifications`, `/api/me/notifications/unread-count`, `/api/me/notifications/{id}/read`, `/api/me/notifications/read-all-for-membership`을 사용합니다. `/app/notifications`는 `member_notifications`를 source of truth로 읽고, unread count, 개별 읽음 처리, 전체 읽음 처리를 제공합니다. `/app/notifications/settings`와는 `받은 알림`·`수신 설정` tab으로 연결합니다. 알림 route는 `/app/me`의 utility 목록에서 진입하고, 두 route 모두 현재 club scope를 보존하는 고정 `내 공간` 상위 경로를 제공하며 영구 앱 내비게이션에서도 `내 공간` current state를 유지합니다. 각 알림의 deep link를 열면 해당 알림을 읽음 처리한 뒤 대상 화면으로 이동합니다.

[모두 읽음의 멤버십 확인](adr/0130-inbox-confirmation.md)에 따라 앱은 현재 계정을 다시 확인한 뒤 화면에 표시한 알림함의 멤버십 ID를 본문의 `expectedMembershipId`로 보냅니다. application 계층은 이 값을 같은 요청의 `CurrentMember.membershipId`와 비교하는 데만 쓰고, 갱신 범위는 `CurrentMember`의 클럽과 멤버십으로 정합니다. 불일치는 403, 누락과 잘못된 UUID는 400이며 어느 경우에도 알림을 갱신하지 않습니다. 받은 값은 오류 응답과 로그에 남기지 않습니다. 앱은 403이나 404를 받으면 계정을 다시 확인해 바뀐 경우 알림함을 새로 불러오고, 그대로면 오류를 표시합니다. 기존 `/api/me/notifications/read-all`은 이전 앱을 위해 본문 없는 요청과 응답을 유지하며 멤버십을 대조하지 않습니다. 새 앱은 새 경로가 실패해도 기존 경로로 다시 보내지 않으므로, 서버보다 먼저 배포되면 그동안 모두 읽음이 실패합니다.

호스트 공지에서 참석 확정자는 해당 모임의 활성 참여자 중 출석 상태가 `ATTENDED`인 활성 멤버입니다. 사전 참석 응답만으로는 이 조건을 충족하지 않습니다. 공지 작성 중에 해당 회차의 출석 명단을 새 탭으로 열 수 있습니다. 저장한 뒤 기존 탭에서 발송 문안을 다시 확인해야 수신 대상이 다시 계산됩니다. 수신 설정과 채널 조건도 적용됩니다.

호스트 알림 운영 페이지는 `/app/host/notifications`입니다. 기본 화면은 서버에서 확인된 리마인더 정책과 pending/failed/dead/최근 24시간 발송 지표를 한 줄에 묶은 상태 레일, `회차 → 알림 종류 → 대상과 채널` 3단계 작업대, 최근 수동 발송 원장으로 구성됩니다. Preview는 desktop 오른쪽 side sheet와 mobile bottom sheet로 열리며 수신 인원 기반 확정 CTA를 사용합니다. 닫기, Escape, backdrop, route navigation은 dispatch를 만들지 않습니다. Event outbox/channel delivery 전체 원장, 이메일 pending/failed 처리, 개별 retry, `DEAD` delivery 복구, 테스트 메일과 audit은 이상 상태 또는 명시적 운영 점검 때 펼치는 운영 상세에 둡니다. 같은 화면과 콘텐츠 변경 직후 열린 composer에서 호스트는 세션을 선택하고 수동 템플릿, 대상 그룹(`ALL_ACTIVE_MEMBERS`, `SESSION_PARTICIPANTS`, `CONFIRMED_ATTENDEES`, `SELECTED_MEMBERS`), 채널(`IN_APP`, `EMAIL`, `BOTH`)을 조합해 새 알림을 발송할 수 있습니다. 이벤트별 기본 대상은 `NEXT_BOOK_PUBLISHED`·`SESSION_REMINDER_DUE`의 `ALL_ACTIVE_MEMBERS`, `FEEDBACK_DOCUMENT_PUBLISHED`·`SESSION_RECORD_UPDATED`의 `CONFIRMED_ATTENDEES`이고 기본 채널은 모두 `BOTH`입니다. 피드백 문서와 세션 기록은 전달 계획에서도 같은 `feedback_document_published_enabled` 멤버 선호도를 사용합니다. `FEEDBACK_DOCUMENT_PUBLISHED`의 CTA/options/preview는 `session_feedback_documents`의 최신 live 문서가 있을 때 제공되며, `OPEN` 세션도 그 current live 문서가 있으면 manual options → preview → confirm을 사용할 수 있습니다. `SELECTED_MEMBERS`는 호스트가 명시적으로 선택해야 하며 같은 클럽의 중복 없는 활성 membership ID를 한 명 이상 요구합니다. Preview는 최종 대상 수, in-app/email 예상 건수, 이메일 설정으로 인한 skip, 이메일 누락, 중복 발송 여부를 보여주며, confirm 후 생성된 수동 dispatch는 event ledger에서 `source=MANUAL`과 manual metadata로 구분됩니다. 호스트 API 응답은 recipient email을 masked 값으로만 반환하고, detail metadata는 `sessionNumber`, `bookTitle`처럼 allowlist된 제품 metadata만 노출합니다.

[호스트 수동 공지 이력](adr/0113-host-dispatch-outcomes.md)의 `delivery`는 같은 클럽과 발송 이벤트의 앱 등록, 메일 수락, 처리 중, 재시도 예정과 시각, 중단, 수신 조건 변경, 원문 확인 건수입니다. 이벤트의 발행이 끝나도 전달 행이 부족하면 확인 중으로 표시합니다. 과거 응답에 집계가 없으면 미확인입니다. 수락만으로 열람을 알 수 없습니다.

이메일은 개별 처리와 일괄 처리 모두 작업을 가져올 때 활성 클럽과 소속, 수신 주소와 설정을 확인합니다. 기록 공지는 해당 문서와 대상 조건을 검사하고 요청에 버전이 있으면 대조합니다. 수신 조건 변경은 `SEND_INELIGIBLE`, 원문을 확인할 수 없는 경우는 `SEND_SOURCE_UNAVAILABLE`로 구분합니다. 관리자 재처리는 기존 `REPLAY_` 사유를, 미응답자 공지는 해당 전용 사유를 유지합니다. 이미 등록된 앱 알림은 그대로 둡니다.

[메일 재시도](adr/0114-email-worker-retry.md)는 알림과 작업자가 모두 활성화된 경우 SQL에 기록한 예약을 작업자가 처리합니다. 선점하지 못한 대기·실패·전송 중인 메일도 작업자가 기한과 임대를 확인합니다. 이 경우 Kafka 소비자는 다음 공지로 넘어갑니다. 작업자가 꺼지면 소비자 재시도를 유지합니다. 상태 누락, 저장 실패, 임대 소유권 상실은 오류입니다. 명시적인 일시 거절은 다음 시도 전에 발송 표시를 지웁니다.

[SMTP 인계](adr/0116-smtp-handoff.md) 직전에는 유효한 임대의 시각을 `smtp_lease_at`에 기록하고 별도 트랜잭션으로 커밋합니다. 표시 전 만료는 다시 대기시킵니다. 표시 후 만료와 결과 불명은 `DEAD`와 `MAIL_AMBIGUOUS`로 보류합니다. 만료 뒤에도 같은 시도의 성공은 반영합니다. 자동 재시도와 호스트 복구, 관리자 재처리에서 보류 건을 제외합니다. 호스트와 관리자는 해당 공지를 조회하고 플랫폼 소유자가 별도 화면에서 근거를 대조합니다. 표시 저장과 외부 호출 사이에 멈추면 실제 미발송 건도 보류될 수 있습니다.

[보류 메일 대조](adr/0118-mail-reconciliation.md)는 V66부터 새로 시도한 메일에 적용합니다. 발송 직전에 무작위 시도 식별자 `smtp_attempt_id`를 저장하고 같은 값을 `X-ReadMates-Attempt` 헤더에 넣습니다. 원장에는 끝 여덟 자리만 표시합니다. 소유자는 메일 서비스에 기록된 전체 값과 명시적인 수락 또는 최종 거절을 확인합니다. 기록이 없거나 수신자가 알려준 값만 있으면 보류합니다. 번호는 권한이나 외부 증빙의 진위를 보장하지 않습니다.

`POST /api/admin/notifications/reconcile`은 OWNER에게만 허용합니다. 클럽, 이벤트, 전달, 시도 번호와 현재 보류 상태를 모두 확인합니다. 수락은 확인 시각으로 SENT 처리하고 거절은 DEAD와 MAIL_PERMANENT로 남깁니다. 자동 발송과 별도 재처리는 실행하지 않습니다. 같은 시도의 늦은 성공과 수동 판정 중 먼저 저장된 결과만 적용됩니다. 이미 달라진 대상은 409로 응답합니다. 결과와 `ADMIN_MAIL_RECONCILED` 감사를 함께 저장하며 감사 화면에는 외부 기록 전문과 전체 시도 번호를 반환하지 않습니다. 거절 후 별도 재처리를 시작하면 현재 판정과 시도 번호를 비우고 감사 기록은 유지합니다.

[대조 결과 정정](adr/0120-reopen-mail-review.md)은 플랫폼 소유자가 이전 판정과 정정 사유를 확인하면 같은 시도 한 건을 보류로 돌립니다. V67은 기존 수동 판정에 검토 번호를 부여합니다. 현재 검토 번호가 바뀌거나 메일 재처리가 시작되면 이전 화면에서 저장할 수 없습니다. 판정과 정정마다 검토 번호를 교체하고 같은 트랜잭션에 감사 기록을 추가합니다. 보류 복귀로 발송된 메일을 취소하거나 새 알림을 보내지 않습니다.

[공지 이후 변경 항목](adr/0121-notice-content-changes.md)은 같은 회차의 두 이력을 DB에서 비교합니다. 호스트에게는 달라진 항목 이름만 알려주고 새 공지를 검토할 때 기존 대상 확인과 미리보기를 거칩니다. 받은 알림은 현재 열람할 수 있는 게시 회차에 실제 출석한 활성 참여자에게만 수정 여부를 돌려줍니다. 수동으로 보낸 피드백 공개 공지는 제목과 본문을, 기록 수정 공지는 요약과 하이라이트·한줄평 문장을 비교합니다. 내용을 복원하면 표시가 사라집니다. 수신함의 페이지를 먼저 제한하고 읽음 상태와 알림 건수를 유지합니다.

[수동 공지 대상 비교](adr/0122-notice-audience-comparison.md)는 같은 클럽·회차의 기록 수정과 피드백 공개 요청 가운데 마지막으로 확정한 한 건을 기준으로 삼습니다. 직전 요청의 유형과 시각, 앱과 이메일 각각의 유지·추가·제외 수를 알립니다. 당시 저장된 대상 명단이 요청과 일치하는지 검증합니다. 명단을 확인할 수 없으면 인원 차이를 추정하지 않습니다. 이전 명단은 응답에 추가하지 않습니다. 새 공지 확인 시 직전 요청 ID와 현재 채널별 대상이 바뀌지 않았는지 재검사합니다. 같은 미리보기의 확정 결과를 다시 요청하면 원래 영수증을 반환합니다.

[대조 대기 메일](adr/0123-held-mail-queue.md)은 관리자 전달 목록에서 `heldOnly=true`로 조회합니다. 보류 상태에 들어간 시각, 생성 시각, 전달 ID가 앞선 순서입니다. 이 필터를 사용하지 않는 이력은 기존 최신 순서입니다. 전체 집계에서 `deliverySummary.held`는 중단 건수의 부분집합이며 `heldOverDay`는 24시간 이상 보류된 수입니다. 화면에서 전달 실패 건수를 계산할 때 보류는 제외합니다. 구버전 응답이 보류 조건과 맞지 않으면 해당 페이지의 결과를 숨깁니다.

[호스트 공지 버전](adr/0119-announced-record-version.md)은 같은 클럽과 회차에서 공지 요청 시각까지 반영한 마지막 기록과 요청의 내용 식별자가 일치할 때만 당시 버전을 제공합니다. 기록 수정 및 피드백 공개 이력에 현재 모임 기록 버전과 내용 일치 여부를 함께 표시합니다. 피드백 문서 자체의 버전과 구분합니다. 이 비교는 마감 상태를 바꾸지 않습니다.

V65 적용 전에는 구버전 발송자와 소비자를 모두 중지하고 처리 중인 메일을 대조합니다. 이 변경은 기존 EMAIL 중 SENDING 전부와 MAIL_AMBIGUOUS가 남은 PENDING·FAILED를 보류합니다. 구버전과 섞어 실행하거나 처리 중인 메일을 대조하지 않고 되돌리면 중복 발송될 수 있습니다.

[예약 작업자 관측](adr/0117-mail-worker-activity.md)은 전체 클럽 공통입니다. 시작·완료·실패 시각과 최근 완료 때 가져온 건수를 보관합니다. 실행 기록 없음, 시작, 완료, 실패, 지연을 구분합니다. 지연 기준은 2분과 설정 간격의 3배 중 더 긴 값입니다. 처리량이 0인 실행도 완료로 남습니다. SMTP 수락과 실제 수신은 이 값으로 판단할 수 없습니다.

클럽별 예약 리마인더 정책은 `GET/PUT /api/host/notifications/policy`로 읽고 저장합니다. Policy row가 없으면 `sessionReminderEnabled=false`이며, 호스트가 명시적으로 켠 클럽만 `NotificationReminderScheduler`가 `SESSION_REMINDER_DUE` outbox row를 만듭니다. 같은 대상 날짜의 scheduler 재실행은 기존 dedupe key로 중복 event를 만들지 않습니다.

테스트 메일은 SMTP 호출 전 audit row를 먼저 예약해 host membership 단위 60초 cooldown을 직렬화합니다. 실패한 테스트 메일은 같은 audit row를 `FAILED`로 갱신하고, 저장/응답되는 error는 email, secret, token, credential 형태를 redaction한 뒤 길이를 제한합니다.

## 페이지된 목록 API contract

범위가 있는 목록 endpoint는 cursor 기반 page object를 반환합니다. 공통 응답 필드는 `{ "items": [...], "nextCursor": string | null }`이고, 다음 page가 없으면 `nextCursor`는 `null`입니다. Endpoint에 따라 `/api/me/notifications`의 `unreadCount`처럼 목록 전체 상태를 나타내는 추가 field가 붙을 수 있습니다. Request query는 endpoint별 기본값과 최대값을 둔 `limit`, `cursor`를 사용합니다.

이 contract를 따르는 목록은 guest browse의 upcoming/notes/archive, archive의 `/api/archive/sessions`, `/api/archive/me/questions`, `/api/archive/me/reviews`, notes의 `/api/notes/sessions`, `/api/notes/feed`, feedback의 `/api/feedback-documents/me`, host의 `/api/host/sessions`, `/api/host/members`, `/api/host/members/viewers`, `/api/host/members/pending-approvals`, `/api/host/invitations`, notification의 `/api/me/notifications`, `/api/host/notifications/items`, `/api/host/notifications/events`, `/api/host/notifications/deliveries`, `/api/host/notifications/manual/dispatches`, `/api/host/notifications/test-mail/audit`, platform admin의 `/api/admin/notifications/events`, `/api/admin/notifications/deliveries`, `/api/admin/audit/events`입니다. Guest cursor는 opaque payload에 club slug와 exact key set을 포함해 다른 club에서 재사용하거나 key가 더해진 cursor를 거절합니다. `GET /api/host/notifications/manual/options`도 멤버 선택 목록을 같은 cursor page shape로 반환합니다. 예를 들어 `GET /api/host/members/pending-approvals?limit=2`는 pending viewer approval 목록의 첫 page를 반환하고, 다음 page는 응답의 `nextCursor`를 `cursor` query로 넘겨 요청합니다.

위 scoped endpoint에는 legacy array response contract가 없습니다. 프런트엔드 loader와 route action은 `items`를 누적하고 `nextCursor`로 명시적인 더보기 control을 보여줘야 하며, 새 scoped 목록 API도 같은 공통 page field를 사용합니다.

## 나의 서재와 개인 독서 여정

`GET /api/archive/me/journey?limit=12&cursor=<cursor>`는 현재 멤버의 archive read projection입니다. 응답은 날짜·회차·ID 내림차순의 cursor `items`와, page 크기와 무관하게 같은 club의 전체 열람 가능 기록에서 계산한 `summary`를 함께 반환합니다. Item에는 책·회차 metadata, 본인의 독서 진도와 질문·장문 서평 수, 피드백 문서의 가용성·열람 가능 상태만 들어가며 피드백 본문이나 다른 멤버 정보는 포함하지 않습니다. `CLOSED|PUBLISHED` 회차에서 `GUEST_READABLE`과 현재 클럽의 활성 정식 멤버·호스트에게 허용하는 `MEMBER_ONLY`를 포함하며 `HOST_ONLY`와 다른 club row는 제외됩니다. 한 릴리즈 호환 기간에는 기존 member archive adapter가 dual-write된 `MEMBER|PUBLIC|MEMBER_ONLY` compatibility 값을 읽을 수 있지만, 새 product decision은 `access_scope`로 기록합니다.

Archive JDBC adapter는 요청마다 page query와 전체 summary query를 정확히 하나씩, 합계 두 statement로 실행하며 page 크기나 item 수에 따라 query 수가 늘지 않습니다. 이 projection은 기존 테이블만 읽으므로 Flyway migration이나 새 영속 상태를 추가하지 않습니다.

`/app/me`는 프로필과 최근 독서 기록(`limit=3`)을 병렬로 불러옵니다. 누적 통계는 페이지 크기와 무관합니다. 최근 세 건 중 열람 가능한 피드백이 있으면 서버가 정렬한 순서에서 첫 번째 문서로 연결합니다. 없으면 가장 최근 모임을 다시 읽을 수 있습니다. 각 기록은 현재 클럽의 회차 상세로, 전체 목록은 `/app/archive?view=sessions`로 연결합니다. 프로필 편집창에서 표시 이름과 독자 초상을 함께 바꿀 수 있습니다.

`/app/me/records`는 `limit=12`부터 cursor continuation을 누적하는 개인 활동 기반 전체 목록으로 직접 접근과 기존 deep link를 유지하지만 `/app/me`의 새 사용자 진입점으로 노출하지 않습니다. 개인 journey와 archive sessions의 포함 조건이 다르므로 이 route를 삭제하거나 archive로 redirect하지 않습니다.

계정·멤버십 정보와 탈퇴는 `/app/me/settings`, 알림 수신 설정은 알림함과 나란한 `/app/notifications/settings`가 소유합니다. `/app/me`는 `알림`과 `계정 설정` utility를 제공하고, 두 알림 route와 `/app/me/settings`는 scoped `내 공간`을 고정 상위 경로로 사용합니다. 전역 계정 메뉴는 identity, `알림`, `계정 설정`, `로그아웃`을 소유하며 `알림`은 club-scoped 알림함으로 연결합니다. 호스트 권한이 있을 때만 계정 control과 분리된 작업 공간 전환 control을 노출합니다. 표시 이름과 독자 초상의 통합 편집은 `/app/me`만 소유하며 atomic profile update controller, auth refresh, route revalidation 계약을 유지합니다. `/app/me/settings`에는 프로필 편집과 로그아웃을 중복하지 않습니다.

## 멤버 프로필과 표시 이름

ReadMates에서 멤버를 부르는 앱 표시 이름은 `displayName`입니다. `displayName`은 현재 클럽 membership에 붙은 이름이며, 현재 스키마에서는 기존 `memberships.short_name` 컬럼에 저장합니다. Google 계정이나 초대에서 온 원본 이름은 `accountName`으로만 다루고, 멤버를 식별할 때는 `email`을 우선 보여줍니다.

클럽별 독자 초상의 저장값은 `memberships.avatar_key`에 허용된 기존 키 30개 중 하나입니다. Forward-only V46은 V44를 수정하지 않고 기존 membership을 클럽별 안정적 순서에 따라 30개 key로 결정적 재배정하며 named check constraint를 새 집합으로 교체합니다. Membership 생성 또는 재활성화 transaction은 유효한 이전 저장 key를 우선 보존하고, 그렇지 않으면 현재 노출 대상 멤버가 쓰지 않는 key 중 하나를 무작위로 배정해 영속화합니다. 30개가 모두 사용 중이면 전체 후보에서 무작위로 고릅니다. `/app/me`의 adaptive 프로필 편집기는 명시적으로 해석된 현재 클럽 context와 `PUT /api/me/profile`을 사용해 본인 membership의 표시 이름과 독자 초상을 한 transaction에서 함께 변경하며, 현재 클럽 context가 없으면 fail closed합니다. 수동 선택은 같은 클럽 안의 독자 초상 key 중복을 허용합니다. 서버의 auth, 현재·호스트 세션, archive, notes, public record projection은 필요한 멤버 표시 이름과 함께 `avatarKey`를 전달합니다.

[ADR-0076](adr/0076-reader-portraits.md)에 따라 프런트엔드는 이 키를 [여섯 가지 독자 초상](../../front/shared/ui/book-club-avatar.ts)으로 표시합니다. 표시 이름만 바꾸거나 같은 초상을 선택하면 원래 키를 유지합니다. 다른 초상을 고르면 해당 그룹의 대표 키를 저장합니다. 로컬 삽화 `club.webp`와 `letters.webp`만 사용하며, 알 수 없는 키에는 기본 초상을 씁니다. 이미지 오류 시 기본 초상을 시도하고, 기본 그림도 읽을 수 없으면 이름으로 구분합니다.

프로필 수정 API는 atomic 본인 편집 endpoint와 호환성 window, 호스트 endpoint로 구성됩니다.

- `PUT /api/me/profile`: 인증된 사용자가 명시적인 현재 클럽 context에 속한 본인 membership의 `displayName`과 30-key `avatarKey`를 원자적으로 교체합니다. 둘 중 하나라도 validation, 중복, 권한 검사를 통과하지 못하면 두 DB 컬럼 모두 유지합니다. `VIEWER`, `ACTIVE`, `SUSPENDED`처럼 멤버 앱을 읽을 수 있는 상태에서만 허용합니다.
- 현재 클럽 context가 없거나 membership을 해석할 수 없으면 fail closed하며, `MEMBER_NOT_FOUND`는 클럽 또는 membership 존재 여부를 구분해 노출하지 않는 의도적인 오류 계약입니다.
- `PATCH /api/me/profile`과 `PATCH /api/me/avatar`: cached old client를 위한 제한된 호환성 window입니다. 각각 기존 단일 필드 contract를 유지하지만 새 frontend는 사용하지 않으며 후속 release에서 제거할 수 있습니다. Avatar PATCH도 명시적인 현재 클럽 context와 30-key allowlist를 요구합니다.
- `PATCH /api/host/members/{membershipId}/profile`: 활성 호스트가 같은 클럽 멤버의 `displayName`을 수정합니다. 호스트 멤버 목록 row를 갱신할 수 있도록 `HostMemberListItem` 형태를 반환합니다.

서버는 표시 이름을 trim한 뒤 필수값, 20자 이하, 제어문자, 이메일 형태, URL/domain 형태, 예약어(`탈퇴한 멤버`, `관리자`, `호스트`, `운영자`)를 검증합니다. 같은 클럽 안의 `displayName` 중복은 현재 `memberships(club_id, short_name)` unique constraint와 application-level lock/check로 막습니다. 공개 문서와 seed에는 실제 멤버 이름 대신 public-safe sample name만 둡니다.

## 공개 사이트, 게스트 앱, 비공개 기록 경계

공개 사이트와 scoped 게스트 앱은 모두 anonymous-safe이지만 같은 projection이 아닙니다.

- 공개 사이트는 `/api/public/clubs/{slug}`, `/api/public/clubs/{slug}/sessions/{sessionId}`를 사용하고 `PUBLISHED + PUBLIC_RECORD`만 반환합니다. `site_visibility=HIDDEN`인 `GUEST_READABLE` 기록은 공개 사이트 목록·상세에 나오지 않습니다.
- scoped 게스트 앱은 `/api/public/clubs/{slug}/browse/**` 전용 read slice를 사용합니다. `ACTIVE + PUBLIC` 클럽에서 current는 `OPEN`, upcoming은 `DRAFT`, archive는 `CLOSED|PUBLISHED`, notes는 `PUBLISHED`인 `access_scope=GUEST_READABLE` 세션만 반환합니다. 게스트 앱은 멤버 `/api/sessions/**`, `/api/archive/**`, `/api/notes/**`를 호출하지 않습니다.
- 게스트 현재 세션에는 책·회차·시간·질문 마감, 참석자의 표시 이름·로컬 avatar key·RSVP·실제 참석 상태, 작성자 이름이 붙은 질문·`draftThought`·공개 장문 서평을 포함할 수 있습니다. Archive/detail과 notes에는 공개 가능한 질문, 하이라이트, 새 `PUBLIC` 한줄평·장문 서평과 참석 집계가 포함됩니다.
- 게스트 DTO는 `userId`, `membershipId`, `email`, `accountName`, 정확한 `locationLabel`, `meetingUrl`, `meetingPasscode`, 읽은 분량, 피드백 문서 본문과 host/admin metadata를 포함하지 않습니다. 정확한 장소·접속 링크·비밀번호는 공개 소개용 별도 요약으로 대체하지 않고 응답에서 제외합니다.
- 모든 guest view model은 `canWrite=false`입니다. 개인 공간은 샘플 preview이고 계정 설정·알림·피드백은 locked 안내만 보여줍니다. 피드백 direct URL도 protected API를 호출하지 않으며, 호스트 direct URL은 scoped guest home으로 돌아갑니다.
- `HOST_ONLY`는 guest/member read projection에서 제외합니다. `CLOSED + GUEST_READABLE`은 archive에서 읽을 수 있지만 notes와 공개 사이트에는 아직 나오지 않습니다.
- 로그인 멤버 앱의 `/api/archive/**`, `/api/notes/**`, `/api/sessions/current/**`는 인증과 membership 상태를 확인하고, 호스트 `/api/host/**`는 현재 club context의 active `HOST` role을 요구합니다.

Guest browse GET은 Spring Security의 anonymous permit 경로지만 검증된 club slug를 사용하고, rate limit이 켜진 환경에서는 trusted client IP hash와 club hash를 합친 key로 분당 120회 제한합니다. 거절 응답은 `429`, bounded `Retry-After`, `Cache-Control: no-store`를 반환합니다. Guest controller의 정상·오류 응답도 `no-store`이며, Pages BFF는 upstream `Cache-Control` directive를 대소문자와 무관하게 해석해 `no-store`/`private`, `Set-Cookie`, `Vary: Cookie|Authorization` 응답을 cache하지 않습니다. 공개 marketing cache prefix 안에 browse URL이 들어가더라도 이 upstream 정책 때문에 guest DTO는 edge cache에 저장되지 않습니다.

이 경계는 공개 저장소 전환에도 중요합니다. 문서와 예시는 실제 멤버 데이터나 실제 운영 club domain을 사용하지 않고, API origin은 `https://api.example.com` 같은 placeholder를 사용합니다.

## 피드백 문서 흐름

피드백 문서는 모임 후 운영 산출물을 저장하고 읽기 좋게 제공하기 위한 기능입니다.

```text
Session record final live apply
  |
  | applies the current staged package (including AI or JSON import results)
  v
`session_feedback_documents` 최신 live 문서
  |
  | host preview: GET /api/host/sessions/{sessionId}/feedback-document/preview
  v
GET /api/sessions/{sessionId}/feedback-document
  |
  v
Readable response for active full member or host
```

- 피드백 문서만 따로 올리는 경로는 없습니다. AI 생성 또는 `readmates-session-import:v1` JSON commit이 문서를 공통 staged draft에 저장합니다.
- 멤버가 읽는 live 문서는 세션 기록 final apply가 성공할 때 함께 바뀝니다.
- Host preview route는 staged draft가 아니라 `session_feedback_documents`의 최신 live 문서를 읽습니다. 그래서 `OPEN` 세션도 live 문서가 있으면 피드백 알림 CTA와 manual composer를 쓸 수 있습니다.

### 문서 템플릿 (v1 / v2)

`FeedbackDocumentParser`는 두 marker를 읽습니다 ([ADR-0072](adr/0072-feedback-document-template-v2.md)).

| Marker | 내용 |
| --- | --- |
| `<!-- readmates-feedback:v1 -->` | 메타, 관찰자 노트, 참여자별 피드백의 필수 구조 |
| `<!-- readmates-feedback:v2 -->` | v1 필수 구조 + 선택 섹션: 한눈에 보기, 오늘의 하이라이트, 모임 피드백, 모임의 흐름, 이어갈 질문, 참여자별 배지·변화 흐름·지난 과제에서 해낸 것·첫 기록 기준점·이번 모임의 발언 |

- API 응답은 기존 필드를 유지하고 `templateVersion`과 선택 섹션 필드만 추가합니다. DB schema 변경은 없습니다.
- 프런트는 선택 섹션이 있을 때만 새 영역을 그리고, 없으면 기존 화면을 씁니다.
- 관리자와 호스트의 마감 판정은 최신 저장 문서를 멤버 열람과 같은 `FeedbackDocumentParser`로 해석합니다. 형식 오류가 있는 저장 문서는 열람 API에서 422를 반환합니다. 화면에는 문서 확인 안내와 다시 불러오기를 제공합니다.
- 외부 JSON import는 v1과 v2를 모두 받습니다. In-app AI 생성과 그 validator는 v1만 만들고 검사합니다.
- 작성 형식은 [session-import-generator.md](session-import-generator.md#피드백-문서-구조)를 따릅니다.

`/app/feedback/:sessionId/print` route와 print helper는 남아 있지만 `front/shared/config/readmates-feature-flags.ts`의 `feedbackDocumentPdfDownloadsEnabled`가 `false`라 사용자에게 `PDF로 저장`이 보이지 않습니다. 다시 켤 때는 archive, my page, feedback route, E2E print smoke를 함께 확인합니다.

열람 경계는 다음과 같습니다.

- 호스트는 같은 club의 세션 피드백 문서 상태와 본문을 관리할 수 있습니다.
- 같은 클럽의 활성 정식 멤버와 호스트는 회차 참석 여부와 무관하게 피드백 문서를 읽을 수 있습니다. 다른 클럽의 멤버십으로는 접근할 수 없습니다.
- 멤버용 목록은 `CLOSED`·`PUBLISHED` 회차의 문서를 보여줍니다. 상세 조회는 `OPEN` 회차에도 적용된 문서가 있으면 허용합니다. 이 차이는 `JdbcFeedbackDocumentStoreAdapter`와 `FeedbackDocumentControllerTest`에서 확인합니다.
- 익명 `GUEST`와 둘러보기 멤버 `VIEWER`는 피드백 문서를 읽을 수 없습니다.
- 문서가 없거나 권한이 없으면 UI는 locked 또는 unavailable state를 보여야 합니다.

## 세션 기록 JSON 가져오기

호스트는 앱 밖에서 정리한 세션 기록 JSON을 `/app/host/sessions/:sessionId/edit`의 `기록 편집`에서 `초안 만들기` → `외부 JSON`으로 불러올 수 있습니다. 이 기능은 production 앱에서 AI API를 호출하지 않습니다. 앱은 최종 JSON만 preview/commit API로 전달하고, commit 뒤에는 공통 작업 중 초안에서 직접 작성·AI 결과와 같은 방식으로 검토합니다.

```text
External transcript/AI workflow
  |
  | readmates-session-import:v1 JSON
  v
Host editor records workspace preview
  |
  | POST /api/host/sessions/{sessionId}/session-import/preview
  v
Spring validation
  |
  | session metadata, record visibility, attendee author names, feedback parser
  v
Import into shared draft
  |
  | POST /api/host/sessions/{sessionId}/session-import/commit
  v
Replace shared staged draft; live record remains unchanged until separate session-record apply
```

Commit은 활성 호스트만 사용할 수 있고, `HOST_ONLY` 공개 범위에서는 저장을 거절합니다. JSON의 회차 번호, 책 제목, 모임 날짜는 현재 편집 중인 세션과 일치해야 하며, 하이라이트와 한줄평의 `authorName`은 해당 회차의 활성 참석자 이름과 매칭되어야 합니다. Commit은 기존 live 공개 요약, 하이라이트, 한줄평, 피드백 문서를 직접 바꾸지 않고 공통 staged draft를 교체합니다. 이후 session-record apply가 expected draft/live revision과 draft hash를 검증해 live content와 immutable revision을 갱신하고, public/notes cache invalidation을 best-effort로 실행합니다. 파일 형식과 운영 검토 체크는 [session-import-generator.md](session-import-generator.md)를 기준으로 합니다.

## AI-assisted 콘텐츠 운영

ReadMates 호스트 세션 편집기는 세션 기록을 채우는 두 가지 입력을 같은 validation과 staged-draft 저장 경계(`SaveValidatedSessionRecordDraftUseCase.saveValidated`)로 흘려 보냅니다. 외부 JSON 또는 AI commit은 live 기록을 직접 바꾸지 않고 공통 `session_record_drafts`를 교체하며, 별도 session-record apply가 live 콘텐츠와 immutable revision을 갱신합니다.

| 모드 | 입력 | LLM 호출 위치 | 운영 게이트 |
| --- | --- | --- | --- |
| 외부 정리된 산출물 | 호스트가 앱 밖에서 정리한 `readmates-session-import:v1` JSON | 앱 외부 | 항상 사용 가능 |
| In-app AI 생성 | 호스트가 업로드한 UTF-8/BOM TXT(≤ 1 MiB, ≤ 3시간) + 모델 선택 | 서버 측 Spring AI provider adapter | kill switch + provider allowlist + provider API key + Google paid-tier 확인 |

외부 JSON 흐름은 [세션 기록 JSON 가져오기](#세션-기록-json-가져오기) 섹션에서 설명합니다. 현재 provider, 호출·비용·복구, trace/privacy 구조는 [Spring AI 2 provider architecture](spring-ai-2-provider-architecture.md), 운영 절차는 [AI 세션 생성 runbook](../operations/runbooks/ai-session-generation.md)을 기준으로 합니다.

## In-app AI 세션 생성 컴포넌트

In-app AI 생성은 `com.readmates.aigen` feature 모듈에 응집됩니다. 다른 feature module과 같은 hexagonal 경계 (`adapter.in.* → application.port.in → application.service → application.port.out → adapter.out.*`)를 따르며, 외부 도메인(`session`, `sessionimport`, `notification`)과는 commit/notification 경계에서만 만납니다.

```text
Browser (host editor AI 모드)
  | multipart TXT + server-provided model ID
  v
Cloudflare Pages BFF (forward, multipart preserved)
  v
AiGenerationController
  v
TranscriptPreflightService
  |-- host/session authorization
  |-- parse + exact ACTIVE membership binding
  |-- canonical render + local capability/input budget guard
  |-- reject: typed 422/503, no job/Redis/Kafka/provider/cost side effect
  v
AiGenerationOrchestrator
  |-- Redis metadata hash + transcript/turns payload
  `-- Kafka AiGenerationJobMessage { jobId, sessionId, clubId, hostUserId, provider, model, kind }
          |
          v
AiGenerationWorker -> GroundedGenerationExecutor / GroundedProviderCallPolicy
  |-- ResilientProviderCallGate (circuit + provider semaphore)
  |-- Redis atomic slot + worst-case cost reservation
  |-- GroundedProviderCallCoordinator
  `-- SpringAiWholeTranscriptGroundedGenerator -> ChatClient -> provider
  v
GroundingValidator -> server-owned result/evidence projection -> Redis
  |
  v
Host review ledger (four sections + revision-scoped evidence)
  |
  v
AiGenerationCommitService
  |-- Redis revision CAS + bounded COMMITTING lease
  `-- one MySQL transaction
       |-- ACTIVE membership revalidation + participant upsert
       |-- validated snapshot -> session_record_drafts (AI_GENERATED)
       `-- content-free job/revision + draft/base revision receipt
  v
COMMITTED -> four-payload cleanup; live record changes only on later apply
```

- **Feature module 위치**: `server/src/main/kotlin/com/readmates/aigen/`. 도메인 model, port, service, controller, Redis/JDBC adapter, Kafka adapter, LLM adapter가 한 패키지 트리 안에 있습니다.
- **Provider adapter**: grounded-only `WholeTranscriptGroundedGenerator` 하나의 port를 provider별 `SpringAiWholeTranscriptGroundedGenerator` bean으로 구성합니다. OpenAI, Claude, Gemini는 같은 renderer/schema/codec을 사용하며 application이 retry/fallback/correction/repair를 소유합니다. Spring AI는 한 번의 non-streaming structured-output 호출과 응답 변환만 수행하고 raw error는 `SpringAiErrorMapper`가 content-free typed error로 바꿉니다. 직접 SDK 경로와 legacy pipeline/runtime selector는 없습니다.
- **Model trust gate**: pricing catalog과 grounded capability catalog은 별도입니다. `GroundedInputBudgetGuard`는 provider call 전에 실제 renderer request와 16,384 output reserve, safety margin, context/output capability를 검증합니다. Capability 불명은 503, request budget 초과는 422이며 chunking하지 않습니다. Browser model list도 서버 catalog에서 받습니다.
- **Kafka topic**: `readmates.aigen.jobs.v1` message는 `AiGenerationJobMessage{jobId, sessionId, clubId, hostUserId, provider, model, kind}`의 routing metadata만 저장합니다. Transcript, turns, member/display name, prompt/instructions, result, evidence/excerpt는 Kafka와 notification payload에 들어가지 않습니다.
- **Redis 키**:
  - `aigen:job:<jobId>` (Hash, TTL 6h) — status/stage/revision, provider/model, counters, safe grounding status, commit lease, `cleanupPending` 같은 content-free metadata.
  - `aigen:job:<jobId>:transcript` (String, TTL 6h) — normalized raw transcript.
  - `aigen:job:<jobId>:turns` (String, TTL 6h) — membership에 bind된 parsed turn/source context.
  - `aigen:job:<jobId>:result` (String, TTL 6h) — validated `SessionImportV1Snapshot`.
  - `aigen:job:<jobId>:evidence` (String, TTL 6h) — revision-scoped target/turn mapping과 서버가 만든 excerpt.
  - `aigen:club:<clubId>:monthly_cost_usd` (String, sliding TTL 31d) — 클럽 누적 비용 BigDecimal USD.
  - `aigen:host:<userId>:daily` (String, sliding TTL 24h) — 호스트 일일 provider admission 횟수.
  - `aigen:host:<userId>:minute` (String, TTL 60s) — AI endpoint 전용 분당 admission 횟수.
  - `aigen:job:<jobId>:provider-attempts` (Hash, TTL 6h) — attempt ID/ordinal/provider/model/mode/state/reserved cost/cost basis/safe error/timestamp의 content-free ledger.
  - `aigen:club:<clubId>:provider_admission` (String, TTL 5m) — provider reservation owner token. 현재 single-node Redis에서 job/admission/monthly-cost/ledger를 한 Lua operation으로 묶습니다. Redis Cluster 호환을 주장하지 않습니다.
- **Job state machine**: 정상 commit은 `PENDING -> RUNNING -> SUCCEEDED -> COMMITTING -> COMMITTED`입니다. Redis revision CAS가 worker save/regeneration/commit 경합을 막습니다. Receipt 없는 DB 실패 또는 만료 `COMMITTING` lease는 `COMMIT_RETRY`로 복구하고, receipt가 있으면 staged-draft write 없이 `COMMITTED`로 수렴합니다. Commit/cancel은 네 payload 정리를 즉시 시도하고 terminal hash만 TTL까지 남깁니다. DB commit 후 cleanup 실패는 `COMMITTED + cleanupPending`이며 draft write를 반복하지 않고 payload TTL을 최종 backstop으로 사용합니다.
- **LLM call cap/cost**: permit -> atomic reservation -> exactly one HTTP -> `ACTUAL` 또는 `ESTIMATED_UNKNOWN` 순서를 지킵니다. Primary, retry, fallback, schema correction, section repair, regeneration은 같은 최대 3회와 cost cap을 사용합니다. 응답 유실/timeout/crash는 예상 비용을 유지하고, 확실한 pre-transport rejection만 slot/cost를 해제할 수 있습니다. 내부 token은 non-cached input/cache-write/cache-read/output 4채널이며 공개 REST는 기존 input/cachedInput/output 3필드입니다.
- **MySQL 테이블** (Flyway V30/V31/V34/V37–V46; 아래 목록은 AI와 기록 workflow 소유 테이블):
  - `ai_generation_audit_log` — 기존 business-audit identity와 provider/model/status/token/cost/latency를 보존하며 V38이 trace ID, attempt ordinal, call mode, cost basis, cache-write input token을 additive하게 추가합니다. Transcript, name, prompt, result, evidence, excerpt, raw provider error 컬럼은 없습니다.
  - `ai_generation_commit_receipts` — unique `job_id + revision`, session/club, draft/base live revision, request hash, committed time을 저장하는 content-free cross-store recovery source of truth입니다. Participant upsert, staged-draft save, receipt insert는 하나의 MySQL transaction입니다.
  - `ai_generation_club_defaults` — 클럽별 default provider/model. `clubs(id)` FK.
  - `ai_generation_admin_action_audit` — platform admin AI Ops action ledger. `job_id`, `club_id`, `session_id`, `admin_user_id`, `admin_role`, action/result, 이전/다음 상태, safe error code만 저장합니다.
  - `session_record_drafts` — JSON import, AI commit, manual edit, revision restore가 공유하는 검토 완료 snapshot과 draft/base live revision을 저장합니다. AI raw transcript, parsed turns, evidence, provider response는 포함하지 않습니다.
  - `session_record_revisions` / `session_record_apply_receipts` — apply된 immutable snapshot history와 idempotent apply request를 결속합니다. Apply가 완료되어야 live 공개 요약·하이라이트·한줄평·피드백 문서가 바뀝니다.
- **Frontend 모듈**: `front/features/host/aigen/` 안의 API/query/model/route/UI 경계를 유지합니다. Grounded draft는 revision을 포함한 local recovery envelope로만 저장하고 evidence/transcript를 localStorage에 넣지 않습니다. Review ledger의 네 section이 모두 `AI_GROUNDED_REVIEWED` 또는 편집 후 `USER_EDITED_CONFIRMED`일 때만 expected revision/result와 함께 commit합니다. Evidence 확장은 현재 revision이 참조한 단일 turn만 허용하며 transcript search/download API는 없습니다.
- **Trace/privacy**: Spring MVC -> Kafka producer -> consumer/worker -> application provider observation -> Spring AI/provider span을 W3C context로 연결하고 OTLP로 internal Tempo에 비동기 export합니다. AI span/log/metric/baggage에는 prompt, completion, transcript, evidence, raw error, user/session/club identity를 넣지 않습니다. `requestId`는 별도 lookup ID입니다.
- **운영 표면**: 기존 AI meter에 physical call/cost basis/gate rejection/circuit/exporter delivery 지표가 추가됩니다. Prometheus exemplar storage, Grafana Tempo datasource, seven-day Tempo retention을 사용합니다. 로컬 포트는 loopback, OCI Tempo/OTLP는 internal network only입니다.
- **운영·권한 경계**: `readmates.aigen.enabled`와 `enabled-providers`가 실행 경계입니다. Provider key/live billable smoke/production deploy는 별도 승인 대상입니다. Platform admin은 content-free metadata만 보고 조작합니다. 상세 설정, rollback, 잔여 위험은 [living architecture](spring-ai-2-provider-architecture.md)와 [runbook](../operations/runbooks/ai-session-generation.md)을 따릅니다.

[보류 메일 인계](adr/0124-mail-handoff-log.md)는 V68의 `notification_mail_hold_activity`에 전달별 활동을 쌓습니다. `unassignedOnly=true`는 대조 대기 중 현재 담당자가 없는 메일만 페이지를 나누기 전에 조회합니다. 담당을 맡으면 해당 발송 요청을 열고, 목록으로 돌아가면 필터를 유지합니다. 회차 마감 업무가 열린 경우 해당 업무로 연결합니다. 담당 해제나 조사 내용 저장은 마감 상태, 재처리, 대조 판정을 바꾸지 않습니다.

[반복 공지](adr/0125-inbox-notice-order.md)는 현재 읽을 수 있는 회차의 같은 종류 수동 알림을 해당 멤버가 여러 번 받은 경우에만 `sequence`를 반환합니다. 조회와 페이지 이동 모두 UTC 생성 시각, 알림 ID 내림차순을 따릅니다. `LATEST`와 `EARLIER`는 수신 순서를, 읽음과 공지 이후 원문 변경은 각각 별도 값으로 표시합니다.

[전달 시작 대기](adr/0126-delivery-start.md)는 수동 발송의 예상 앱 또는 이메일 건수가 양수이고, 중계 완료 시각이 있으며 클럽과 이벤트가 일치하는 전달 행이 없을 때만 해당합니다. 관리자 요청 목록의 `waitingOnly=true`는 페이지를 나누기 전에 이 조건을 적용합니다. `waitingSeconds`는 중계 후 경과 시간입니다. 전체 집계는 2분 이상 지난 요청만 셉니다. 이는 이메일 작업자의 최근 실행 시각과 별도입니다. 같은 원문을 명시적으로 다시 보내려는 호스트에게는 최대 5분간 `resendAfter`를 안내합니다. 미리보기와 확정 시점 모두에서 직전 요청을 확인합니다.

[기록 공지 전달 복구](adr/0128-recover-record-delivery.md)는 중계 후 2분이 지난 수동 기록·피드백 요청 한 건에만 적용합니다. 대기 시간은 유실의 증거가 아닙니다. 같은 클럽·회차·공지 종류·원문 버전에 더 최신 요청이 있으면 이전 요청은 대기 집계에서 제외합니다. 요청 상세에는 미리보기 확정 당시의 채널별 예상 건수를 제공합니다.

소유자는 `POST /api/admin/notifications/recover-record`에 클럽·이벤트·수동 요청 식별자와 앱·메일 건수를 보냅니다. 서버에서 미리보기 존재 여부, 이벤트 기한, 중계 상태, 전달 내역 부재를 확인합니다. 복구 대상은 최대 500명이고 메일이 포함되면 발송 작업자가 활성화돼야 합니다. 버전이 있는 수동 기록 공지의 원본 소비와 복구는 클럽·회차·요청을 같은 순서로 잠그고 현재 원문, 최신 요청, 확정 명단과 현재 수신 자격을 대조합니다. 대상과 수량이 맞지 않거나 전달이 이미 시작됐다면 복구는 409로 종료합니다. 전달 원장과 앱 알림, `ADMIN_RECORD_DELIVERY_RECOVERED` 감사 이력은 함께 저장합니다. 응답의 `appRegistered`는 앱 등록 건수이고 `emailQueued`는 등록 당시 발송 대기 건수입니다. 수신 거부는 실제 메일 발송 직전에 다시 확인합니다.

[소유자 확인](adr/0127-mail-owner-review.md)은 대조 대기 중 마지막 확인 사유와 현재 조사 담당의 권한, 활동 시각을 사용합니다. `ownerReviewOnly=true` 필터에는 소유자 권한이 필요합니다. 일반 조회에서도 소유자에게만 `ownerReason`을 반환합니다. 미배정 필터와 함께 사용하면 담당이 해제된 대조 요청을 찾을 수 있습니다. 자동 해제나 자동 발송은 없습니다.
