# Frontend Agent Guide

Read this for work under `front/`.

The frontend is a Vite React SPA with React Router 8 and Cloudflare Pages Functions for BFF/OAuth proxy routes.

Successful frontend changes keep route modules in charge of data flow, keep UI components prop/callback driven, and avoid leaking server-only configuration into the browser bundle.

Physical source roots under `front/`:

```text
src/app
src/pages
features
shared
functions
```

The `@/*` alias resolves to `front/*`.

Follow the route-first dependency direction:

```text
src/app -> src/pages -> features -> shared
```

- `src/app`: router, layouts, guards, providers, route continuity.
- `src/pages`: thin route compatibility shells; delegate to feature route modules.
- `features/<name>/api`: BFF calls and request/response contracts.
- `features/<name>/queries`: TanStack Query keys, `queryOptions`, mutation hooks, and invalidation policy; do not import UI, route, app, or page modules.
- `features/<name>/model`: pure calculation/mapping; no React, router, fetch, or API client imports. A model may use a type-only import from its own feature's `api/*-contracts` module when a pure mapper or typed failure consumes a wire-owned union; runtime API imports remain forbidden.
- `features/<name>/route`: loader/action behavior, API/model calls, route state, UI prop assembly.
- `features/<name>/ui`: render from props/callbacks only; no `fetch`, `shared/api`, feature API, feature queries, or route imports.
- `shared`: reusable primitives; do not import feature/page/app code.
- `functions`: Cloudflare Pages Functions for same-origin BFF and OAuth proxy routes; never expose BFF secrets through `VITE_*`.

Call APIs through feature-owned API modules or `shared/api` primitives.

Do not add Next/React Server Component directives such as `"use client"` to Vite source files.

Server state는 TanStack Query v5로 관리합니다. 앱 루트(`front/src/main.tsx`)에 단일 `QueryClient`를 주입하고, `front/src/app/router.tsx`의 `createReadmatesRouter()`가 `{router, queryClient, takeInitialAuth}`를 반환해 loader와 컴포넌트가 같은 cache를 공유합니다. `takeInitialAuth`는 첫 관리자 화면의 계정 조회를 `AuthProvider`에 한 번만 넘깁니다. 새 server state는 `features/<name>/queries/<area>-queries.ts`에 `queryOptions` + `useXxxMutation`을 두고, mutation은 `onSuccess`에서 `invalidateQueries({ queryKey: keys.all })`로 정리합니다. 적용 현황과 패턴은 [docs/development/server-state-migration.md](../development/server-state-migration.md)를 참고합니다.

`front/src/app/router.tsx`는 composition root입니다. Route 정의는 `front/src/app/routes/{public,auth,member,host,admin}.tsx`에 variant별로 분리되어 있으니, 새 route는 해당 variant 모듈에 추가합니다.

단위 테스트 위치는 [프런트엔드 지침](../../front/AGENTS.md)을 따릅니다. `functions/`는 소스 옆 테스트를 수집하지 않습니다.

게스트 앱은 `features/guest-browse`와 클럽별 `/api/public/clubs/{slug}/browse/**`를 사용합니다. 직접 URL로 들어와도 잠긴 화면에서 보호된 멤버 API를 호출하지 않습니다. 익명 `GUEST`와 로그인한 `VIEWER`를 구분하고 두 경우 모두 쓰기 제한을 확인합니다.

When validating club slugs in browser proxy or Pages Functions code, reuse `front/shared/security/club-slug.ts` so local Vite and Cloudflare behavior stay aligned.

Place new feature code in `api`, `queries`, `model`, `route`, or `ui`. `front/tests/unit/frontend-boundaries.test.ts` rejects files in a feature-level `components` directory.

Read another guide when the frontend task crosses surfaces:

- UI, layout, copy, or visual polish: `docs/agents/design.md`.
- Backend API contract, authorization, persistence, or migration changes: `docs/agents/server.md`.
- README, deploy docs, scripts docs, or agent instructions: `docs/agents/docs.md`.

Ask before editing if the route, API contract, or auth boundary cannot be inferred from current code and docs. Stop and report if a proposed change would require browser-exposed secrets or real member/deployment data.

## 검증

[루트 검사](../../AGENTS.md)를 따릅니다. `build`는 번들을 생성하며 전체 TypeScript 검사는 `typecheck`가 담당합니다. CI의 `test:coverage`는 Vitest 단위 테스트도 실행합니다.

- 의존 방향을 변경하면 `corepack pnpm --dir front exec vitest run tests/unit/frontend-boundaries.test.ts`로 먼저 확인합니다.
- 서버와 공유하는 응답 계약은 Zod 스키마와 `front/scripts/export-zod-fixtures.ts`의 예시를 함께 확인합니다. `corepack pnpm --dir front zod:export-fixtures`로 생성한 `front/tests/unit/__fixtures__/zod-schemas/`의 차이를 검토합니다. CI는 재생성 후 `git diff --exit-code -- front/tests/unit/__fixtures__/zod-schemas/`로 추적 파일의 변경을 검사합니다. 실제 서버 응답 구조는 `./server/gradlew -p server integrationTest --tests '*FrontendZodSchemaContractTest'`로 확인합니다.
- 라우트·인증·BFF·사용자 흐름 변경은 E2E로 검증합니다. [테스트 가이드](../development/test-guide.md)에서 독립된 MySQL 스키마, 포트, Chromium 준비 조건을 확인합니다. 화면 변화는 관련 경로를 직접 열거나 브라우저 테스트로 확인합니다.
