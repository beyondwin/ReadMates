# 테스트 가이드

ReadMates 테스트는 frontend lint/typecheck/unit/build, Playwright E2E, backend Gradle lane, 공개 릴리즈 후보 점검, 배포 smoke로 나뉩니다.

`.github/workflows/ci.yml`의 주요 job:

| Job | 내용 |
| --- | --- |
| `scripts` | agent guidance, deploy workflow contract, Flyway 불변성, ShellCheck, AI PII/설정, Prometheus/Tempo/Grafana 검증 |
| `public-release` | 공개 후보 build + scanner |
| `frontend` | Node.js 24 + `pnpm@11.13.1`로 lint, typecheck, `test:coverage`, build, Zod fixture freshness |
| `frontend-visual-regression` | `pnpm test:ct:docker` |
| `design-system` | `pnpm design:check` |
| `backend` | JDK 25로 `./scripts/server-ci-check.sh` (unit, architecture, ktlint, detekt, JaCoCo) |
| `backend-integration` | `./gradlew integrationTest` (Testcontainers) |
| E2E | MySQL service + Playwright 4개 shard |

- 검증은 변경 surface와 위험도에 맞춰 고릅니다.
- 완료 보고에는 실행한 명령, 실패·스킵한 명령과 이유, 남은 리스크를 남깁니다. 실패한 검증을 완료로 적지 않습니다.
- 배포 smoke 결과는 운영 상태일 수 있으니 결과 전문, 운영 domain, provider 응답을 문서나 Git에 붙이지 않습니다.
- 로컬 `pnpm` 버전이 다르거나 CI parity가 필요하면 `corepack pnpm --dir front ...`로 실행합니다. `corepack`이 PATH에 없으면 `npx --yes corepack@0.35.0 pnpm --dir front ...`를 씁니다.

## Pre-Push Aggregate

CI에서 자주 실패하는 게이트를 로컬에서 먼저 묶어 확인할 때는 아래 스크립트를 사용합니다.

```bash
./scripts/pre-push-check.sh
```

기본 모드는 agent guidance·deploy workflow contract 검사, `git diff --check`, frontend lint·typecheck·coverage unit test·build, Zod fixture freshness, `./scripts/server-ci-check.sh`, production AI config 검증을 실행합니다. `.github/`, `deploy/`, `design/`, `docs/`, `ops/`, `scripts/`, `AGENTS.md`, `PRODUCT.md`, `README.md`, `compose.yml`, `.env.example`, `.gitleaks.toml`이 바뀌면 공개 후보 build와 scanner도 실행합니다.

릴리즈나 태그 배포 직전에는 integration, E2E, observability 설정 검증까지 포함합니다.

```bash
./scripts/pre-push-check.sh --full --release
```

`--full`에도 디자인 시스템과 시각 회귀 검사는 포함되지 않습니다. 해당 변경에는 [디자인 시스템 검사](../../design/README.md)와 [시각 회귀 검사](#시각-회귀-컴포넌트-하니스)를 별도로 실행합니다.

명령 목록만 확인하려면 `--dry-run`을 사용합니다. Public release scanner를 수동으로 생략할 때는 `--no-release`를 쓰되, release-sensitive 경로 변경에서는 완료 보고에 생략 이유를 남깁니다.

## Frontend

의존성 설치:

```bash
corepack pnpm install --frozen-lockfile
```

루트 pnpm workspace가 `front`, `design/system`, `design/docs`를 함께 관리합니다. Frontend 명령은 `pnpm --dir front ...` 형태입니다.

Lint:

```bash
pnpm --dir front lint
```

Unit test:

```bash
pnpm --dir front test
```

Vitest는 `front/vitest.config.ts`의 project split으로 순수 Node 단위 테스트와 `jsdom`/React/BFF 성격 테스트를 나눠 실행합니다. 새 테스트를 추가할 때 DOM, Web API, Testing Library가 필요하면 `jsdom` project include 대상에 두고, 순수 model/contract 계산이면 Node project에 남깁니다.

신규 단위 테스트는 source 파일 옆에 `*.test.{ts,tsx}` 형식으로 co-locate합니다(예: `features/host/ui/host-foo.tsx` → `features/host/ui/host-foo.test.tsx`). `vitest.config.ts`의 `include`가 `src/**/*.test.{ts,tsx}`, `features/**/*.test.{ts,tsx}`, `shared/**/*.test.{ts,tsx}`와 기존 `tests/unit/**`를 모두 매치합니다. `functions/`에 나란히 둔 테스트는 수집되지 않으므로 `front/tests/unit/`에 둡니다. 서버는 `readmates.frontend.fixtures.dir`로 `front/tests/unit/__fixtures__/`를 참조합니다. 새 fixture가 서버에서도 사용되는 경우에만 `tests/unit/__fixtures__/`에 둡니다.

Coverage 게이트:

```bash
pnpm --dir front test:coverage
```

`@vitest/coverage-v8` threshold는 lines 80, statements 79, functions 80, branches 75입니다(`front/vitest.config.ts`). CI frontend job이 이 게이트를 강제하고 `front-coverage` artifact를 올립니다. 올릴 때는 안정 측정치에서 2pp를 뺀 정수로 정합니다.

Frontend unit suite에는 `front/tests/unit/frontend-boundaries.test.ts`도 포함됩니다. 이 테스트는 route-first 구조의 shared/feature/model/route/ui import 경계, `shared/ui`의 `src/app` import 금지, 제거된 `shared/api/readmates` compatibility import, `ui`가 있는 feature의 `components` public import 금지, route-owned action type 노출 여부를 확인합니다. Legacy boundary exception 목록은 비어 있어야 합니다.

공유 응답 계약이 바뀌면 Zod 스키마와 `front/scripts/export-zod-fixtures.ts`의 예시를 함께 확인합니다. CI frontend job은 아래 명령으로 예시와 추적된 JSON이 일치하는지 검사합니다.

```bash
pnpm --dir front zod:export-fixtures
git diff --exit-code front/tests/unit/__fixtures__/zod-schemas/
```

새 JSON은 `git status --short -- front/tests/unit/__fixtures__/zod-schemas/`에서도 확인합니다. 실제 서버 응답과 공유 예시의 키 구조는 Docker가 필요한 `./server/gradlew -p server integrationTest --tests '*FrontendZodSchemaContractTest'`로 대조합니다.

Frontend 경계만 빠르게 확인하려면 Vitest를 직접 실행합니다.

```bash
pnpm --dir front exec vitest run tests/unit/frontend-boundaries.test.ts
```

BFF/OAuth proxy header forwarding을 바꿨다면 Cloudflare Functions unit test를 먼저 실행합니다. 이 테스트는 browser-supplied internal header를 trusted BFF/server-derived 값으로 덮어쓰는지, `_shared/proxy.ts` helper가 upstream response의 internal `x-readmates-*` header를 제거하는지, OAuth proxy의 forwarded header policy가 authorization start와 callback에서 드리프트하지 않는지 확인합니다.

```bash
pnpm --dir front exec vitest run tests/unit/cloudflare-bff.test.ts tests/unit/cloudflare-oauth-proxy.test.ts
```

Production build:

```bash
pnpm --dir front build
```

`build`는 `vite build`로 배포 번들을 생성합니다. 전체 TypeScript 검사는 별도 `typecheck` 스크립트(`tsc --noEmit --incremental false`)가 담당합니다. lint·Vitest·build 성공만으로 타입 검사 성공을 대신하지 않습니다.

```bash
pnpm --dir front typecheck
```

`typecheck`는 CI frontend job, `Deploy Front`, `pre-push-check.sh`의 필수 게이트입니다. 2026-10-28 정리에서 기존 238건(74파일)의 타입 오류를 0건으로 해소했습니다. 주요 수정은 React 19 JSX·ref, Router 8 loader 인자, Vitest mock·CT locator/plugin 타입 정합성, 실제 API/read-view 계약과 fixture의 필수 필드, Workers 모듈 타입과 nullable 상태 좁히기입니다. 검사 제외나 광범위한 cast 없이 코드·테스트 계약을 맞췄습니다.

## Lighthouse Diagnostic

Lighthouse 진단은 CI gate가 아닌 품질 기준선입니다. Public, member, host, platform-admin dev-seed route를 검사하고 `.tmp/lighthouse/`에 결과를 남깁니다. Route 진입 실패와 Lighthouse finding을 구분합니다.

작은 smoke부터 실행합니다.

```bash
pnpm --dir front lighthouse:diagnose -- --group public --limit 2
pnpm --dir front lighthouse:diagnose -- --group member --limit 1
```

Playwright E2E와 같은 로컬 MySQL, Spring dev profile, Vite 경로가 정상이면 전체 desktop baseline을 실행합니다.

```bash
pnpm --dir front lighthouse:diagnose
```

결과의 `summary.md`, `findings.json`으로 후속 작업 범위를 정합니다.

## Playwright E2E

```bash
pnpm --dir front test:e2e
```

`front/playwright.config.ts`는 E2E 실행 중 backend와 frontend dev server를 함께 띄웁니다.

화면 준비와 URL 변경을 구분합니다. 네이티브 링크로 문서를 다시 여는 archive 탐색은 URL이 바뀐 뒤에도 loader의 네 API 응답을 기다리므로, `waitForArchiveListResponses`를 클릭 전에 등록하고 성공 응답의 본문 수신까지 확인한 뒤 활성 탭을 검증합니다. 응답을 보류하는 회귀 테스트가 이 순서를 고정합니다. `translateY` 애니메이션 중 최소 카드 높이는 소수점 오차가 있는 `getBoundingClientRect().height` 대신 CSS `min-height`와 `offsetHeight`로 확인하고, 위치·겹침은 계속 실제 화면 좌표로 검증합니다.

E2E와 다른 로컬 서버를 동시에 실행할 때는 데이터베이스와 포트 외에 Gradle 빌드 출력도 분리합니다. 실행 중인 `bootRun`과 같은 `server/build`에서 클래스를 다시 만들면 아직 읽지 않은 클래스가 누락돼 요청이 500으로 실패할 수 있습니다. 이 경우 서버 로그에서 `NoClassDefFoundError`를 확인하고 별도 작업 디렉터리에서 실행하거나 빌드가 끝난 뒤 해당 테스트 서버를 다시 시작합니다.

로컬 전체 E2E는 호스트가 깨어 있는 동안 실행합니다. 제한 시간이 30초인 테스트가 수분 뒤 종료된다면 OS 절전 기록부터 확인하고, 절전이 섞인 실행은 완료 근거로 사용하지 않습니다. 실패 추적이 필요하면 `--retries=0 --trace=retain-on-failure`로 다시 실행해 실제 요청과 화면 전환을 확인합니다.

- 기본 frontend port는 `PLAYWRIGHT_PORT`가 없으면 `3100`입니다.
- 기본 backend origin은 `READMATES_API_BASE_URL`이 없으면 `http://127.0.0.1:18080`입니다.
- `READMATES_E2E_DB_NAME`이 없으면 E2E database 이름은 현재 운영 migration과 dev seed SQL 내용의 fingerprint를 붙인 `readmates_e2e_<hash>` 형태로 정합니다. migration 파일이 바뀌면 기본 schema 이름도 바뀌므로 오래된 로컬 `readmates_e2e` schema의 Flyway checksum history가 기본 명령을 막지 않습니다.
- E2E backend의 Actuator management port는 `READMATES_MANAGEMENT_PORT=0`으로 실행해 로컬 `8081` 점유 상태와 충돌하지 않게 합니다. Playwright readiness는 여전히 backend API origin의 `/internal/health`를 기준으로 확인하므로 backend startup failure는 숨기지 않습니다.
- E2E backend는 `SPRING_PROFILES_ACTIVE=dev`, `READMATES_FLYWAY_LOCATIONS=classpath:db/mysql/migration,classpath:db/mysql/dev`, BFF secret placeholder, IP hash base secret placeholder로 실행됩니다. 이는 non-production blank IP hash secret도 명시 opt-in 없이는 실패하는 server validation과 맞춥니다.
- 테스트에서 운영 migration 경로를 지정할 때도 `classpath:db/mysql/migration`을 사용합니다. `dev` profile 또는 E2E seed가 필요한 경우에만 `classpath:db/mysql/dev`를 뒤에 추가합니다.
- E2E database 연결은 `READMATES_E2E_DB_HOST`, `READMATES_E2E_DB_PORT`, `READMATES_E2E_DB_USER`, `READMATES_E2E_DB_PASSWORD`, `READMATES_E2E_DB_NAME`으로 조정할 수 있습니다. 공개 문서에서는 정확한 로컬 DB 이름 대신 placeholder를 사용합니다.
- Playwright config는 `mysql` CLI로 E2E database를 생성하므로 로컬 MySQL server와 MySQL client가 필요합니다. E2E user에 `CREATE DATABASE` 권한이 없다면 admin 계정으로 별도 E2E schema를 미리 만들고 해당 schema에만 E2E user 권한을 부여한 뒤 `READMATES_E2E_DB_NAME`으로 지정합니다. 직접 지정한 기존 schema에서 Flyway checksum mismatch가 나면 `repair`나 drop 대신 `READMATES_E2E_DB_NAME`을 비우거나 새 schema 이름을 지정하는 편이 안전합니다.

기본 Playwright worker 수는 seeded database state를 공유하는 현재 E2E 흐름 때문에 1로 유지합니다. state isolation을 확인한 뒤 병렬 실행을 실험할 때만 명시적으로 opt-in합니다.

```bash
PLAYWRIGHT_WORKERS=2 pnpm --dir front test:e2e
```

반복 실행에서 database cleanup 충돌이 없다는 증거가 쌓이기 전에는 worker 병렬화를 기본값으로 바꾸지 않습니다.

기본 `compose.yml`의 MySQL을 쓴다면 먼저 실행합니다.

```bash
docker compose up -d mysql
```

다른 MySQL을 쓴다면 E2E 환경 변수를 맞춥니다.

```bash
READMATES_E2E_DB_HOST=127.0.0.1 \
READMATES_E2E_DB_PORT=3306 \
READMATES_E2E_DB_USER='<e2e-db-user>' \
READMATES_E2E_DB_PASSWORD='<e2e-db-password>' \
READMATES_E2E_DB_NAME='<e2e-db-name>' \
pnpm --dir front test:e2e
```

`front/tests/e2e/dev-login-session-flow.spec.ts`는 호스트가 `DRAFT` 세션을 만들고 게스트 접근을 `GUEST_READABLE`로 바꾼 뒤(`/access-scope`), 멤버 홈 표시와 `OPEN` 전환을 검증합니다. `CLOSED`/`PUBLISHED` lifecycle은 backend DB test와 frontend unit test가 더 촘촘히 봅니다.

Member/host reading-loop route smoke:

```bash
pnpm --dir front test:e2e -- tests/e2e/dev-login-session-flow.spec.ts
```

세션 기록 JSON 가져오기 흐름은 frontend model unit test와 backend DB integration test가 1차 검증합니다.

```bash
pnpm --dir front exec vitest run features/host/model/session-import-model.test.ts
./server/gradlew -p server integrationTest --tests com.readmates.sessionimport.api.HostSessionImportControllerDbTest
```

멤버 표시 이름과 권한 경계만 빠르게 확인하려면 관련 E2E spec을 직접 지정할 수 있습니다.

```bash
pnpm --dir front test:e2e -- member-profile-permissions
```

플랫폼 admin today 화면만 확인하려면 아래 spec을 씁니다. Public-safe route mock으로 OWNER의 queue 흐름과 SUPPORT의 mutation 차단을 검증합니다.

```bash
pnpm --dir front test:e2e -- tests/e2e/admin-today.spec.ts
```

화면 증거(desktop/mobile screenshot)가 필요할 때:

```bash
pnpm --dir front test:e2e -- tests/e2e/admin-analytics.spec.ts
pnpm --dir front test:e2e -- tests/e2e/host-club-operations.spec.ts
pnpm --dir front test:e2e -- tests/e2e/member-reading-momentum.spec.ts
```

Public-safe mock이나 dev fixture로 Playwright `test-results`에 screenshot을 남깁니다. 이 파일은 증거용이며 커밋하지 않습니다.

## 시각 회귀 (컴포넌트 하니스)

**목적:** `shared/ui` primitive의 렌더링 회귀를 화면 흐름 E2E와 분리해, 컴포넌트 단위 스냅샷으로 빠르게 잡습니다. 위의 host/member/admin visual evidence가 화면 흐름 증거(커밋하지 않는 산출물)인 것과 달리, 컴포넌트 하니스의 baseline 스냅샷은 Git에 커밋해 회귀 게이트로 사용합니다.

**Route-critical UI coverage:** shared primitive baseline은 작은 UI 부품을 보호하고, feature-level CT baseline은 route에서 반복적으로 깨지기 쉬운 운영/공개 UI 조각을 보호합니다. 예를 들어 호스트 클로징 보드와 공개 기록 목록은 스냅샷으로, 모바일 헤더와 프로필 편집 대화상자는 화면 폭에 따른 배치와 동작으로 검증합니다. Route loader, auth guard, BFF proxy, BrowserRouter ordering은 CT가 아니라 route test 또는 E2E로 확인합니다.

**설정 파일:** `front/playwright-ct.config.ts`. E2E용 `front/playwright.config.ts`와 별개이며, backend나 frontend dev server를 띄우지 않습니다(`@playwright/experimental-ct-react`가 컴포넌트를 직접 렌더).

**테스트 위치:** `front/playwright-ct.config.ts`는 `front/` 아래의 `**/*.ct.tsx`를 수집합니다. 공용 UI는 `shared/ui/`, 기능별 화면은 `features/`의 해당 소스 옆에 둡니다. `.ct.tsx` 확장자라 Vitest `*.test.{ts,tsx}`나 E2E `tests/e2e/**`와 충돌하지 않습니다.

**스냅샷 경로:** baseline은 `front/__screenshots__/shared/ui/` 또는 `front/__screenshots__/features/` 아래에 생성되며 커밋 대상입니다(`testDir="."`). Shared primitive는 ReadmatesBrandMark, BookCover, AvatarChip, MobileHeader, TopNav 등을 덮고, feature-level baseline은 host/admin/public route-critical UI 조각을 덮습니다.

**명령:**

```bash
pnpm --dir front test:ct
pnpm --dir front test:ct:docker
pnpm --dir front test:ct:update
pnpm --dir front test:ct:update:docker
```

- `test:ct`는 host renderer 차이를 만들지 않도록 `test:ct:docker`에 위임합니다. snapshot update flag를 사용하지 않습니다.
- `test:ct:docker`는 macOS/renderer drift 회피용 검증 명령입니다. `front/scripts/run-ct-docker.ts`가 루트 `package.json`의 `packageManager`를 읽고 Docker 컨테이너 안에서 Corepack으로 같은 pnpm을 활성화한 뒤 Playwright CT를 실행합니다. 이 명령은 snapshot을 갱신하지 않습니다.
- `test:ct:update`는 실수로 host renderer baseline을 만들지 않도록 `test:ct:update:docker`에 위임합니다.
- `test:ct:update:docker`가 baseline 생성의 **유일한 정규 경로**입니다. 같은 helper에 `--update`를 넘겨 `mcr.microsoft.com/playwright:v1.62.1-jammy` 이미지 안에서 실행합니다.
- 앱은 Pretendard 가변 웹폰트를 자체 번들링합니다. CT는 production `body` class의 computed family와 실제 `Pretendard Variable` face 로드를 함께 검증해 macOS/Linux system font fallback 차이를 차단합니다. 배포 폰트에 동반되는 SIL OFL 1.1 사본은 `front/public/licenses/Pretendard-OFL-1.1.txt`에 있으며 production build에도 그대로 복사됩니다.

Docker CT는 repository를 `/work`에 mount하되 root `node_modules`, `front/node_modules`, pnpm store를 Docker named volume으로 분리합니다. 그래서 Linux optional dependency install이 host `node_modules`를 덮어쓰는 일을 피합니다. Docker volume이 오래되어 의존성 상태가 의심되면 다음처럼 CT 전용 volume만 지웁니다.

```bash
docker volume rm readmates-ct-root-node-modules readmates-ct-front-node-modules readmates-ct-pnpm-store
```

**darwin(macOS) 제약:** macOS host Chromium은 같은 웹폰트라도 Linux와 픽셀 안티앨리어싱이 다르고, Vite 8의 `@rolldown/binding-darwin-arm64` 네이티브 바인딩 상태에 따라 CT suite가 부팅하지 못할 수도 있습니다. 따라서 정규 검증과 baseline 생성은 모두 **Docker 경로**를 사용합니다. `test:ct`와 `test:ct:update`도 각각 Docker 명령에 위임하므로 macOS/Linux에서 같은 판정 기준을 사용합니다.

**flake 정책:** 화면 크기는 각 테스트의 `page.setViewportSize` 또는 Playwright 프로젝트 설정을 따릅니다. 스냅샷 비교 시 애니메이션과 caret을 숨기고 `maxDiffPixelRatio: 0.02`를 적용합니다. baseline update는 package script가 Docker renderer로만 연결합니다.

**CI gate:** `.github/workflows/ci.yml`의 `frontend-visual-regression` job은 CI를 수동 실행할 때 `pnpm test:ct:docker`를 실행합니다([ADR-0093](adr/0093-manual-ci-dispatch.md)). 이 job은 baseline을 갱신하지 않고 drift만 검증하며, 실패 시 `front/test-results`와 `front/playwright-report`를 artifact로 업로드합니다. 의도한 UI 변경이면 먼저 product diff를 리뷰한 뒤 Docker update command로 PNG baseline을 갱신하고, 의도하지 않은 diff면 UI/fixture를 고칩니다.

**Public release safety:** `front/__screenshots__`는 repo에 커밋되는 regression baseline이지만 clean public release candidate에는 포함하지 않습니다. CT baseline 경로, release candidate copy rule, public scanner rule을 바꾸면 아래 명령으로 screenshot exclusion이 유지되는지 확인합니다.

```bash
./scripts/build-public-release-candidate.sh
./scripts/public-release-check.sh .tmp/public-release-candidate
```

**experimental API 주의:** `@playwright/experimental-ct-react`는 experimental이고 Vite 8 / React 19 조합은 bleeding-edge입니다. 부팅이 실패하면 임시 우회를 강제하지 말고 이슈로 기록한 뒤 진행합니다.

## Backend

Backend test는 JDK 25에서 돕니다. `server/build.gradle.kts`가 Gradle `Test` JVM을 Java 25 toolchain으로 고정하므로, 로컬 JDK를 찾지 못하면 JDK 25를 설치하거나 `JAVA_HOME`을 맞춥니다.

Backend PR-level gate와 full Testcontainers lane:

```bash
./scripts/server-ci-check.sh
./server/gradlew -p server integrationTest
```

기본 Gradle `test` task는 비활성화되어 있습니다(`enabled = false`). 태그 필터 없이 모든 테스트를 중복 실행하기 때문입니다. 그래서 `test`나 `test --tests ...`는 아무것도 실행하지 않습니다. 개별 테스트는 태그에 맞는 lane(`unitTest`, `integrationTest`, `architectureTest`)에 `--tests`를 붙여 실행합니다. `check`는 `unitTest`, `architectureTest`, ktlint, detekt, JaCoCo를 한 번씩 실행하고, integration은 Docker가 필요해 따로 호출합니다.

Backend fast lanes:

```bash
./server/gradlew -p server unitTest
./server/gradlew -p server integrationTest
./server/gradlew -p server architectureTest
```

| Lane | 대상 |
| --- | --- |
| `unitTest` | `integration`, `container`, `architecture` tag가 없는 테스트 |
| `integrationTest` | `integration` 또는 `container` tag (`@SpringBootTest`, Testcontainers) |
| `architectureTest` | `architecture` tag (ArchUnit 경계, baseline·inventory contract) |

Fast lane은 개발 중 피드백용이며 PR-level wrapper를 대체하지 않습니다.

SQL plan, API contract, query budget을 건드리는 release-risk 검토에서는 아래 lane을 명시적으로 실행합니다.

```bash
./server/gradlew -p server integrationTest \
  --tests com.readmates.contract.FrontendZodSchemaContractTest \
  --tests com.readmates.performance.ServerQueryBudgetTest \
  --tests com.readmates.performance.MySqlQueryPlanTest
```

`:unitTest`는 JUnit5 클래스 단위 병렬 + Gradle `maxParallelForks=availableProcessors()/2`(최소 1, 기본)로 실행합니다. `-PmaxForks=N`이 `READMATES_TEST_FORKS` env보다 우선합니다. Backend `Test` JVM heap은 기본 `1536m`이며, 로컬/CI 메모리 상황에 따라 `-PtestMaxHeap=2g` 또는 `READMATES_TEST_MAX_HEAP=2g`로 조정할 수 있습니다.

`:integrationTest`는 기본적으로 fork 1개로 실행합니다. `-PintegrationForks=N`이 `READMATES_INTEGRATION_TEST_FORKS` env보다 우선합니다. fork마다 테스트용 컨테이너를 따로 띄우므로 Docker 메모리가 넉넉할 때만 늘립니다. CI는 2개를 사용합니다.

PR-level quality gate는 단일 `check` task로 통합되어 있습니다.

```bash
./scripts/server-ci-check.sh
```

`check`는 다음 게이트를 한 번에 검증합니다.

- **Compiler warning**: production `compileKotlin`은 `allWarningsAsErrors`입니다. Test source warning은 gate가 아닙니다.
- **ktlint**: plugin 12.1.1 + ktlint 1.7.1. `server/config/ktlint/baseline.xml` current 171건. 자동 정리는 `./server/gradlew -p server ktlintFormat`.
- **detekt**: 2.0.0-alpha.5 + `server/config/detekt/detekt.yml`. `baseline.xml` current 437건 + retired 24건 = approved 461건. v2.5.0에서 rule threshold를 완화했지만(`LongMethod` 100, `LargeClass` 1000 등) baseline은 바꾸지 않았습니다.
- **JaCoCo**: `unitTest`가 만든 `build/jacoco/unitTest.exec`로 LINE `COVEREDRATIO` 최소 0.43을 강제합니다.
- **Architecture no-growth**: `server/config/architecture/boundary-import-baseline.txt`(current 0)와 `feature-dependency-baseline.txt`(current 37)는 현재 source inventory와 정확히 같아야 합니다. current + retired는 approved seed(39, 41)를 겹침 없이 나눕니다.

Debt를 없앨 때는 source를 고치고, 같은 변경에서 current baseline의 identity를 지우고, retired ledger에 그대로 옮깁니다. Retired identity 삭제와 approved seed 증가는 허용하지 않습니다.

CI backend job은 `./scripts/server-ci-check.sh` 한 번만 호출하고 report artifact는 항상 올립니다.

`integrationTest`는 Testcontainers로 MySQL/Redis/Kafka를 직접 띄우므로 Docker가 필요하고, `docker compose up`을 먼저 할 필요는 없습니다. Colima socket이 있고 Docker env가 비어 있으면 Gradle이 `DOCKER_HOST`와 `TESTCONTAINERS_DOCKER_SOCKET_OVERRIDE`를 설정합니다.

### Flyway migration 불변성

Production migration은 repository history gate와 Flyway runtime checksum을 함께 검증합니다. 전자는 명시한 base의 merge base에 있던 SQL과 현재 index/worktree를 비교해 수정·삭제·rename·이동, 잘못된 catalog와 불완전한 history를 merge 전에 fail closed로 차단합니다. 후자는 이미 적용된 database의 `flyway_schema_history` checksum mismatch를 startup에 거부합니다.

로컬에서는 complete Git history와 trusted base ref를 사용합니다. `--self-test`는 Git repository나 network 없이 실행할 수 있고 clean public release candidate에서도 같은 entry point를 검증합니다.

```bash
python3 -B scripts/check-flyway-migration-immutability.py --self-test
python3 -B scripts/check-flyway-migration-immutability.py \
  --check-workflow .github/workflows/ci.yml
python3 -B scripts/check-flyway-migration-immutability.py \
  --base-ref <trusted-base-ref>
```

`pre-push-check.sh`는 `READMATES_PRE_PUSH_BASE`(기본 `origin/main`)를 기준으로 이 비교를 실행합니다. CI는 수동 실행만 하며([ADR-0093](adr/0093-manual-ci-dispatch.md)) scripts job만 `fetch-depth: 0`을 사용합니다. 수동 실행은 기본값 없는 필수 input `flyway_base_ref`를 기준으로 삼습니다. 브랜치에서는 `origin/main`, `main`에서는 직전 release tag를 넘깁니다. 기준이 checkout한 commit과 같거나 ref 이름 형식이 아니면 실패합니다. Workflow는 pull request의 `github.event.pull_request.base.sha`와 push의 `github.event.before` 분기도 유지합니다. Push before가 all-zero이면 local `HEAD^`가 실제로 resolve될 때만 fallback하고, 빈 값·unresolved base·missing merge base·shallow history는 검사 생략이 아니라 실패입니다. 실패 증거는 violation category, repository-relative path, exact merge-base와 다음 허용 version으로 제한하며 SQL 본문과 로컬 절대 경로는 출력하지 않습니다.

Runtime evidence는 `integrationTest` lane에서 봅니다. `MySqlFlywayMigrationTest`는 52개 production migration(`V1`, `V9`~`V59`)의 clean install과 populated V42/V44 schema의 upgrade를 검증합니다.

```bash
./server/gradlew -p server integrationTest \
  --tests com.readmates.support.FlywayChecksumImmutabilityTest \
  --tests com.readmates.support.MySqlFlywayMigrationTest \
  --rerun-tasks --no-build-cache --no-configuration-cache
```

Historical migration의 edit/delete/rename, `flyway repair`, baseline 증가, 낮거나 재사용한 version은 remediation이 아닙니다. Checker가 보고한 base 최고 version보다 큰 새 `V{N}__{lower_snake_case_description}.sql` forward-only migration으로 보정합니다. 이 불변성 gate 자체는 production schema를 변경하지 않습니다.

### Admin health 장애 격리

`admin.health`의 transport, executor, single-flight, stale snapshot, scheduler, metric, additive response contract를 변경하면 아래 focused lane을 먼저 실행합니다. transport test는 응답 body를 보류하는 local HTTP server를 사용하며 live Prometheus/provider를 호출하지 않습니다. scheduler, executor, frontend browser fixture도 local 또는 fake infrastructure만 사용합니다.

```bash
./server/gradlew -p server unitTest \
  --tests 'com.readmates.admin.health.*' \
  --rerun-tasks --no-build-cache --no-configuration-cache
./server/gradlew -p server architectureTest \
  --tests com.readmates.architecture.ServerArchitectureInventoryTest \
  --tests com.readmates.architecture.ServerArchitectureBoundaryTest \
  --rerun-tasks --no-build-cache --no-configuration-cache
corepack pnpm --dir front exec vitest run \
  features/platform-admin/ui/admin-health-grid.test.tsx \
  features/platform-admin/route/admin-health-route.test.tsx
corepack pnpm --dir front exec playwright test tests/e2e/admin-health.spec.ts
```

회귀 matrix는 executor 생성 전 invalid typed property의 startup failure, 실제 read timeout, caller-runs 없는 bounded-queue rejection, lazy/scheduled single-flight, timeout/error/rejection, stale last-known-good, initial unavailable와 recovery, bounded metric label, scheduler-to-input-port 방향, additive metadata/UI state를 포함해야 합니다. ship 전에는 `./scripts/server-ci-check.sh`, `./server/gradlew -p server integrationTest`, full frontend lint/test/build/E2E lane, 변경 scope에 맞는 public-release candidate check를 실행합니다.

로컬 image 재현성 검증은 `./server/gradlew -p server bootJar` 후 `docker build -t readmates-server:local server`를 사용합니다. Release workflow도 같은 `server/Dockerfile`을 사용하되 CI가 검증한 jar로 이미지를 만들고, 같은 digest를 scan한 다음 promote합니다. Java 25 test JVM은 Netty가 포함된 classpath(`ALL-UNNAMED`)의 native access를 명시적으로 허용하고 그 밖의 module에서 발생하는 illegal native access를 거절하며, `ProtobufJava25CompatibilityTest`가 제거 예정인 `sun.misc.Unsafe` 메모리 접근 없이 OTLP payload를 직렬화하는 fallback을 고정합니다.

### Fork 수와 실행 시간 비교

같은 checkout과 JDK에서 fork 수를 바꿔 `unitTest` 시간을 비교할 수 있습니다.

```bash
time ./server/gradlew -p server unitTest --rerun-tasks --no-build-cache -PmaxForks=1
time ./server/gradlew -p server unitTest --rerun-tasks --no-build-cache -PmaxForks=2
```

각 설정의 첫 실행은 예열로 제외하고, 이후 3회 이상 실행한 중앙값과 범위를 비교합니다. 테스트 성공 여부, JDK, CPU, 메모리와 함께 기록하고 다른 빌드와 동시에 측정하지 않습니다. 이 명령은 task 재실행과 build-cache 사용 여부를 제어하며, 의존성·OS cache까지 비우는 완전한 cold 측정은 아닙니다. 기존 daemon이나 사용자 공용 Gradle cache를 삭제할 필요는 없습니다. 로컬 측정 로그는 무시되는 `.tmp/` 아래에 둡니다.

### Testcontainers 재사용 (로컬 전용)

MySQL / Redis / Kafka Testcontainer는 모두 `withReuse(true)`로 표시되어 있어, 개발자가 한 번 옵트인하면 후속 backend test 실행에서 컨테이너 시작 단계를 건너뜁니다. 다음 줄을 추가해 활성화합니다.

```bash
echo "testcontainers.reuse.enable=true" >> ~/.testcontainers.properties
```

이 설정은 holder 머신 단위라 CI에는 영향이 없습니다(매 runner가 새 환경). 컨테이너 상태가 stale로 의심되면 다음으로 수동 정리합니다.

```bash
docker rm -f $(docker ps -a --filter "label=org.testcontainers.session-id" -q)
```

## Notification Operations

알림 event outbox, Kafka relay/consumer, OCI Email Delivery adapter 설정, retry delay 설정, 운영 metrics, host dashboard/notification operations UI, 멤버 알림 설정과 알림함을 바꿨다면 아래 targeted command를 먼저 실행합니다. Kafka notification integration test는 Testcontainers Kafka를 사용하므로 Docker 또는 Colima가 실행 중이어야 합니다.

```bash
./server/gradlew -p server unitTest --tests 'com.readmates.notification.*'
./server/gradlew -p server integrationTest --tests 'com.readmates.notification.*'
./server/gradlew -p server integrationTest --tests com.readmates.archive.api.MemberArchiveReviewControllerTest
./scripts/server-ci-check.sh
./server/gradlew -p server integrationTest
pnpm --dir front exec vitest run tests/unit/host-dashboard.test.tsx
pnpm --dir front exec vitest run tests/unit/host-notifications.test.tsx
pnpm --dir front exec vitest run tests/unit/host-session-notifications.test.tsx
pnpm --dir front exec vitest run tests/unit/member-notifications.test.tsx
pnpm --dir front exec vitest run tests/unit/my-page.test.tsx
pnpm --dir front lint
```

수동 알림 발송의 세션 선택, preview/confirm, duplicate resend, 멤버별 포함/제외, in-app 수신 확인까지 바꿨다면 아래 E2E spec도 함께 확인합니다. 이 spec은 Playwright가 띄우는 dev backend와 E2E MySQL schema가 필요합니다.

```bash
pnpm --dir front test:e2e -- manual-notifications
```

## Redis-Backed Server Features

Redis-backed 기능은 Redis가 꺼진 기본 상태와 Redis가 켜진 adapter test 양쪽에서 확인합니다.

```bash
./scripts/server-ci-check.sh
./server/gradlew -p server integrationTest
pnpm --dir front test:e2e
```

Targeted Redis adapter test는 Testcontainers Redis를 직접 띄우므로 수동 Redis server가 필요하지 않습니다. Testcontainers가 로컬 `localhost`를 반환하면 test helper는 Redis URL host를 `127.0.0.1`로 정규화해 IPv6 localhost에서 다른 로컬 서비스와 port가 겹치는 flake를 피합니다. Rate limit, auth session cache, public cache, notes cache, read-cache invalidation을 바꾸면 관련 `Redis*AdapterTest`, application cache test, `ServerArchitectureBoundaryTest`를 함께 확인합니다.

`ServerArchitectureBoundaryTest`는 inbound adapter가 legacy repository, `JdbcTemplate`, outbound adapter에 직접 의존하지 않는지, application package가 adapter·Spring JDBC/DAO·Spring Web/HTTP에 의존하지 않는지 확인합니다. `ServerArchitectureInventoryTest`는 boundary/feature baseline을 현재 source와 대조합니다. Application service에서는 `ResponseStatusException`, `HttpStatus` 대신 feature error를 던지고 `adapter.in.web`에서 매핑합니다. 세션/노트 쓰기 흐름을 바꿨다면 아래를 먼저 실행합니다.

```bash
./server/gradlew -p server architectureTest \
  --tests com.readmates.architecture.ServerArchitectureBoundaryTest
./server/gradlew -p server unitTest \
  --tests com.readmates.auth.adapter.in.security.CurrentMemberArgumentResolverTest \
  --tests com.readmates.session.application.service.SessionMemberWriteServiceTest
./server/gradlew -p server integrationTest \
  --tests com.readmates.session.api.CurrentSessionControllerDbTest \
  --tests com.readmates.session.api.HostSessionControllerDbTest \
  --tests com.readmates.session.api.HostDashboardControllerTest \
  --tests com.readmates.note.api.MemberActionControllerDbTest
```

목록 조회, archive/notes/host/public detail query, 또는 cursor pagination SQL을 수정했다면 query budget과 EXPLAIN guardrail을 먼저 확인합니다. `ServerQueryBudgetTest`는 주요 HTTP flow의 query 수가 관찰된 budget을 넘지 않는지 확인하고, `MySqlQueryPlanTest`는 핵심 목록/detail SQL이 의도한 index plan을 유지하는지 확인합니다.

Notes feed 대용량 검증은 `LargeReadPathFixture`의 합성 데이터를 씁니다. 성능 점수가 아니라 N+1, index 유실, 첫 page 급격한 회귀를 잡는 용도입니다.

```bash
./server/gradlew -p server integrationTest \
  --tests com.readmates.performance.ServerQueryBudgetTest \
  --tests com.readmates.performance.MySqlQueryPlanTest
```

`ServerQueryBudgetTest`는 admin analytics overview(`/api/admin/analytics/overview?window=30d`)의 query 수도 고정합니다.

Host closing board(`/api/host/sessions/{sessionId}/closing-status`, `sessionclosing`, closing board UI, admin closing-risk link)를 바꿨다면 query budget, EXPLAIN, CT baseline을 함께 확인합니다.

```bash
./server/gradlew -p server integrationTest \
  --tests com.readmates.performance.ServerQueryBudgetTest \
  --tests com.readmates.performance.MySqlQueryPlanTest
pnpm --dir front test:ct
```

`front/test-results/**`의 E2E screenshot은 커밋하지 않습니다. `front/__screenshots__/**`의 CT baseline은 Docker renderer로 만든 뒤 커밋하는 regression gate입니다.

멤버 프로필이나 표시 이름 검증을 수정했다면 아래 focused command로 controller, application, migration 경계를 먼저 확인할 수 있습니다.

```bash
./server/gradlew -p server integrationTest \
  --tests com.readmates.auth.api.MemberProfileControllerTest \
  --tests com.readmates.auth.api.HostMemberApprovalControllerTest \
  --tests com.readmates.support.MySqlFlywayMigrationTest
```

세션 공개 범위, 예정 세션, `OPEN -> CLOSED -> PUBLISHED` lifecycle, 공개 기록 노출을 수정했다면 아래 focused command가 가장 빠른 1차 확인입니다.

```bash
./server/gradlew -p server unitTest \
  --tests com.readmates.session.application.service.HostSessionServicesTest
./server/gradlew -p server integrationTest \
  --tests com.readmates.session.api.HostSessionControllerDbTest \
  --tests com.readmates.session.api.HostSessionBffSecurityTest \
  --tests com.readmates.session.api.HostDashboardControllerTest \
  --tests com.readmates.publication.api.PublicControllerDbTest \
  --tests com.readmates.archive.api.ArchiveControllerDbTest \
  --tests com.readmates.archive.api.ArchiveAndNotesDbTest \
  --tests com.readmates.support.MySqlFlywayMigrationTest \
  --tests com.readmates.support.ReadmatesMySqlSeedTest
```

알림 이메일 템플릿 copy, subject, club name 렌더링, HTML preview를 수정했다면 아래 focused command로 순수 템플릿 테스트와 preview report 생성을 먼저 확인합니다. Report는 테스트 산출물이며 Git에 커밋하지 않습니다.

```bash
./server/gradlew -p server unitTest \
  --tests com.readmates.notification.application.model.NotificationEmailTemplatesTest \
  --tests com.readmates.notification.application.model.NotificationEmailTemplatePreviewTest
```

## 공개 릴리즈 후보 점검

공개 저장소로 낼 수 있는 후보 tree를 만들고 검사합니다.

```bash
./scripts/build-public-release-candidate.sh
./scripts/public-release-check.sh .tmp/public-release-candidate
```

현재 private working tree를 직접 검사할 수도 있습니다.

```bash
./scripts/public-release-check.sh
```

Release helper script의 scanner pattern을 바꿨다면 fixture 검증도 실행합니다.

```bash
./scripts/verify-public-release-fixtures.sh
```

세부 정책은 [공개 저장소 보안 문서](../deploy/security-public-repo.md)와 [scripts 문서](../../scripts/README.md)를 참고합니다. 이 검사는 secret/path 실수를 줄이는 guardrail이며, 운영 secret rotation이나 GitHub 공개 전환을 대신하지 않습니다.

## 배포 연동 Smoke

배포 후 Cloudflare Pages marker와 OAuth start redirect URI를 실제 배포 origin에 대해 확인합니다. Secret은 필요 없지만 결과는 운영 상태이므로 문서나 Git에 붙이지 않습니다.

```bash
READMATES_SMOKE_BASE_URL=https://<pages-origin> \
READMATES_SMOKE_AUTH_BASE_URL=https://<pages-origin> \
./scripts/smoke-production-integrations.sh
```

Primary auth domain이나 registered club host도 확인할 때:

```bash
READMATES_SMOKE_BASE_URL=https://<pages-origin> \
READMATES_SMOKE_AUTH_BASE_URL=https://<primary-domain> \
READMATES_SMOKE_CLUB_HOST=https://<registered-club-host> \
./scripts/smoke-production-integrations.sh
```

`READMATES_SMOKE_STRICT_GOOGLE=true`는 Google 응답 본문에서 `redirect_uri_mismatch`를 추가로 찾으려는 옵션입니다. Google 로그인 화면 응답은 계정 상태와 지역에 따라 달라질 수 있으므로 기본 판정은 ReadMates가 생성한 provider redirect URL의 `redirect_uri`를 기준으로 합니다.

## 권장 확인 순서

작은 frontend 변경:

```bash
pnpm --dir front lint
pnpm --dir front test
pnpm --dir front build
```

인증, route, BFF, 화면 흐름 변경:

```bash
pnpm --dir front lint
pnpm --dir front test
pnpm --dir front build
pnpm --dir front test:e2e
```

Backend API, authorization, database 변경:

```bash
./scripts/server-ci-check.sh
./server/gradlew -p server integrationTest
pnpm --dir front test:e2e
```

공개 배포 또는 public repo 후보 점검:

```bash
./scripts/build-public-release-candidate.sh
./scripts/public-release-check.sh .tmp/public-release-candidate
```

Release baseline:

```bash
./scripts/server-ci-check.sh
./server/gradlew -p server integrationTest
pnpm --dir front lint
pnpm --dir front test
pnpm --dir front build
```

배포 후 OAuth/domain 연동 점검:

```bash
READMATES_SMOKE_BASE_URL=https://<pages-origin> \
READMATES_SMOKE_AUTH_BASE_URL=https://<pages-origin> \
./scripts/smoke-production-integrations.sh
```

## 선택형 로컬 회고 검사

[두 발언의 AI 해석](adr/0092-local-reflection-insight.md)은 기본으로 꺼져 있습니다. 로컬에서 재현할 때는 합성 데이터만 사용합니다.

1. API와 같은 기기에 `qwen2.5:latest`가 준비된 Ollama를 루프백에서 `OLLAMA_NO_CLOUD=1`로 실행합니다. 앱은 모델을 내려받지 않습니다.
2. API에 `READMATES_REFLECTION_ENABLED=true`를 설정합니다. 포트를 바꿨다면 `READMATES_REFLECTION_PORT`에 지정합니다. 기본값은 `11434`입니다.
3. 같은 클럽의 두 모임에 참석해 두 발언 연결을 수락한 개발 계정으로 내 공간의 대화의 변화를 엽니다. 발언 확인 단계까지 요청이 없고, 직접 요청하면 질문 하나와 양쪽 원문에서 가져온 근거가 보이는지 확인합니다. 인용문 일치와 질문 형식을 통과한 경우에도 원문에 없는 감정이나 인과관계를 보태지 않았는지 직접 검토합니다. 닫거나 회차를 변경하면 결과가 사라져야 합니다.
4. 모델을 사용할 수 없을 때에도 개인 회고를 편집할 수 있는지 확인합니다. 기능을 끄고 다시 실행하면 AI 요청 버튼이 사라집니다.
5. 발언을 연결한 회차가 세 개 이상인 경우 최근 두 회차와 다른 조합을 고릅니다. 피드백 원문이나 하단 링크를 연 뒤 브라우저의 뒤로 가기와 대화의 변화 링크로 각각 돌아옵니다. 두 회차는 유지되고 AI 질문은 사라져야 합니다. 연결을 철회한 뒤에는 이전 회고가 보이면 안 됩니다.

## 선택형 외부 제공자 검사

기본 검사에는 로컬 SMTP 서버와의 STARTTLS 협상, 인증, 메시지 전송과 오류 처리, 모의 Google 응답 검사가 포함됩니다. 위 회고용 로컬 모델과 아래 외부 제공자의 검증 범위는 서로 다릅니다.

기본 CI와 로컬 E2E는 실제 발송이나 유료 생성을 보증하지 않습니다. 승인된 테스트 환경에서만 아래 검사를 개별 실행합니다. 값은 문서나 실행 기록에 남기지 않습니다.

- 메일은 전용 발신함의 Spring Mail 호스트·포트·사용자명·비밀번호와 `READMATES_NOTIFICATION_SENDER_EMAIL`이 필요합니다. `READMATES_SMTP_LIVE_CONTRACT`가 true일 때만 STARTTLS로 발신 주소 자신에게 합성 메시지 한 건을 보냅니다. 발신 주소는 표시 이름을 뺀 주소 하나만, 포트는 1~65535 사이의 정수만 허용합니다. SMTP 접수까지만 확인하며 수신함 도착은 별도 확인합니다.
- Gemini는 `READMATES_AIGEN_GEMINI_API_KEY`와 유료 등급의 데이터 보관 정책 확인 및 호출 동의가 필요합니다. 두 플래그 `READMATES_AIGEN_GOOGLE_PAID_TIER_RETENTION_CONFIRMED`, `READMATES_AIGEN_LIVE_CONTRACT`가 모두 true인 경우에만 합성 JSON 응답을 요청합니다.

```bash
./server/gradlew -p server unitTest --rerun-tasks --tests '*SmtpLiveContractTest'
./server/gradlew -p server unitTest --rerun-tasks --tests '*GoogleGenAiSpringAiLiveContractTest'
```

실제 검사를 명시적으로 켠 상태에서 메일 설정이나 Gemini 키·보관 정책 확인이 누락되면 해당 검사는 전송 전에 실패합니다. Gemini 응답의 추가 필드, 중복 키와 본문 뒤의 추가 JSON도 실패로 처리합니다.

테스트 결과 XML에서 skipped 여부를 확인합니다. 생략된 검사를 성공으로 집계하지 않습니다.
