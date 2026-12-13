# ReadMates 작업 가이드

ReadMates는 초대 기반 독서모임 앱입니다. React/Vite SPA와 Cloudflare Pages Functions BFF, Kotlin/Spring Boot API, MySQL/Flyway로 구성됩니다. 공개 사이트, 클럽 게스트 앱, 멤버·호스트 공간, 플랫폼 관리 화면은 접근 범위가 다릅니다.

## 시작하기

1. [공통 실행 규칙](docs/agents/execution.md)을 읽고 수정 전에 `git status --short --branch --untracked-files=all`로 기존 작업을 확인합니다. 수정할 파일이 기존 변경과 겹치면 해당 파일의 편집을 멈추고 범위를 확인합니다. 다른 작업과 실행 중인 서비스는 보존합니다.
2. 변경할 기능과 경로를 정하고 아래 표에서 해당하는 안내를 모두 읽습니다. 하위 `AGENTS.md`가 자동으로 로드된다고 가정하지 않습니다.
3. 실제 동작과 명령은 현재 코드·테스트·마이그레이션·스크립트에서 확인합니다. 경계가 모호하면 [아키텍처](docs/development/architecture.md), 검증할 상태와 실패 사례는 [인수 기준](docs/development/acceptance-matrix.md)을 따릅니다.

| 작업 | 추가로 읽을 파일 |
| --- | --- |
| SPA, 라우트, 상태, API 클라이언트, 테스트 | [front/AGENTS.md](front/AGENTS.md), [프런트엔드](docs/agents/front.md) |
| `front/functions/` BFF·OAuth | 프런트엔드 안내 전체와 [Functions 지침](front/functions/AGENTS.md), [서버](docs/agents/server.md) |
| 서버 API, 인증, 저장소, 마이그레이션 | [server/AGENTS.md](server/AGENTS.md), [서버](docs/agents/server.md) |
| UI, 레이아웃, 문구, 접근성 | [디자인](docs/agents/design.md), [제품 맥락](PRODUCT.md), 구현 경로의 지침 |
| `design/system`, `design/docs` | [디자인](docs/agents/design.md), [패키지와 갤러리](design/README.md) |
| README, 문서, 에이전트 지침 | [문서](docs/agents/docs.md)와 설명 대상의 지침 |
| 스크립트, 공개 후보, 스캐너 | [scripts/AGENTS.md](scripts/AGENTS.md), [스크립트](scripts/README.md), [문서](docs/agents/docs.md) |
| 배포, CI, 운영 설정 | [문서](docs/agents/docs.md), [배포 지침](deploy/AGENTS.md), [배포 문서](docs/deploy/README.md), `ops/`는 [운영 문서](docs/operations/README.md)도 확인합니다. 실제 워크플로와 호출 스크립트를 대조합니다. |

경로별 점검을 미리 보려면 `python3 -B scripts/agent-preflight.py --intent change --paths front/src/app/router.tsx`를 사용합니다. 여러 경로는 `--paths`를 반복합니다. 추천 목록은 출발점이며 실제 변경 내용에 따라 검증을 추가합니다.

## 설계와 구현

- 명세·구현 계획·직접 구현 전에 [ADR 인덱스](docs/development/adr/README.md)의 Accepted·Proposed 결정을 읽고 영향을 `none`, `update`, `new`, `supersede` 중 하나로 기록합니다. 명세와 계획은 작업을 넘기기 전에 [프로젝트 지도](docs/development/project-map.md)와 [기능 단위 체크리스트](docs/development/vertical-slice-checklist.md)도 확인합니다.
- 향후 작업을 제약하는 제품·기술·디자인·운영 결정은 구현 전에 한 건씩 Proposed ADR로 남깁니다. 코드·테스트·아키텍처가 일치하면 Accepted로 바꿉니다. 기존 결정 변경은 새 ADR로 대체하고 둘 다 인덱스에 유지합니다. 일상적인 구현 세부 사항은 ADR이 필요 없습니다.
- 클럽 범위와 역할을 보존합니다. 익명 `GUEST`와 로그인한 `VIEWER`를 구분합니다. 게스트 앱 읽기(`GUEST_READABLE`)와 공개 사이트 기록 노출(`PUBLISHED` + `PUBLIC_RECORD`)은 별도로 검증합니다.

## 권한과 공개 안전

승인된 범위는 검증까지 진행하고 같은 승인을 다시 요청하지 않습니다. 다음 경우에만 해당 작업을 멈추고, 독립적으로 가능한 작업은 계속합니다.

- 비공개 데이터 접근, 파괴적 Git 작업, 커밋·푸시·PR·태그, 배포, 비밀값 교체, 운영 데이터 변경에 명시적 권한이 없습니다.
- 요청이 아키텍처와 충돌하거나 안전한 변경 범위를 정할 정보가 부족합니다.

실제 회원 정보, 비밀값, 배포 상태, 로컬 절대 경로, 비공개 도메인, OCID, 토큰 형태의 예시를 문서·테스트·커밋·답변에 남기지 않습니다. 로컬 환경이나 생성물은 필요한 범위에서만 확인합니다.

## 검증과 보고

저장소 루트에서 변경에 가장 가까운 검사부터 실행합니다. [테스트 가이드](docs/development/test-guide.md)와 [CI](.github/workflows/ci.yml)에서 실행 조건을 확인합니다.

- 문서만 바꾸면 `git diff --check -- <changed-docs>`와 링크·민감정보 검사를 실행합니다. 에이전트 지침과 문서 탐색 경로 변경에는 `python3 -B scripts/check-agent-guidance.py`를 추가합니다.
- 프런트엔드는 `corepack pnpm --dir front lint`, `corepack pnpm --dir front typecheck`, `corepack pnpm --dir front test`, `corepack pnpm --dir front build`를 실행합니다. CI와 같은 커버리지 검증에는 `test` 대신 `test:coverage`를 사용합니다.
- 라우트·인증·BFF·API 사용자 흐름에는 `corepack pnpm --dir front test:e2e`, 시각 회귀 대상에는 `corepack pnpm --dir front test:ct:docker`를 추가합니다. 디자인 시스템·갤러리는 `corepack pnpm design:check`와 [소비 앱 검사](design/README.md)를 실행합니다.
- 서버는 `./scripts/server-ci-check.sh`를 실행합니다. 기본 Gradle `test`는 비활성화되어 있습니다. MySQL·Flyway·API 계약·쿼리 예산 검증은 `./server/gradlew -p server integrationTest`로 별도 실행합니다.
- 공개 후보는 `./scripts/build-public-release-candidate.sh` 다음에 `./scripts/public-release-check.sh .tmp/public-release-candidate`를 실행합니다. 복사 대상에 추적되지 않은 작업이 있으면 포함 여부를 먼저 확인합니다.

Node 버전은 `.node-version`, pnpm은 루트 `package.json`의 `packageManager`를 따릅니다. 설치는 루트에서 `corepack pnpm install --frozen-lockfile`로 합니다. Corepack이 PATH에 없으면 `npx --yes corepack@0.35.0 pnpm ...`을 씁니다. Corepack 자체를 사용할 수 없을 때만 루트에 고정된 pnpm을 npx로 직접 실행하고 사유를 보고합니다.

잔여 위험·릴리즈 준비·머지 후 안전성 검토는 사용자가 범위를 좁히지 않은 한 실제 기준 브랜치와의 전체 차이(보통 `origin/main..HEAD`)를 [릴리즈 점검표](docs/development/release-readiness-review.md)로 확인합니다. 테스트 통과만으로 운영 안전을 단정하지 않습니다. 제품 버전은 `vMAJOR.MINOR.PATCH` 태그로 관리하며 `VERSION` 파일을 추가하지 않습니다.

최종 답변은 변경 범위, 실제 검증 명령과 결과, 남은 위험 및 실패·생략한 검사와 이유 순으로 간결하게 씁니다.
