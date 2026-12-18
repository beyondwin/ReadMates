# ADR-0093: CI는 수동 실행, 일상 게이트는 pre-push

- 상태: Accepted
- 결정일: 2026-12-18
- 작성자: 저장소 운영자
- 관련: ADR-0007, ADR-0010, `.github/workflows/ci.yml`, `scripts/pre-push-check.sh`, `scripts/check-flyway-migration-immutability.py`, `docs/development/release-management.md`

## 컨텍스트

`CI` workflow는 모든 pull request와 `main` push마다 10개 job(scripts, 공개 안전, frontend, 시각 회귀, design system, backend, backend integration, E2E 3 shard)을 실행했다. 2026년 8~12월 `main` push 실행의 상당수가 코드 결함이 아닌 이유로 실패했다. runner image에서 `rg`가 빠진 경우, Gradle plugin portal 조회 실패, E2E 타이밍 경쟁이 그 예다. 저장소는 단독 운영이고 `main` branch protection에 필수 status check가 없어, 실패 알림이 merge를 막지 않으면서 소음만 남겼다.

같은 검사는 대부분 `scripts/pre-push-check.sh`가 push 전에 로컬에서 실행한다. 다만 Flyway migration 이력 비교, aigen PII 검사, design system 검사는 CI에만 있었다.

## 결정

`CI` workflow의 `push`·`pull_request` trigger를 제거하고 `workflow_dispatch`로만 실행한다. 일상 게이트는 pre-push hook으로 두고, CI에만 있던 Flyway migration 이력 비교(`--base-ref origin/main`), aigen PII 검사, `design:check`를 pre-push 기본 실행에 추가한다. 수동 CI의 Flyway 이력 비교는 required input `flyway_base_ref`(기본 `origin/main`)를 기준으로 삼는다. 기준이 checkout한 commit과 같으면 비교가 형식적으로만 통과하므로 실패한다. `main`에서 실행할 때는 직전 release tag를 넘긴다.

`Deploy Server Image`(tag push), `Deploy Front`, `sync-config`는 이 결정과 무관하게 기존 trigger를 유지한다.

## 근거

- 자동 실행의 실패 대부분이 외부 환경 요인이었고, 필수 check가 없어 merge 차단 효과가 없었다.
- pre-push는 push 직전 같은 commit에서 같은 script를 실행하므로 대부분의 회귀를 같은 시점에 잡는다.
- 무거운 검사(통합 테스트, E2E, Docker 시각 회귀, 관측 설정)는 `pre-push-check.sh --full` 또는 수동 CI로 release 전에 실행한다.

## 대안

| 대안 | 기각 이유 |
|------|----------|
| `gh workflow disable CI` | 저장소 밖 설정이라 이력과 의도가 코드에 남지 않고, 수동 실행도 함께 막힌다. |
| PR에서만 자동 실행 | direct push가 기본 경로라 실행 빈도만 줄고 소음 원인은 남는다. |
| 실패 job에 `continue-on-error` | Flyway·공개 안전 게이트를 무력화하고 계약 검사(`--check-workflow`)와 충돌한다. |

## 결과

긍정적:
- 외부 요인으로 인한 CI 실패 알림이 사라진다.
- CI에만 있던 Flyway 이력 비교와 aigen PII, design 검사가 push 전에 실행된다.

부정적/감수한 비용:
- pre-push hook은 로컬 설정이라 `--no-verify`로 우회되고 다른 clone에 전파되지 않는다.
- ShellCheck, Docker 시각 회귀, Ubuntu·Node 24 기준 재현은 수동 CI나 `--full`을 실행할 때만 확인된다.
- Dependabot PR 등 외부 PR은 자동 검증을 받지 않는다.

## 검증

- `python3 -B scripts/check-flyway-migration-immutability.py --self-test`와 `--check-workflow .github/workflows/ci.yml`
- 수동 실행 분기를 `origin/main`(통과), HEAD와 같은 SHA(실패), `-x`·빈 값(실패)으로 실행
- `READMATES_PRE_PUSH_DRY_RUN=true ./scripts/pre-push-check.sh --no-release`로 새 단계 순서 확인

## 후속 작업

- release 전 수동 CI 실행 결과를 release-readiness 증거로 남기는 절차를 계속 사용한다.
