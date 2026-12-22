# Architecture Decision Records

ReadMates의 주요 기술 의사결정을 기록한다. 새 결정을 내릴 때는 `template.md`를 복사해 다음 번호로 추가하고, 이 인덱스를 갱신한다.

## 작성 규약

- **한 ADR = 한 결정.** 여러 결정을 묶는 ADR은 만들지 않는다. 인덱스가 ADR 그룹화 역할을 한다.
- **Superseded never deleted.** 결정이 뒤집히면 새 ADR을 만들고 기존 ADR의 상태를 `Superseded by ADR-NNNN`으로 갱신한다. 본문은 수정하지 않는다(당시 맥락 보존).
- **근거와 상태를 구분한다.** 구현을 제약하는 결정은 코드 반영 전에 `Proposed`로 기록하고, 코드·테스트·현재 아키텍처가 일치한 뒤 `Accepted`로 바꾼다. 토론 중 의견이나 검증 전 가설을 확정된 사실로 쓰지 않는다. 제거된 `docs/superpowers/`의 spec과 plan은 Git 이력에서 확인한다.
- **코드 인용은 `path:line`.** 인용한 라인은 작성 시점의 commit에서 검증되어야 한다. 심볼 이름을 함께 적어 라인 drift 후에도 의미 추적이 가능하게 한다.
- **Public-repo safety.** 실제 secret, OCI OCID, 실명 회원 정보, 내부 호스트는 ADR에 적지 않는다. `.gitleaks.toml`이 통과해야 한다. 예시 URL은 `https://api.example.com` 같은 placeholder를 사용한다.

## 인덱스

| # | 제목 | 상태 | 결정일 | 영향 영역 |
|---|------|------|--------|----------|
| [0001](0001-cloudflare-pages-functions-bff.md) | Cloudflare Pages Functions BFF 채택 | Accepted | 2026-04-21 | front, security |
| [0002](0002-server-clean-architecture-with-archunit.md) | Server clean architecture + ArchUnit 강제 | Accepted | 2026-04-22 | server |
| [0003](0003-frontend-route-first-architecture.md) | Frontend route-first architecture | Accepted | 2026-04-23 | front |
| [0004](0004-transactional-outbox-with-kafka-relay.md) | Transactional outbox + Kafka relay (notification) | Accepted | 2026-04-29 | server, infra |
| [0005](0005-bff-shared-secret-with-rotation.md) | BFF shared secret + multi-secret rotation | Accepted | 2026-05-09 | front, server, security |
| [0006](0006-server-side-hashed-session-cookie.md) | 서버 측 hashed session cookie (raw token 미저장) | Accepted | 2026-04-21 | server, security |
| [0007](0007-mysql-with-flyway-over-alternatives.md) | MySQL 8 + Flyway (Liquibase/Prisma migrate 기각) | Accepted | 2026-04-19 | server, data |
| [0008](0008-multi-club-domain-with-host-resolution.md) | Multi-club domain — host header + slug 우선순위 | Accepted | 2026-04-30 | server, front |
| [0009](0009-frontend-backend-contract-via-zod.md) | Frontend-backend contract test (Zod schema) | Accepted | 2026-05-06 | front, server |
| [0010](0010-public-repo-safety-automation.md) | 공개 저장소 안전 자동화 (gitleaks + custom scanner) | Accepted | 2026-04-22 | ops, security |
| [0013](0013-bff-host-header-policy.md) | BFF host 헤더 정책 — slug 명시 누락 vs host fallback 분기 | Accepted | 2026-05-11 | server, security |
| [0014](0014-bff-secret-rotation-lifecycle.md) | BFF secret rotation lifecycle — 4단계 절차 + preflight 진단 엔드포인트 | Accepted | 2026-05-12 | front, security |
| [0015](0015-notification-outbox-dedupe-policy.md) | Notification Outbox dedupeKey 정책 | Accepted | 2026-05-12 | server |
| [0016](0016-deploy-ledger-event-schema.md) | Deploy ledger NDJSON 스키마 | Accepted | 2026-05-12 | ops |
| [0072](0072-feedback-document-template-v2.md) | 피드백 문서 템플릿 v2 — 모임 단위 섹션과 회차 누적 흐름 선택 섹션 | Accepted | 2026-09-25 | server, front |
| [0073](0073-reader-surfaces.md) | 다음 사람 화면의 적용 범위 | Accepted | 2026-12-13 | front, design |
| [0074](0074-admin-workflows.md) | 플랫폼 운영의 작업 범위와 확인 절차 | Accepted | 2026-12-13 | front, design |
| [0075](0075-first-host-recovery.md) | 설정 중인 클럽의 첫 호스트 복구 | Accepted | 2026-12-13 | club, auth, front |
| [0076](0076-reader-portraits.md) | 클럽 프로필의 독자 초상 | Accepted | 2026-12-13 | front, design |
| [0077](0077-notification-replay-outcome.md) | 알림 재처리 결과 확인 | Accepted | 2026-12-13 | notification, front |
| [0078](0078-reviewed-publication.md) | 검토한 원고만 게시 | Accepted | 2026-12-13 | session, front |
| [0079](0079-session-lines.md) | 이번 모임 참여자의 한줄평 | Accepted | 2026-12-13 | session, front |
| [0080](0080-club-directory.md) | 클럽 소개 목록 동의 | Accepted | 2026-12-13 | server, front |
| [0081](0081-club-stewardship.md) | 클럽 정지와 복구 및 운영권 이관 | Accepted | 2026-12-13 | server, front |
| [0082](0082-private-passages.md) | 개인 밑줄과 내 기록 보관 | Accepted | 2026-12-13 | server, front |
| [0083](0083-reading-year.md) | 개인 연간 결산 | Accepted | 2026-12-13 | server, front |
| [0084](0084-question-identity.md) | 질문 수정과 회차별 식별 | Accepted | 2026-12-16 | session, front |
| [0085](0085-private-question-drafts.md) | 비공개 질문 초안의 수명 | Accepted | 2026-12-16 | session, front |
| [0086](0086-meeting-round.md) | 회차 안에서 질문 진행 공유 | Accepted | 2026-12-17 | server, front |
| [0087](0087-pending-reminders.md) | 참석 의사 미응답자 공지 | Accepted | 2026-12-17 | server, front |
| [0088](0088-book-polls.md) | 다음 책 투표와 선정 | Accepted | 2026-12-17 | server, front |
| [0089](0089-feedback-links.md) | 모임 피드백과 내 발언 연결 | Accepted | 2026-12-17 | feedback, front |
| [0090](0090-book-suggestions.md) | 열린 투표에 책 추천 | Accepted | 2026-12-17 | session, front |
| [0091](0091-private-reflections.md) | 두 모임의 발언과 개인 회고 | Accepted | 2026-12-17 | feedback, front |
| [0092](0092-local-reflection-insight.md) | 두 발언의 요청형 AI 해석 | Accepted | 2026-12-17 | feedback, front |
| [0093](0093-manual-ci-dispatch.md) | CI는 수동 실행, 일상 게이트는 pre-push | Accepted | 2026-12-18 | ci, scripts |
| [0094](0094-closing-notification-evidence.md) | 마감 알림의 완료 근거 | Superseded by ADR-0110 | 2026-12-21 | notification, sessionclosing, club |
| [0095](0095-operation-case-coverage.md) | 운영 사건의 수집 범위와 집계 단위 | Accepted | 2026-12-21 | admin, club, notification |
| [0096](0096-members-only-records.md) | 정식 멤버 전용 회차 기록 | Accepted | 2026-12-21 | session, archive, front |
| [0097](0097-closing-scope.md) | 회차 마감 사건의 대상 제외 | Accepted | 2026-12-22 | admin, club, front |
| [0098](0098-operation-refresh.md) | 관리자 업무 동시 조회 | Accepted | 2026-12-22 | admin, server |
| [0099](0099-poll-session.md) | 선정 결과와 모임 연결 | Accepted | 2026-12-22 | host, session |
| [0100](0100-suspended-closing.md) | 마감 대상 제외 당시 정지 확인 | Accepted | 2026-12-22 | admin, server |
| [0101](0101-closing-case-number.md) | 마감 업무의 마지막 확인 회차 | Accepted | 2026-12-22 | admin, server |
| [0102](0102-previous-weekday.md) | 지난 모임과 같은 요일로 일정 선택 | Accepted | 2026-12-22 | host, front |
| [0103](0103-closing-scan-commit.md) | 마감 수집 시각과 사건의 동시 반영 | Accepted | 2026-12-22 | admin, server |
| [0104](0104-admin-inbox.md) | 관리자 미해결 업무와 이력 조회 | Accepted | 2026-12-22 | admin, front |
| [0105](0105-member-recent-archive.md) | 모임 사이의 최근 기록 선택 | Accepted | 2026-12-22 | member, front |
| [0106](0106-admin-linked-case.md) | 목록 밖 관리자 업무의 직접 조회 | Accepted | 2026-12-22 | admin, front |
| [0107](0107-active-home-record.md) | 진행 중인 모임과 최근 기록 연결 | Accepted | 2026-12-22 | member, front |
| [0108](0108-event-email-replay.md) | 발송 요청 한 건의 이메일 복구 | Accepted | 2026-12-22 | admin, notification, front |
| [0109](0109-replay-eligibility.md) | 관리자 재처리 직전 수신 자격 재확인 | Accepted | 2026-12-22 | notification, server |
| [0110](0110-closing-after-email-skip.md) | 재처리 생략과 마감 완료의 구분 | Accepted | 2026-12-22 | notification, sessionclosing, club, front |
| [0111](0111-replay-record-access.md) | 기록 공지 재처리 시 원문과 대상 확인 | Accepted | 2026-12-22 | notification, server |
| [0112](0112-email-claim-eligibility.md) | 첫 발송과 재시도 시 수신 자격 확인 | Accepted | 2026-12-22 | notification, sessionclosing, club |
| [0113](0113-host-dispatch-outcomes.md) | 호스트의 발송 요청별 전달 결과 | Accepted | 2026-12-22 | notification, front |
| [0114](0114-email-worker-retry.md) | 저장된 메일 재시도와 다음 공지 분리 | Accepted | 2026-12-22 | notification, kafka |
| [0115](0115-admin-closing-notification.md) | 관리자 마감 업무의 공지 지연과 조치 | Accepted | 2026-12-22 | club, admin, notification, front |
| [0116](0116-smtp-handoff.md) | 수락 여부를 알 수 없는 메일 보류 | Accepted | 2026-12-22 | notification, admin, front |
| [0117](0117-mail-worker-activity.md) | 메일 작업자 실행 관측 | Accepted | 2026-12-22 | notification, admin, front |
| [0118](0118-mail-reconciliation.md) | 보류된 메일 한 건의 확인 | Accepted | 2026-12-22 | admin, notification, front |
| [0119](0119-announced-record-version.md) | 호스트 공지 당시의 모임 기록 버전 | Accepted | 2026-12-22 | notification, front |
| [0120](0120-reopen-mail-review.md) | 대조한 메일을 다시 보류하기 | Accepted | 2026-12-22 | notification, admin, front |
| [0121](0121-notice-content-changes.md) | 공지 이후 바뀐 기록 항목 | Accepted | 2026-12-22 | notification, front |
| [0122](0122-notice-audience-comparison.md) | 수동 기록 공지의 채널별 대상 비교 | Accepted | 2026-12-22 | notification, front |
| [0123](0123-held-mail-queue.md) | 메일 수락 여부가 불명확한 전달만 조회 | Accepted | 2026-12-22 | notification, front |
| [0124](0124-mail-handoff-log.md) | 보류 메일 한 건의 조사 담당과 인계 | Accepted | 2026-12-22 | notification, front |
| [0125](0125-inbox-notice-order.md) | 같은 회차의 반복 공지 구분 | Accepted | 2026-12-22 | notification, front |
| [0126](0126-delivery-start.md) | 수동 공지의 전달 시작과 재발송 보호 | Accepted | 2026-12-22 | notification, front |
| [0127](0127-mail-owner-review.md) | 소유자 확인이 필요한 조사 | Accepted | 2026-12-22 | notification, front |
| [0128](0128-recover-record-delivery.md) | 전달 전 기록 공지의 복구 | Accepted | 2026-12-22 | notification, front |
| [0129](0129-operation-assignment.md) | 플랫폼 운영 업무의 담당 구분 | Accepted | 2026-12-22 | admin, front |
| [0130](0130-inbox-confirmation.md) | 모두 읽음 요청의 멤버십 확인 | Accepted | 2026-12-22 | notification, front |
| [0131](0131-return-access-check.md) | 보호 화면 복귀 시 계정과 권한 확인 | Accepted | 2026-12-22 | auth, front |

ADR 본문의 경로·명령·검증 결과는 결정 당시 기록입니다. 현재 실행 명령은 [테스트 가이드](../test-guide.md)를 따릅니다. 특히 서버의 기본 `test` task는 비활성화되어 있으므로 `unitTest`, `integrationTest`, `architectureTest` 중 맞는 lane을 선택합니다.

## 상태 범례

- **Accepted** — 현재 코드/운영의 기준.
- **Proposed** — 작성 중. 코드 반영 전.
- **Superseded by ADR-NNNN** — 새 결정으로 대체. 본문은 보존.
- **Deprecated** — 더 이상 사용하지 않음. 후속 ADR 없음 (단순 폐기).

## ADR 후보 (follow-up)

아래는 별도 ADR로 분리를 검토 중인 후보다. 작성 시 인덱스와 파일 목록을 확인해 중복되지 않는 다음 번호를 정한다.

- jOOQ write adapter migration (현재 `JdbcTemplate` 직접 사용 → 빌드 타임 타입 안전)
- Redis 정식 도입 (현재 optional 보조 계층 → 세션 캐시 필수 계층)
- OCI Compute 선택 근거 (Cloud Run 대비)
- Worker process 분리 운영 (web replica + notification worker)
