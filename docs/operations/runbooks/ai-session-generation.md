# AI 세션 생성 운영 Runbook

> In-app AI session generation — grounded-only Spring AI 2 provider 경로, 비용 예약, 복구, trace를 운영하는 절차입니다. 현재 계약은 [living provider architecture](../../development/spring-ai-2-provider-architecture.md)와 현재 코드·설정을 기준으로 합니다.

이 runbook은 다음 상황에서 참조합니다.

- 호스트 또는 운영자가 AI 생성 흐름과 관련된 장애·이상 결과를 보고할 때
- `ops/prometheus/alerts/aigen-rules.yml`의 AI/provider/Tempo alert가 발화했을 때
- 운영자가 모델 catalog, club/host cost cap, provider key, kill switch를 수정해야 할 때
- CI의 `scripts/aigen-pii-check.sh` 결과를 진단해야 할 때

## 사전 준비

- VM SSH: 전체 상태 수집은 읽기 전용 진단 키로 합니다([Read-only diagnostics](read-only-diagnostics.md)). 진단 키는 collector 출력만 주므로, 아래 Redis/DB 조회와 수정은 admin 키로 접속해 실행합니다.
- MySQL: VM에서 HeatWave private endpoint로 접속하거나 OCI 콘솔을 씁니다.
- Redis: compose 서비스 `redis`(비밀번호 없음, 외부 포트 없음). VM에서 아래처럼 씁니다.

  ```bash
  RCLI='sudo docker compose -f /opt/readmates/compose.yml exec -T redis redis-cli'
  APP='sudo docker compose -f /opt/readmates/compose.yml'
  ```

- Prometheus + Grafana + internal Tempo. dashboard는 `ops/grafana/dashboards/aigen.json`(Grafana `AI Session Generation`), alert rule은 `ops/prometheus/alerts/aigen-rules.yml`입니다. Tempo는 7일 보존이고 공개 포트가 없습니다.
- 감사 기록: 모든 수동 조작(키 교체, cap 해제, kill switch 토글)은 incident ticket과 운영 채팅에 시각과 operator를 남깁니다.

설정 위치:

- 기본값: `server/src/main/resources/application.yml`의 `readmates.aigen.*`.
- production 값: GitHub Variables/Secrets → `sync-config`가 `/etc/readmates/readmates.env`로 렌더링합니다. env가 `application.yml` 기본값보다 우선합니다. 특히 `READMATES_AIGEN_ENABLED`, `READMATES_AIGEN_ENABLED_PROVIDERS`, provider API key, `READMATES_AIGEN_GOOGLE_PAID_TIER_RETENTION_CONFIRMED`는 [Secrets management](secrets-management.md)로 바꿉니다.

## Job 상태와 payload lifecycle

AI generation job은 Redis metadata hash와 네 개의 transient payload key를 분리해 운영합니다. 정상 상태 전이는 다음과 같습니다.

```text
PENDING -> RUNNING -> SUCCEEDED -> COMMITTING -> COMMITTED
                     |              |       |
                     |              |       +-- cleanup 실패: COMMITTED + cleanupPending
                     |              +-- receipt 없는 DB 실패/만료 lease: COMMIT_RETRY
                     +-- regenerate는 expectedRevision CAS 성공 시 revision 증가

COMMIT_RETRY -> COMMITTING -> COMMITTED

PENDING/RUNNING/SUCCEEDED -> CANCELLED
PENDING/RUNNING           -> FAILED
```

- Worker start/completion, regenerate, commit, cancel은 Redis CAS로 현재 상태가 기대값일 때만 진행합니다. Cancel/commit/worker completion이 경합하면 늦게 도착한 결과는 저장하지 않습니다.
- `aigen:job:<jobId>` hash는 status, stage, revision, token/cost 누적값, `llmCallCount`, model, lease, `cleanupPending` 같은 content-free metadata만 담고 6시간 TTL까지 유지됩니다.
- `:transcript`, `:turns`, `:result`, `:evidence` 네 payload는 모두 같은 6시간 TTL을 갖습니다. Commit/cancel은 네 payload 정리를 즉시 시도하고 terminal hash만 남깁니다. Commit cleanup 실패는 `cleanupPending`으로 재시도하며 payload TTL이 최종 backstop입니다. 이 중 필수 payload 하나가 먼저 만료하면 부분 결과를 노출하지 않고 `JOB_EXPIRED`로 실패합니다.
- Kafka job message는 `jobId`, session/club/host ID, provider, model, job kind의 routing metadata만 전달하고 worker가 Redis에서 content payload를 다시 읽습니다. Transcript, turns, member/display name, prompt/instructions, result, evidence/excerpt는 Kafka에 넣지 않습니다.
- Primary, same-provider retry, fallback, schema correction, section repair, regeneration은 모두 같은 최대 3회 물리 호출 예산을 씁니다. 순서는 항상 `permit -> Redis atomic slot/worst-case cost reservation -> exactly one Spring AI HTTP request -> ACTUAL 또는 ESTIMATED_UNKNOWN`입니다.
- `aigen:job:<jobId>:provider-attempts` ledger는 `IN_FLIGHT`/`SUCCEEDED`/`FAILED`/`UNKNOWN`, ordinal, call mode, reserved cost, cost basis, safe error, timestamp를 6시간 보존합니다. 응답 유실/timeout/crash처럼 bytes 전송 여부가 불명확하면 비용을 자동 환불하지 않습니다. Kafka redelivery는 살아 있는 `IN_FLIGHT`를 재전송하지 않고 stale attempt를 `UNKNOWN`/`ESTIMATED_UNKNOWN`으로 닫은 뒤 남은 slot에만 새 attempt를 만듭니다.
- Reservation Lua는 job/status/club, 5분 admission owner, 월 비용, 최대 3회와 single-use mode를 한 번에 확인합니다. Redis가 불명확하면 provider 호출을 시작하지 않습니다. 이 원자성은 현재 single-node Redis 전제이며 Redis Cluster 전환 전 재설계가 필요합니다.

### Kafka exhaustion과 restart recovery

- Generic listener failure는 고정 5초 간격의 총 10회 delivery budget을 사용합니다. Exhaustion recoverer가 durable terminal/no-op 결과를 얻은 뒤에만 offset을 commit하며 DLT는 만들지 않습니다. 살아 있는 provider attempt, 상태 변경, deadline 이전, corrupt metadata 또는 Redis persistence failure면 recoverer가 throw하여 offset을 남기고 다음 delivery에서 현재 Redis 상태를 다시 분류합니다.
- Kafka value와 content-free `readmates-aigen-job-id` header가 모두 유효하면 canonical UUID가 같아야 합니다. Null value는 유효 header로만 복구할 수 있습니다. Value/header absent·invalid·mismatch는 어느 ID도 선택하지 않고 10회 poison budget 뒤 `unroutable_record`만 기록·commit하며, 연관 job이 있다면 scheduler deadline recovery가 backstop입니다.
- Scheduler는 typed fixed delay(기본 1분)마다 한 bounded wave를 시작하고 `lastUpdatedAt <= now - processingDeadline`인 job만 선택합니다. 이 processing cutoff는 inclusive입니다. RUNNING provider attempt는 `startedAt < providerStaleBefore`일 때만 strict-stale `UNKNOWN/ESTIMATED_UNKNOWN`으로 조정하며, live attempt가 하나라도 남으면 job을 FAILED로 만들지 않습니다.
- PENDING terminal recovery는 per-job admission receipt의 daily/minute window token이 현재 token과 일치하고 counter가 양수일 때만 그 charge를 환불합니다. Expired/recreated window와 newer lease를 건드리지 않고, missing counter는 terminalization을 막지 않습니다. Receipt가 없는 legacy PENDING은 `recovered_pending_unaccounted`로 terminalize하되 counter를 추측하지 않습니다. RUNNING은 이미 소비한 call/cost evidence를 보존하고 matching lease만 정리합니다.
- Global active set을 configured ceiling(기본 5,000) 이내에서 persisted repair worklist로 snapshot하고 wave마다 configured batch(기본 최대 500개)만 처리합니다. Repair state의 `activeIndexEpoch`, `passId`, `remainingCount`, `completedEpoch`가 restart와 마지막 response loss를 견디며, corrupt row는 quarantine으로 분리합니다. Ceiling 초과는 `over_cap`, Redis/repair 실패는 `failed`; 어떤 경우도 wall-clock 완료 시간을 약속하지 않습니다.
- Queue sampler는 typed fixed delay(기본 30초)마다 Redis Lua를 한 번 실행해 expired quarantine을 prune하고 `completedEpoch == activeIndexEpoch`, active count ceiling 이내, quarantine 0을 모두 확인합니다. 성공 depth의 0은 실제 빈 queue이고 unavailable depth는 `NaN`/availability 0입니다. 실패 뒤 last-success timestamp는 보존되므로 age는 `time() - readmates_aigen_queue_probe_last_success_timestamp_seconds`로 계산하며 sampler가 멈춰도 증가합니다.
- 이 recovery/probe Lua는 현재 single-node Redis authority 전용입니다. 배포 때 old writer를 먼저 drain하고 새 sampler의 첫 authoritative current-epoch pass가 끝날 때까지 availability 0을 정상으로 봅니다. Mixed-version concurrent writer와 Redis Cluster cross-slot 동작은 지원하지 않습니다.

반복된 `failed`/`corrupt` 또는 `quarantined`/`over_cap`은 아래 alert 절차로 조사합니다. `deferred_in_flight`만 증가하면 provider request timeout과 attempt timestamp를 먼저 확인하고, live attempt가 있는 동안 consumer offset seek, admin retry, counter/lease 수정, blind replay를 하지 않습니다.

운영자가 job 상태만 확인해야 할 때는 payload를 열지 말고 hash metadata와 key 존재 여부만 봅니다.

```bash
$RCLI HGETALL "aigen:job:<jobId>"
$RCLI EXISTS "aigen:job:<jobId>:transcript" "aigen:job:<jobId>:turns" \
  "aigen:job:<jobId>:result" "aigen:job:<jobId>:evidence"
$RCLI TTL "aigen:job:<jobId>:transcript"
```

`COMMITTED`/`CANCELLED`인데 payload key가 없는 것은 정상입니다. 운영자는 `GET`, `MGET`, 대본 search, payload download로 내용을 열지 않고 `EXISTS`/`TTL`과 hash metadata만 확인합니다.

## Grounded-only Spring AI 운영 계약

### Rollout과 rollback

- Legacy pipeline과 runtime mode selector는 없습니다. Rollout gate는 `READMATES_AIGEN_ENABLED`, `READMATES_AIGEN_ENABLED_PROVIDERS`, provider key/capability, Google paid-tier 확인, mock-wire 계약과 운영 검토입니다.
- Rollback은 먼저 AI kill switch를 끄고(§8, consumer도 함께 멈춤) 6시간 AI payload/attempt TTL을 기다리고 이전 image를 복원합니다. 긴급 cleanup은 승인된 job namespace에만 적용하며 Redis 전체 flush는 금지합니다. V38은 additive라 DB를 destructive rollback하지 않고 forward-fix합니다.
- Schema/grounding/provider failure를 ungrounded 또는 직접 SDK 경로로 우회하지 않습니다.

### 입력, 회원, 수정 규칙

- 지원 입력은 UTF-8 또는 UTF-8 BOM `.txt`, `화자명 MM:SS` header와 이어지는 발언 본문입니다. 최대 1 MiB와 3시간을 동시에 적용하고, 시간은 단조 증가해야 합니다.
- 모든 고유 화자는 현재 같은 클럽의 `ACTIVE` membership 표시 이름 하나와 일치해야 합니다. 비교는 Unicode NFC + trim 후 case-sensitive exact match이며 fuzzy/alias/자동 후보 선택은 없습니다. 대본 화자는 활성 회원 집합의 부분집합이어도 됩니다.
- 비회원, 비활성/다른 클럽 회원, generic label, 중복 정규화 이름은 422로 거절되며 job ID, Redis, Kafka, provider, cost side effect가 없습니다. 호스트는 TXT의 화자명을 현재 표시 이름과 정확히 맞추거나 회원을 활성화한 뒤 새로 업로드합니다.
- Platform admin은 job ID, status, revision, safe error, `cleanupPending` 같은 metadata만 보고 상태상 허용된 force-cancel 또는 retry-commit만 수행합니다. Cleanup retry는 scheduler/service가 처리합니다. 운영자는 회원 대신 콘텐츠를 열거나 고치고, 화자 검증을 bypass하거나, draft를 commit하지 않습니다.

### Model capability와 call budget

- Canonical model ID는 OpenAI `gpt-5.4-mini`, Claude `claude-sonnet-4-6`, Gemini `gemini-3-flash-preview`입니다. Pricing과 capability는 별도 catalog입니다. Model ID, structured output, context/output limit, pricing은 release 전 provider 공식 1차 문서와 현재 SDK/API surface로 다시 확인합니다.
- Capability가 없거나 structured output/output limit을 확인할 수 없으면 network call 전 503 `MODEL_CAPABILITY_UNAVAILABLE`로 fail closed합니다. Renderer가 만든 실제 요청의 보수적 입력 budget을 넘으면 422 `TRANSCRIPT_TOO_LONG_FOR_MODEL`이며 임의 chunking을 하지 않습니다.
- Application output reserve 기본값과 상한은 16,384 tokens입니다. 환경에서 낮출 수는 있지만 높이지 않습니다. 실제 provider 호출 전에 primary/fallback 요청을 같은 renderer와 capability catalog로 검증합니다.
- Kafka `max.poll.interval.ms`는 `READMATES_AIGEN_KAFKA_MAX_POLL_INTERVAL`(기본 16분)입니다. 최대 세 번의 4분 provider timeout, 두 번의 최대 30초 delay, validation/persistence/JVM margin을 포함합니다. Startup validator가 이 worst-case보다 작은 값을 거절하므로 consumer timeout을 독립적으로 줄이지 않습니다.

### Privacy와 근거 열람 경계

- Transcript, parsed turns, evidence excerpt와 검토 전 draft result는 6시간 Redis payload와 현재 호스트 review response에만 있습니다. AI commit 뒤 검토 완료 snapshot은 `session_record_drafts`에 저장되지만 Kafka, MySQL receipt/audit, log, metric, notification, admin API, incident ticket/chat에는 transcript, 이름, prompt/instructions, provider response, generated snapshot, excerpt, invalid speaker label을 넣지 않습니다. Audit/metric은 provider/model/status/revision과 turn/speaker/review/warning 같은 aggregate count만 기록합니다.
- 기본 evidence excerpt는 서버가 원본 turn에서 만든 최대 240 Unicode code point입니다. 전체 발언 확장은 현재 revision evidence가 실제 참조한 단일 turn에 대해 현재 호스트 route에서만 허용됩니다. 임의 turn 조회, transcript search/download endpoint는 없습니다.
- Private transcript를 live provider로 보내는 품질 평가는 CI/smoke/rollout의 암묵적 부분이 아닙니다. 보유·파기·provider data-use 조건을 확인한 후 별도의 명시적 승인을 받은 경우에만 실행하고, 이 Goal의 private/live 평가는 `SKIPPED_NOT_AUTHORIZED`입니다.

### Commit/recovery incident 절차

| 상황 | 운영 조치 |
| --- | --- |
| Provider outage | 영향 provider를 allowlist에서 제외하거나 kill switch로 consumer를 정지합니다. 이미 검증된 호환 fallback만 전체 대본과 call cap을 그대로 유지합니다. |
| Revision conflict | `STALE_GENERATION_REVISION`으로 commit/regeneration을 멈추고 호스트가 최신 revision을 명시적으로 다시 불러 review를 재개하게 합니다. 운영자가 draft를 합치지 않습니다. |
| Expired job/payload | `JOB_EXPIRED`를 호스트에게 안내하고 public/private 대본을 운영 채널로 받지 않습니다. 호스트가 원본 TXT를 자신의 보안 경계 안에서 재업로드합니다. |
| Expired `COMMITTING` lease | Scheduler/admin metadata retry가 `jobId + revision` receipt를 확인합니다. Receipt가 있으면 DB write 없이 `COMMITTED`로 복구하고, 없으면 `COMMIT_RETRY`로 돌려 안전한 재시도만 허용합니다. |
| `cleanupPending=true` | DB commit은 성공한 상태입니다. Session import/participant upsert를 다시 실행하지 않고 cache invalidation과 네 Redis payload 삭제만 idempotent하게 재시도합니다. |

## 1. 새 모델 allowlist 추가/제거

새 모델 ID를 enable하려면 pricing, grounded capability, provider 활성, server model-list 응답을 함께 맞춰야 합니다. Pricing이 있다고 grounded capability가 검증된 것은 아닙니다.

1. `server/src/main/resources/application.yml`의 `readmates.aigen.pricing` map에 단가 항목을 추가합니다. 예 (`gpt-5.4-mini`):
   ```yaml
   readmates:
     aigen:
       pricing:
         "[gpt-5.4-mini]":
           input-per-m-token-usd: 0.75
           cache-write-input-per-m-token-usd: 0.75
           cached-input-per-m-token-usd: 0.075
           output-per-m-token-usd: 4.50
   ```
   - Provider 접두사 매칭은 `YamlModelCatalog.providerFromName` (`claude-*`, `gpt-*`/`o\d+`, `gemini-*`). OpenAI 모델 ID는 provider API가 받는 canonical alias (`gpt-5.4-mini`)를 그대로 사용합니다.
   - Grounded canonical ID: `claude-sonnet-4-6`, `gpt-5.4-mini`, `gemini-3-flash-preview`. Legacy pricing catalog의 다른 모델은 capability catalog에 없으면 grounded model-list에 나오지 않습니다.
   - `readmates.aigen.grounded.capabilities` 항목에 context window, max output, structured-output support를 공식 provider 문서와 실제 SDK/API surface로 재검증한 값만 추가합니다. 불명하면 모델을 노출하지 않고 503으로 fail closed합니다.
2. 모델 제거는 같은 map에서 key를 삭제합니다. provider 전체를 막으려면 PR 없이 GitHub Variable `READMATES_AIGEN_ENABLED_PROVIDERS`에서 빼고 `sync-config`(`restart_api=true`)를 실행합니다(§7).
3. Frontend는 `GET /api/host/sessions/{sessionId}/ai-generate/models`의 server capability catalog을 source of truth로 사용합니다. Browser에 provider model ID를 별도 hardcode하지 않습니다.
4. PR merge 후 배포합니다(server → frontend 순). 배포 뒤 [Post-deploy watch](post-deploy-watch.md)를 확인합니다.
5. Smoke script는 공개 안전 합성 회원 `공개 회원 A`가 `ACTIVE`인 전용 smoke 클럽에서만 실행합니다. Script가 지원 TXT를 임시로 만들며 private transcript 경로를 받지 않습니다. Live provider call은 retention 확인과 별도 명시 승인 후에만 실행합니다. 일반 gate는 `bash -n` 문법 검사만 수행합니다.

Rollback: `application.yml`을 직전 commit으로 되돌리고 다시 배포합니다.

## 2. 클럽 cost cap 임시 상향 (Redis 키 수동 reset)

`readmates.aigen.caps.club-monthly-cost-usd`(기본 $20, env `READMATES_AIGEN_CLUB_MONTHLY_COST_USD`) 초과로 호스트가 429/`CLUB_MONTHLY_CAP_EXCEEDED`를 받을 때 임시로 풀어야 하는 경우의 절차입니다.

1. **승인 게이트**: incident ticket을 먼저 만들고 운영 책임자 1인의 명시 승인을 받습니다. cap은 비용 보호의 핵심이라 무단 해제는 감사 위반입니다.
2. 현재 누적 비용 확인:
   ```bash
   $RCLI GET "aigen:club:<clubId>:monthly_cost_usd"
   $RCLI TTL "aigen:club:<clubId>:monthly_cost_usd"
   ```
   값은 USD scale=4 BigDecimal의 문자열 표현입니다.
3. Audit-log로 합계와 교차검증:
   ```sql
   SELECT SUM(cost_estimate_usd) AS total
   FROM ai_generation_audit_log
   WHERE club_id = '<clubId>'
     AND created_at >= DATE_FORMAT(NOW(), '%Y-%m-01');
   ```
4. 임시 reset (감사 후 결정):
   ```bash
   $RCLI SET "aigen:club:<clubId>:monthly_cost_usd" "0.0000" EX 2678400
   ```
   `EX 2678400`(31일)은 서버가 쓰는 monthly counter TTL과 같습니다. 부분 차감이 필요하면 `SET <newValue>`로 명시값을 적습니다.
5. 같은 incident ticket에 `operator`, `timestamp`, `clubId`, `previousValue`, `newValue`, `justification`을 남기고 다음 영업일에 cap 재산정 또는 정책 변경 여부를 회의 안건으로 올립니다.

Backout: 원래 값을 다시 `SET`. Cap 자체를 영구 상향하려면 `application.yml`의 `caps.club-monthly-cost-usd`를 변경한 PR을 통합 검토합니다.

## 3. 호스트 일일 cap 임시 해제

`readmates.aigen.caps.host-daily-calls`(기본 10회, env `READMATES_AIGEN_HOST_DAILY_CALLS`) 초과로 호스트가 `HOST_DAILY_CAP_EXCEEDED`를 받을 때의 절차입니다.

1. **승인 게이트**: incident ticket 발급 + 운영 책임자 승인. 호스트 단위 일일 cap은 PII/abuse 보호 목적이므로 routine 해제 대상이 아닙니다.
2. 현재 카운트:
   ```bash
   $RCLI GET "aigen:host:<userId>:daily"
   $RCLI GET "aigen:host:<userId>:minute"
   ```
3. Delete (counter TTL 24h):
   ```bash
   $RCLI DEL "aigen:host:<userId>:daily" "aigen:host:<userId>:minute"
   ```
   해제 후 카운트는 0부터 다시 누적됩니다.
4. Incident ticket에 `operator`, `timestamp`, `userId`, `previousCount`, `justification`, `revertPlan`을 남깁니다. 명시적인 revert plan이 없으면 sliding TTL 만료로 자연 reset됩니다.

Backout: TTL 만료를 기다리거나 즉시 counter를 직전 값으로 `SET ... EX 86400`.

## 4. Provider key 회전

Provider별 API key는 `READMATES_AIGEN_ANTHROPIC_API_KEY`, `READMATES_AIGEN_OPENAI_API_KEY`, `READMATES_AIGEN_GEMINI_API_KEY` 환경변수입니다. 명시적 Spring AI `ChatModel` bean이 부팅 시 환경값을 읽으므로 회전 후 재시작이 필요합니다.

1. provider 콘솔에서 새 key를 발급합니다.
2. GitHub Secret(`READMATES_AIGEN_*_API_KEY`) 값을 바꿉니다. raw 값은 Git이나 채팅에 남기지 않습니다.
3. `sync-config`를 `restart_api=true`로 실행해 env를 갱신하고 `readmates-api`를 재생성합니다([Secrets management](secrets-management.md)).
   - SSH로 직접 재시작해야 하면: `$APP up -d --force-recreate readmates-api`
4. Smoke (provider별):
   - Claude: `scripts/aigen-smoke-claude.sh`
   - OpenAI: `scripts/aigen-smoke-openai.sh`
   - Gemini: `scripts/aigen-smoke-gemini.sh`
   smoke 스크립트는 live provider를 호출합니다. §1의 5번 조건(전용 smoke 클럽, 별도 승인)을 지킵니다.
5. 5분 뒤 Grafana `AI Session Generation`에서 해당 provider의 `Provider call outcomes`와 `Provider call latency`가 정상인지 봅니다.

Rollback: GitHub Secret을 이전 key로 되돌리고 `sync-config`(`restart_api=true`)를 다시 실행합니다. 새 key는 provider 콘솔에서 revoke합니다.

## 5. Schema 실패 spike 조사

`AiGenSchemaFailureSpike` alert (1h SCHEMA_INVALID 비율 > 20%) 또는 호스트의 "AI 생성이 자꾸 실패한다" 보고에 대한 진단 절차입니다.

1. 최근 1h failure를 provider × model로 집계:
   ```sql
   SELECT provider, model, COUNT(*) AS failures
   FROM ai_generation_audit_log
   WHERE error_code = 'SCHEMA_INVALID'
     AND created_at > NOW() - INTERVAL 1 HOUR
   GROUP BY provider, model
   ORDER BY failures DESC;
   ```
2. 비교 분모:
   ```sql
   SELECT provider, model, COUNT(*) AS total
   FROM ai_generation_audit_log
   WHERE created_at > NOW() - INTERVAL 1 HOUR
   GROUP BY provider, model;
   ```
3. 의심 가설:
   - 직전 deploy로 renderer, versioned schema 또는 provider options 변경 → `git log --since "2 hour ago" -- server/src/main/kotlin/com/readmates/aigen/`.
   - Provider 모델 마이너 버전 변경 (Gemini "auto-updated minor" 등) → provider release notes.
   - 특정 transcript 형식 → 같은 club/host에서 반복된다면 형식 문제일 수 있습니다. 본문은 audit log에 없고, 운영자는 transcript를 받지 않습니다. 호스트에게 형식 규칙(아래 "입력, 회원, 수정 규칙")을 안내하고 재업로드를 요청합니다.
4. 단기 대응: 영향 provider/model을 1번 절차로 allowlist에서 일시 제거. 장기는 schema/prompt 패치.

관련 alert anchor: [`#schema-failure-spike`](#schema-failure-spike), [`#provider-error-burst`](#provider-error-burst).

## 6. 호스트의 결과 의심 보고 대응

호스트가 "AI가 만든 결과가 부정확하다 / 참석자 발언이 아닌 내용이다 / hallucination이다"라고 보고할 때의 절차입니다.

1. 호스트에게 `jobId` 또는 `sessionId`, 생성 시각 같은 metadata만 받습니다. 운영자가 transcript, 이름, result, evidence를 요청하거나 ticket/chat/log에 받지 않습니다. 호스트는 현재 revision의 evidence panel과 직접 편집으로 결과를 확인합니다.
2. Audit log 조회:
   ```sql
   SELECT id, job_id, session_id, club_id, host_user_id, kind, item, provider, model, status,
          error_code, input_tokens, cached_input_tokens, output_tokens, cost_estimate_usd,
          latency_ms, created_at
   FROM ai_generation_audit_log
   WHERE session_id = '<sessionId>'
   ORDER BY created_at DESC;
   ```
3. Redis에 같은 jobId hash가 살아 있으면 (`aigen:job:<jobId>` 6h TTL) 운영자가 status/stage/revision/cleanup metadata와 payload 존재 여부만 확인할 수 있습니다. `COMMITTED`/`CANCELLED` 이후에는 네 transient payload가 삭제되므로 없어도 정상입니다:
   ```bash
   $RCLI HGETALL "aigen:job:<jobId>"
   $RCLI EXISTS "aigen:job:<jobId>:transcript" "aigen:job:<jobId>:turns" \
     "aigen:job:<jobId>:result" "aigen:job:<jobId>:evidence"
   $RCLI TTL "aigen:job:<jobId>:transcript"
   ```
4. 호스트가 동일 transcript로 재검증을 원하면 host editor에서 직접 재생성합니다. 재생성은 revision을 증가시키고 네 section review를 전부 초기화하므로 새 근거를 다시 확인해야 합니다.
5. 의심 패턴이 반복되면 provider/model/call mode, safe grounding status/count를 aggregate하여 follow-up을 만듭니다. Private source를 live provider로 재전송하는 평가는 별도 승인 없이 실행하지 않습니다.

## 7. Provider 장애 임시 fallback

특정 provider가 5xx/timeout/rate-limit를 burst하거나 [`#provider-error-burst`](#provider-error-burst) alert가 발화했을 때.

1. Provider status page (Anthropic / OpenAI / Google Cloud) 확인. 운영자가 transient 판단이면 5분 모니터링 후 자연 회복 확인.
2. 회복되지 않으면 GitHub Variable `READMATES_AIGEN_ENABLED_PROVIDERS`에서 해당 provider를 뺍니다(예: `CLAUDE,GEMINI`). PR은 필요 없습니다.
3. `sync-config`를 `restart_api=true`로 실행합니다.
4. 효과:
   - 해당 provider 모델은 server catalog(`YamlModelCatalog`의 enabled-providers 필터)에서 빠져 UI 선택지에서 사라집니다.
   - 클럽 기본값이 그 provider를 가리켜도 생성 요청은 거절됩니다. 호스트는 다른 provider를 고릅니다.
5. provider가 회복되면 Variable을 되돌리고 `sync-config`를 다시 실행합니다.

## 8. 전체 disable kill switch

전체 AI generation 흐름을 비상 정지해야 할 때 (예: 보안 사건, 전사 비용 통제, [`#redis-down`](#redis-down) 등 backbone 장애).

1. GitHub Variable `READMATES_AIGEN_ENABLED`를 `false`로 바꾸고 `sync-config`를 `restart_api=true`로 실행합니다. production에서는 env가 `application.yml`보다 우선하므로 PR은 필요 없습니다.
2. 효과:
   - `AiGenerationKillSwitchFilter`가 `/api/host/sessions/*/ai-generate/**`와 `/api/host/clubs/*/ai-defaults` 요청을 가로채 503 + RFC 7807 `application/problem+json` (`code: AI_DISABLED`)을 반환합니다. Controller bean은 `@ConditionalOnProperty`로 등록되지 않지만, 운영자는 404가 아니라 명시적인 disable 응답을 봅니다.
   - Frontend AI 모드 토글은 여전히 보이지만 generation/default-model 요청은 `AI_DISABLED` 응답을 받아 사용자 안전 오류 상태로 전환됩니다. 토글 자체를 숨기려면 frontend feature flag 변경이 별도로 필요합니다.
   - Kafka consumer(`AiGenerationJobConsumer`)도 같은 flag로 로드되지 않습니다. 처리 중이던 job은 이어서 처리되지 않고, 6시간 TTL이나 recovery로 정리됩니다. Kafka 메시지에는 transcript가 없고 routing metadata만 있습니다.
3. 운영 chat과 incident ticket에 kill switch on/off 시간을 남깁니다.
4. 복원: Variable을 `true`로 되돌리고 `sync-config`(`restart_api=true`)를 실행합니다. 재시작 뒤 전용 smoke 클럽에서 생성 1건으로 확인합니다.

## 9. Gemini retention policy

`READMATES_AIGEN_GEMINI_API_KEY` 환경변수가 가리키는 Google AI Studio 프로젝트의 **billing tier**가 Gemini 트래픽의 retention 동작을 결정합니다. SDK / 코드 레벨에서 강제할 수 없는 운영-측 invariant이므로 키 회전(§4)·신규 환경 셋업·키 발급 위임 시 매번 검증합니다.

### 요구 조건

- API key는 **유료(paid) Google AI Studio 프로젝트** (Gemini API billing enabled)에서 발급해야 합니다. Paid tier 프로젝트는 prompt/response 데이터를 product improvement 용도로 사용하지 않는다는 Google 측 contractual guarantee가 적용됩니다.
- **무료(free) tier 프로젝트는 사용 금지**입니다. Free tier 트래픽은 Google이 product improvement 용도로 쓸 수 있어 "retention 최소 옵션 강제" 요구를 만족하지 못합니다.

### 검증 절차

1. Google AI Studio 콘솔(또는 GCP 콘솔)에서 키가 속한 프로젝트의 billing status를 확인합니다 (`Billing > Account management`).
2. Billing이 disabled / 무료 quota 상태라면 그 키는 절대 운영/스테이징 환경에 주입하지 마십시오. 잘못 주입된 경우 §4 절차로 즉시 회전하고 incident ticket을 발급합니다.
3. 키를 교체할 때는 "paid-tier 프로젝트 확인됨"을 incident/변경 기록에 남깁니다(감사 trail).

### 코드 gate와 best-effort 신호

Gemini provider가 enabled이면 `READMATES_AIGEN_GOOGLE_PAID_TIER_RETENTION_CONFIRMED=true`가 아니면 startup이 fail closed합니다. Spring AI Google transport는 모든 요청에 `x-goog-data-policy: no-retention`을 보냅니다. 이 헤더는 **belt-and-suspenders 정보성 신호**이며 paid-tier 계약 확인을 대체하지 않습니다. Provider key나 paid-tier 확인을 log/span에 기록하지 않습니다.

운영 반영은 GitHub repository variable `READMATES_AIGEN_GOOGLE_PAID_TIER_RETENTION_CONFIRMED`를 사용합니다. `sync-config`와 `.env.example`의 기본값은 `false`입니다. Google Cloud project에 active billing이 연결되어 paid-service terms가 적용되는지 운영자가 직접 확인하기 전에는 값을 `true`로 바꾸거나 Gemini를 allowlist에 넣지 않습니다.

### 관련 항목

- [§4 Provider key 회전](#4-provider-key-회전) — 매 회전 시 본 절차로 tier 재검증.
- [Spring AI 2 provider architecture](../../development/spring-ai-2-provider-architecture.md) — 현재 provider/retention 계약.
- `server/src/main/kotlin/com/readmates/aigen/config/AiGenerationSpringAiConfig.kt` — paid-tier gate, header, retry/timeout의 구현 위치.

## Alert response

다음 anchor 섹션은 `ops/prometheus/alerts/aigen-rules.yml`의 `runbook_url` 링크 대상입니다. 운영자가 alert 본문 링크를 클릭해 바로 도착하는 진입점입니다.

### <a id="provider-error-burst"></a> AiGenProviderErrorBurst (warn)

- **조건**: 특정 `provider` 라벨에 대해 `FAILED` 상태 job 비율이 10m 동안 10%를 초과.
- **즉시 triage**:
  1. Grafana `AI Session Generation`의 `Jobs by status/provider (5m rate)`와 `Provider call outcomes`를 provider별로 봅니다.
  2. Audit log로 error_code 분포 확인:
     ```sql
     SELECT error_code, COUNT(*) FROM ai_generation_audit_log
     WHERE provider = '<PROVIDER>' AND status = 'FAILED'
       AND created_at > NOW() - INTERVAL 30 MINUTE
     GROUP BY error_code ORDER BY 2 DESC;
     ```
  3. Provider status page 확인.
- **에스컬레이션**: rate-limit/transient면 30분 관찰, 비-transient면 §7 절차로 provider 임시 fallback.
- **연관 항목**: [§7 Provider 장애 임시 fallback](#7-provider-장애-임시-fallback), [§8 kill switch](#8-전체-disable-kill-switch).

### <a id="schema-failure-spike"></a> AiGenSchemaFailureSpike (warn)

- **조건**: `SCHEMA_INVALID` validation failure 비율이 1h 동안 20% 초과.
- **즉시 triage**: §5의 SQL 쿼리 2개로 provider × model break-down 확인. 직전 deploy diff 확인.
- **에스컬레이션**: 단일 provider/model 집중이면 §1 절차로 임시 allowlist에서 제거. 모든 provider에서 나면 renderer/schema 회귀를 의심하고 직전 배포 diff를 봅니다.
- **연관 항목**: [§5 Schema 실패 spike 조사](#5-schema-실패-spike-조사), [§1 allowlist 관리](#1-새-모델-allowlist-추가제거).

### <a id="budget-exhaustion"></a> AiGenBudgetExhaustion (info)

- **조건**: 30d 전사 aggregate cost > $1000 (alert는 aggregate. 클럽별 cap은 app 코드에서 강제).
- **즉시 triage**: 클럽별 분석은 metric label이 아니라 audit-log SQL로 합니다(cardinality/PII 제약):
   ```sql
   SELECT club_id, SUM(cost_estimate_usd) AS spend
   FROM ai_generation_audit_log
   WHERE created_at > NOW() - INTERVAL 30 DAY
   GROUP BY club_id
   HAVING SUM(cost_estimate_usd) >= 20
   ORDER BY spend DESC;
   ```
- **에스컬레이션**: 특정 클럽이 cap을 자주 친다면 §2 cap 정책 재산정 안건으로 회의 상정. 전사 cost가 예산 초과면 §1로 비싼 모델을 catalog에서 제거 또는 §8 kill switch.
- **연관 항목**: [§2 클럽 cap 상향](#2-클럽-cost-cap-임시-상향-redis-키-수동-reset), [§3 호스트 cap 해제](#3-호스트-일일-cap-임시-해제), [§1 catalog 축소](#1-새-모델-allowlist-추가제거).

### <a id="queue-lag-high"></a> AiGenQueueLagHigh (warn)

- **조건**: availability 1이고 last-success age가 sample interval 3배 미만인 authoritative sample에서 `readmates_aigen_queue_depth > 50`이 5m 지속. `NaN`은 0건이 아니며 stopped sampler의 frozen depth는 이 alert를 발생시키지 않는다.
- **즉시 triage**: `/admin/ai-ops`에서 `PENDING`/`RUNNING` job을 확인하고, worker 로그, Redis 연결 상태, provider latency burst를 순서대로 본다.
- **Kafka 확인**: Kafka consumer group lag은 같은 증상의 원인일 수 있지만 이 metric 자체의 의미는 아니다. Kafka lag이 필요하면 별도 consumer lag metric 또는 broker 도구로 확인한다.
- **에스컬레이션**: 실제 backlog면 worker 인스턴스 추가, provider 장애 동반이면 §7. Backbone 장애 의심이면 §8.
- **연관 항목**: [§7 provider fallback](#7-provider-장애-임시-fallback), [§8 kill switch](#8-전체-disable-kill-switch).

### <a id="queue-probe-unavailable"></a> AiGenQueueProbeUnavailable / AiGenQueueProbeStale (warn)

- **조건**: availability가 0/absent이거나 last-success timestamp가 absent/`NaN`/sample interval 3배 이상 stale.
- **즉시 triage**: Redis connectivity, `activeIndexEpoch`와 repair state의 `completedEpoch`, global active cardinality ceiling, quarantine cardinality를 content-free metadata로 확인합니다. Queue depth `NaN`을 0으로 변환하지 않습니다.
- **대응**: Redis를 복구한 뒤 current epoch full pass가 끝나도록 scheduler를 둡니다. Quarantine row는 hash metadata를 검토·수정한 승인 경로 후 quarantine member만 제거합니다. Active cardinality가 ceiling을 넘으면 무제한 snapshot을 만들거나 ceiling을 즉시 올리지 말고 증가 원인과 TTL/writer 상태를 먼저 조사합니다.

### <a id="recovery-failure"></a> AiGenRecoveryFailure (warn)

- **조건**: 10분 안에 `readmates_aigen_failure_recovery_total{result=~"failed|corrupt"}` 증가 또는 lazy counter가 nonzero로 최초 관측됨.
- **즉시 triage**: `source=kafka|scheduled`와 fixed result, job hash의 status/lastUpdatedAt/owner identity, provider-attempt state만 확인합니다. Transcript/result/evidence와 raw provider body는 열거나 incident 기록에 복사하지 않습니다.
- **대응**: Redis persistence가 회복되면 자동 redelivery/scheduler를 먼저 관찰합니다. Live provider attempt가 있으면 blind replay하지 않습니다. Corrupt metadata는 quarantine 상태를 유지한 채 승인된 operator repair 후 다음 full pass로 authority를 회복합니다.

### <a id="recovery-index-repair"></a> AiGenRecoveryIndexRepairBlocked (warn)

- **조건**: repair `quarantined`, `over_cap`, `failed` outcome 증가 또는 lazy counter가 nonzero로 최초 관측됨.
- **즉시 triage**: persisted `activeIndexEpoch/passId/remainingCount/completedEpoch`, worklist 존재, ceiling과 quarantine cardinality를 확인합니다. 한 wave는 bounded하지만 Redis/network retry 시간은 bounded가 아니므로 wall-clock recovery deadline을 추정하지 않습니다.
- **대응**: `failed`는 Redis 복구 후 같은 pass를 재개하고, `over_cap`은 active row/TTL 원인을 줄인 뒤 새 bounded pass를 허용합니다. `quarantined`는 hash evidence를 보존하고 승인된 수정·member removal 뒤 다음 pass로 reclassify합니다.

### <a id="redis-down"></a> AiGenRedisDown (critical)

- **조건**: `redis_up == 0` AND HTTP 5xx rate > 1 req/s, 1m 지속.
- **주의**: 현재 Prometheus는 Redis exporter를 scrape하지 않아 `redis_up`이 없습니다. 이 alert는 사실상 울리지 않으므로 Redis 문제는 [Redis instability](observability-bootstrap.md#redis-instability) 알림과 아래 확인으로 잡습니다.
- **즉시 triage**:
  1. Redis 확인: `$RCLI PING` → `PONG`이 없으면 Redis 장애입니다. `$APP ps redis`, `$APP logs --tail=120 redis`도 봅니다.
  2. API 에러 로그: `$APP logs --no-log-prefix --since 5m readmates-api | jq -cR 'fromjson? | select(.level=="ERROR")' | head`
  3. AI generation은 idempotency, cap counter, job state 전부 Redis 의존이므로 Redis가 down이면 generation은 503/`REDIS_UNAVAILABLE` 또는 silent failure.
- **에스컬레이션**: Redis 복구와 **동시에** §8로 kill switch를 끕니다. 복구 뒤 다시 켭니다. 상태 수집은 [Read-only diagnostics](read-only-diagnostics.md)를 씁니다.
- **연관 항목**: [§8 kill switch](#8-전체-disable-kill-switch).

### <a id="provider-circuit-open"></a> AiGenProviderCircuitOpen (warn)

- **조건**: provider별 Resilience4j circuit가 5분 이상 open.
- **즉시 triage**: provider status, `readmates_aigen_provider_calls_total{status=...}`, gate rejection, p95 latency를 함께 확인합니다. Semaphore 포화와 provider 장애를 구분하고 임의로 circuit state를 reset하지 않습니다.
- **대응**: provider 장애면 allowlist에서 제외합니다. 동시성 포화면 `READMATES_AIGEN_MAX_CONCURRENT_PER_PROVIDER`를 바로 올리기 전에 queue, timeout, 비용 cap을 함께 검토합니다. Gate rejection은 slot/cost를 소비하지 않습니다.

### <a id="estimated-unknown-cost"></a> AiGenEstimatedUnknownCostGrowth (warn)

- **조건**: 15분 `ESTIMATED_UNKNOWN` cost가 증가.
- **즉시 triage**: V38 audit의 `trace_id`, `provider_attempt`, `provider_call_mode`, `cost_basis`와 Redis attempt ledger의 metadata만 연결합니다. Provider response/raw error/prompt를 복구하려 하지 않습니다.
- **대응**: timeout/reset/exporter 장애를 구분합니다. Provider billing evidence가 없는 상태에서 비용을 자동 차감하지 않습니다. 수동 조정은 incident ticket과 operator audit를 남긴 승인 작업입니다.

### <a id="physical-call-cap"></a> AiGenPhysicalCallCapExhausted (warn)

- **조건**: 한 job의 최대 3회 물리 호출이 소진됨.
- **즉시 triage**: attempt ordinal/mode/safe error/cost basis를 확인합니다. `PRIMARY`, `RETRY`/`FALLBACK`, `SCHEMA_CORRECTION`, `SECTION_REPAIR`, `REGENERATE_SECTION` 중 어떤 bounded branch가 소비했는지 봅니다.
- **대응**: cap을 우회하거나 Redis counter를 낮추지 않습니다. 모델/schema/provider drift를 수정한 뒤 새 job으로 재시도합니다.

### <a id="otlp-exporter-drops"></a> AiGenOtlpExporterDrops (warn)

- **조건**: OTLP export failure 또는 bounded queue drop 증가.
- **즉시 triage**: server health가 정상인지 먼저 확인하고 Tempo readiness, network/DNS, exporter queue/delivery metric 순서로 봅니다. Exporter failure는 product 요청을 실패시키지 않아야 합니다.
- **대응**: Tempo를 복구하거나 exporter endpoint를 internal address로 수정합니다. Queue를 무제한으로 키우지 말고 prompt/completion logging을 켜지 않습니다.

### <a id="tempo-down"></a> TempoTargetDown / <a id="tempo-not-ready"></a> TempoNotReady (critical)

- **조건**: internal Tempo scrape target down 또는 active ingester 부재.
- **즉시 triage**: `sudo docker compose -p readmates -f /opt/readmates/deploy/oci/compose.infra.yml ps tempo`, Tempo health/config verify, `readmates_tempo_data` volume 디스크 사용량과 7일 compaction을 확인합니다. OCI에서는 host port가 없고 Compose network에서만 접근되는 것이 정상입니다.
- **대응**: volume 여유와 config를 복구하고 `bash scripts/validate-tempo-config.sh`, `bash scripts/observability-local-smoke.sh`로 재현합니다. Tempo만의 장애로 AI product/consumer를 rollback하지 않습니다. Disk pressure가 지속되면 reviewed change로 sampling/retention을 조정합니다.

### Trace privacy 확인

API -> Kafka -> worker -> Spring AI -> provider trace에는 `traceparent`가 이어지며 `requestId`는 별도 log lookup ID입니다. AI log/metric/span/baggage에는 prompt, completion, transcript, evidence, raw error, user/session/club identity를 넣지 않습니다. Grafana exemplar/Tempo 조회는 trace ID와 allowlisted provider/model/call mode만 사용합니다.

## <a id="pii-regression"></a> PII regression check (scripts/aigen-pii-check.sh)

`scripts/pre-push-check.sh`와 수동 실행 CI가 `scripts/aigen-pii-check.sh`를 실행합니다. Fail 시 push가 차단됩니다. 검사는 Redis 네 payload key/attempt ledger 경계, Kafka routing metadata와 trace header, V38/audit, observation/log/span/baggage allowlist, multiline Spring AI content-observation 설정, request/response/raw error logging 금지를 검증합니다.

### 실패 진단

1. 로컬 재현:
   ```bash
   bash scripts/aigen-pii-check.sh
   ```
2. 실패 메시지가 깨진 check(`check1_*` … `check15_*`)와 file:line을 알려 줍니다.
3. 다음 중 하나로 대응:
   - **신규 코드가 실제 PII 누출**: 해당 라인을 제거하거나 invariant를 만족하도록 리팩터.
   - **신규 코드가 정당** (예: invariant 자체를 설명하는 주석/문서): script 안에 명시적인 allowlist를 추가하고 왜 안전한지 주석으로 정당화합니다. 무근거 allowlist 추가는 review에서 reject.

### 새 invariant 추가

새 PII 누출 surface가 발견되면:

1. `scripts/aigen-pii-check.sh`에 다음 번호의 `checkN_*()` 함수를 추가합니다. 기존 함수의 패턴(grep 또는 ripgrep으로 금지 패턴 검출 → 발견 시 exit non-zero + 명확한 메시지)을 따릅니다.
2. 이 runbook 섹션에 새 invariant의 의도와 디버깅 힌트를 한 단락 추가합니다.
3. PR description에 spec 어느 부분이 새 invariant의 근거인지 명시합니다.

스크립트 자체 수정은 privacy boundary 변경이므로 Spring AI provider architecture와 Kafka/Redis/observation 계약을 함께 review합니다.
