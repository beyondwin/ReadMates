# Vertical Slice Checklist

Use this checklist when a change crosses frontend, BFF, server API, auth, persistence, or public-safety boundaries.

## 0. Handoff

- Requirement마다 구현 task와 acceptance evidence가 연결되어 있습니다.
- `acceptance-matrix.md`에서 선택한 row와 이유, 인접한 high-risk row를 제외한 이유가 기록되어 있습니다.
- Task dependency와 예상 수정 파일이 명시되어 있습니다.
- Parallel task는 같은 파일, database, container, fixture directory, build output을 공유하지 않습니다.
- Executor-specific state, 개인 경로, model/auth/MCP 설정이 제품 계약에 포함되지 않습니다.
- Non-goal, skipped validation, deploy 이후 operator follow-up이 구분되어 있습니다.
- local runtime 작업은 기존 service, worktree, container, port, cache를 보존하고 시작 전에 isolation 방식을 선택합니다.

## 1. Surface

- 공개 사이트, 클럽 게스트 앱, 멤버·호스트 공간, 플랫폼 관리, 인증, BFF, 운영 중 영향을 받는 범위를 고릅니다.
- 익명 `GUEST`와 로그인한 `VIEWER`를 구분합니다. 공개 범위 변경은 `GUEST_READABLE`이면서 `HIDDEN`인 기록과 발행된 `PUBLIC_RECORD`를 각각 확인합니다.
- The owning feature folder is named before code changes start.
- The change does not introduce real member data, secrets, private domains, deployment state, local paths, OCIDs, or token-shaped examples.

## 2. Server

- Controller parses HTTP input and maps responses only.
- Application service owns authorization, lifecycle rules, orchestration, and application errors.
- Persistence, Redis, Kafka, mail, provider SDK, and HTTP client details are behind outbound ports/adapters.
- 순수 조회 서비스에만 `@ReadOnlyApplicationService`를 붙이고 쓰기 포트와 `@Transactional`을 사용하지 않습니다.
- Workflow-side services keep side effects behind ports and document retry or recovery behavior in tests.

## 3. BFF / Auth

- Browser traffic uses same-origin `/api/bff/**` when the frontend calls Spring API.
- Internal `x-readmates-*` response headers and secrets are stripped.
- Club context is derived from trusted BFF input, not browser-supplied internal headers.
- Route return values and redirects use safe relative paths unless an allowlisted absolute return flow is explicitly documented.

## 4. Frontend

- `api` owns BFF calls and response contracts.
- `queries` owns query keys, `queryOptions`, mutation hooks, and invalidation.
- `model` owns pure view-model calculation and imports no React, router, query, or API client.
- `route` owns loader/action behavior, auth/redirect, URL state, query seeding, and UI prop assembly.
- `ui` renders from props/callbacks and imports no API, query, route, or `shared/api` client.

## 5. Tests

- Server boundary change: run `./server/gradlew -p server architectureTest`.
- Server behavior change: run the focused test in its lane (`./server/gradlew -p server unitTest --tests ...` or `integrationTest --tests ...`). The plain `test` task is disabled and runs nothing.
- Frontend boundary change: run `corepack pnpm --dir front exec vitest run tests/unit/frontend-boundaries.test.ts`.
- Frontend behavior change: run the focused Vitest file and the smallest relevant route/component test.
- 공용 UI·갤러리는 `corepack pnpm design:check`와 [소비 앱 검사](../../design/README.md)를 실행합니다. 시각 회귀 대상은 `corepack pnpm --dir front test:ct:docker`로 확인합니다.
- API, auth, BFF, or user-flow change: run `corepack pnpm --dir front test:e2e`.
- Public release change: run `./scripts/build-public-release-candidate.sh` and `./scripts/public-release-check.sh .tmp/public-release-candidate`.
