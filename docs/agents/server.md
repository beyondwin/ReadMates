# Server Agent Guide

Read this for work under `server/`.

The server is a Kotlin Spring Boot API in one module.

Successful server changes keep HTTP parsing in inbound adapters, authorization and domain rules in application services, persistence details behind outbound ports/adapters, and public data exposure tied to the documented visibility model.

New or migrated feature code follows feature-local clean architecture:

```text
adapter.in.web -> application.port.in -> application.service -> application.port.out -> adapter.out.persistence
```

Preferred feature layout:

```text
com.readmates.<feature>
  adapter.in.web
  adapter.out.persistence
  application.port.in
  application.port.out
  application.service
  application.model
  domain
```

Controller responsibilities: route annotations, request parsing/validation, `CurrentMember` parameter intake, use case calls, response mapping, HTTP status.

Controller must not own SQL, inject `JdbcTemplate`, inject legacy repositories directly, call persistence adapters, or hold complex authorization logic.

Application services own orchestration, membership/role/session authorization, domain rules, and outbound port calls.

Application services must not throw Spring web/http exceptions. Use feature application errors and map them in `adapter.in.web`.

Persistence adapters own JDBC SQL, DB rows, and column mapping. New persistence work should inject the required `JdbcTemplate` directly and fail fast if database wiring is missing.

Operational Flyway migrations live only under `server/src/main/resources/db/mysql/migration`; `server/src/main/resources/db/mysql/dev` holds the repeatable local dev seed only. Do not add production migrations anywhere else.

기능별 분류는 `ServerArchitectureBoundaryTest`의 등록 목록과 [아키텍처](../development/architecture.md)를 확인합니다.

- 순수 조회 서비스에만 `@ReadOnlyApplicationService`를 붙입니다. 이 서비스는 쓰기 포트에 의존하거나 `@Transactional`을 사용할 수 없습니다. 같은 `archive`에서도 `ArchiveQueryService`는 조회용이고 `MemberArchiveReviewService`는 쓰기를 담당합니다.
- `sessionimport`와 `aigen`의 commit은 `sessionrecord` 공통 초안에 저장합니다. 공개 기록과 피드백 문서의 실제 교체는 별도 검토 후 apply 단계에서 이루어집니다. 외부 SDK, Redis, JDBC, Kafka, 메일 처리는 포트와 어댑터에 둡니다.

Security boundaries:

- Browser traffic should go through Cloudflare/Vite same-origin BFF routes.
- Server API should treat `X-Readmates-Bff-Secret`, session cookies, membership status, role, and attendance as authorization boundaries.
- 공개 사이트와 게스트 앱은 모두 활성 공개 클럽에서만 열립니다. `publication`의 공개 기록 목록·상세는 `sessions.state=PUBLISHED`와 `public_session_publications.site_visibility=PUBLIC_RECORD`를 모두 요구합니다.
- `browse`는 `sessions.access_scope=GUEST_READABLE`에서 예정(`DRAFT`), 현재(`OPEN`), 아카이브(`CLOSED`·`PUBLISHED`), 노트(`PUBLISHED`)를 구분합니다. `HIDDEN`인 기록도 앱에서 읽을 수 있습니다. 기존 `visibility`·`is_public`은 호환용입니다.
- 익명 게스트와 로그인한 둘러보기 멤버는 쓰기와 피드백 열람이 제한됩니다. 게스트 응답 필드와 다른 클럽 접근 거절은 [인수 기준](../development/acceptance-matrix.md)에 따라 검증합니다.
- Password login and password invitation-acceptance endpoints are removed (they return `410 Gone`); do not revive password auth unless explicitly requested.

Read another guide when the server task crosses surfaces:

- Frontend API client, route behavior, BFF proxy, or user-flow changes: `docs/agents/front.md`.
- UI or copy changes caused by server behavior: `docs/agents/design.md`.
- README, deploy docs, scripts docs, or agent instructions: `docs/agents/docs.md`.

Ask before editing if the required authorization boundary, migration behavior, or API compatibility expectation is unclear from current code and `docs/development/architecture.md`. Stop and report if a change would expose private records, raw tokens, credentials, real member data, or deployment identifiers.

Checks:

```bash
./scripts/server-ci-check.sh
```

이 wrapper는 `./server/gradlew -p server --no-build-cache --rerun-tasks check`를 실행하며, CI backend job도 같은 wrapper를 호출합니다. `check`는 ktlint(baseline), detekt(`server/config/detekt/detekt.yml` + baseline), `unitTest`, `architectureTest`, JaCoCo line coverage ≥ 0.43을 묶습니다. 정적 분석/coverage가 영향받는 변경에서도 같은 wrapper를 실행합니다.

Docker/Testcontainers 기반 MySQL, Flyway, API contract, query budget evidence가 필요하면 integration lane을 별도로 실행합니다.

```bash
./server/gradlew -p server integrationTest
```

기본 Gradle `test` task는 비활성화(`enabled = false`)되어 있으므로 단위 테스트는 `unitTest`로 실행합니다. 개발 중에는 `unitTest`, `architectureTest`, 또는 `integrationTest --tests ...` focused lane을 사용할 수 있지만 PR-level wrapper를 대체하지 않습니다.

For API, auth, BFF, or user-flow changes, also run:

```bash
corepack pnpm --dir front test:e2e
```

Done when the changed slice respects the adapter/service/port boundary, relevant tests are run or explicitly reported as skipped, and any API contract change is reflected in the matching frontend or documentation surface.
