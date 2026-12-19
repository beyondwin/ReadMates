# ADR-0093: CI는 수동 실행, 일상 게이트는 pre-push

- 상태: Accepted
- 결정일: 2026-12-18
- 작성자: 저장소 운영자
- 관련: ADR-0007, ADR-0010, `.github/workflows/ci.yml`, `scripts/pre-push-check.sh`, `scripts/check-flyway-migration-immutability.py`, `docs/development/release-management.md`

## 컨텍스트

`CI` workflow는 모든 pull request와 `main` push마다 10개 job(scripts, 공개 안전, frontend, 시각 회귀, design system, backend, backend integration, E2E 3 shard)을 실행했다. 2026년 8~12월 `main` push 실행이 자주 실패해 저장소 운영자가 자동 실행 중단을 결정했다. 확인한 최근 실패 원인은 공개 안전 검사 script가 의존하던 `rg`가 runner에 설치되지 않은 것(`8a5de62b4`에서 수정), Gradle plugin portal 조회 실패 1회, 알림 작성 창 Escape E2E의 간헐 실패였다. 8~10월 실패는 개별 원인을 확인하지 않았다. 결정 시점에 최근 3회 실행은 통과했다. 저장소는 단독 운영이고 `main` branch protection에 필수 status check가 없어, 실패가 merge를 막지 않았다.

같은 검사는 대부분 `scripts/pre-push-check.sh`가 push 전에 로컬에서 실행한다. 다만 Flyway migration 이력 비교, aigen PII 검사, design system 검사는 CI에만 있었다.

## 결정

`CI` workflow의 `push`·`pull_request` trigger를 제거하고 `workflow_dispatch`로만 실행한다. 일상 게이트는 pre-push hook으로 두고, CI에만 있던 Flyway migration 이력 비교(`--base-ref origin/main`), aigen PII 검사, `design:check`를 pre-push 기본 실행에 추가한다. 수동 CI의 Flyway 이력 비교는 기본값 없는 required input `flyway_base_ref`를 기준으로 삼는다. 브랜치에서는 `origin/main`, `main`에서는 직전 release tag를 넘긴다. 기준이 checkout한 commit과 같으면 비교가 형식적으로만 통과하므로 실패한다. 기본값을 두지 않는 이유는 `origin/main` 기본값이 `main` 실행에서 항상 실패하기 때문이다.

`Deploy Server Image`(tag push), `Deploy Front`, `sync-config`는 이 결정과 무관하게 기존 trigger를 유지한다.

## 근거

- 저장소 운영자가 실패 알림 소음보다 수동 검증을 택했다. 필수 check가 없어 자동 실행에 merge 차단 효과도 없었다.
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
- 자동 CI 실패 알림이 사라진다.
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
