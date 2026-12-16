# 기능 점검표

현재 워크트리의 라우트, 화면, API와 저장소를 대조한 결과다. ‘유지’는 기존 기능을 보호한다는 뜻이고 ‘개선’은 현재 기능에 남은 문제를 다룬다. ‘제안’은 아직 계약을 정해야 한다. ‘통합’과 ‘제외’는 다음 설계의 판단이며 제품 기능을 삭제한 기록이 아니다.

## 플랫폼 관리

| 영역 | 현재 근거와 빈틈 | 판단 |
| --- | --- | --- |
| 오늘의 운영 | [업무 목록](../../front/features/platform-admin/route/admin-today-route.tsx)에 상태와 클럽별 문제가 있다. 초대 만료·회수·미지정·발송 실패에서 해당 클럽으로 이동한다. | 적용 R1 · 상태 재조회 |
| 클럽과 첫 호스트 | [개설 화면](../../front/features/platform-admin/ui/platform-admin-onboarding-wizard.tsx)에 계정 확인이 있다. 설정 중인 클럽은 [복구 화면](../../front/features/platform-admin/ui/first-host-panel.tsx)에서 소유자가 기존 계정을 지정하거나 초대한다. | 적용 R1 · 운영 중 이관은 별도 조치 |
| 클럽 상태 | [소유자 조치](../../front/features/platform-admin/ui/stewardship-panel.tsx)에서 정지·복구와 운영 중 호스트 이관의 대상을 확인한다. | 적용 R2 · 권한 및 상태 재검증 |
| 공개와 도메인 | [클럽 상세](../../front/features/platform-admin/route/admin-club-detail-route.tsx)에 소개·공개·연결 확인이 있다. 주소를 검토하고 대표 주소를 유지한다. | 적용 R2 · 공개 목록 동의는 X1 |
| 알림 발송 | [재처리](../../front/features/platform-admin/route/admin-notifications-route.tsx)에 대상 확인·사유·만료 처리가 있다. 접수 이후 [상태별 건수](../../front/features/platform-admin/ui/replay-receipt.tsx)와 감사 기록을 확인한다. | 적용 R2 · 수신함 도착 제외 |
| AI 작업 | 생성 설정이 꺼져 있거나 확인에 실패하면 비용과 작업 목록을 요청하지 않고 재확인을 제공한다. | 적용 R2 · 확정 전 재조회, 초안 저장과 공유 구분. 실제 제공자 검증 제외 |
| 지원·사용자 | [지원 업무](../../front/features/platform-admin/route/admin-support-route.tsx)에 검색과 기간제 권한이 있다. 만료된 권한을 다시 회수할 수 없다. 전체 사용자 관리 필요성은 미확정이다. | 통합 R2 · 문의 해결에 필요한 소속만 |
| 감사·분석 | 변경 추적과 기간별 집계를 구분한다. 분석 표는 모든 지표의 날짜를 합치고 그래프에는 측정값만 그린다. | 유지 · 데이터 부족과 집계 실패 구분 |
| 서비스 상태·설정 | [운영 메뉴](../../front/features/platform-admin/model/admin-route-catalog.ts)에 서비스 상태가 있다. 범용 설정 메뉴의 책임과 적용 대상은 미확정이다. | 유지 · 근거 없는 설정과 장식용 지표 제외 |

## 독자와 호스트

| 영역 | 현재 근거와 빈틈 | 판단 |
| --- | --- | --- |
| 공개·게스트 | [공개 화면](../../front/src/app/routes/public.tsx)과 클럽 앱의 게스트 응답이 다르다. 공개 홈에는 [호스트가 동의한 소개](../../front/features/host/ui/directory-panel.tsx)만 싣는다. | 적용 X1 · 철회와 직접 주소 분리 |
| 로그인·초대 | [인증 경로](../../front/src/app/routes/auth.tsx)에서 계정과 클럽 복귀가 중요하다. | 개선 P2 · 폐기된 비밀번호 입력 흐름 제외 |
| 클럽 전환 | 클럽별 소속과 권한이 다르다. | 유지 C1 · 전환 중 초안과 캐시 격리 |
| 모임 준비 | [멤버 경로](../../front/src/app/routes/member.tsx)에 준비·질문·내 한줄평이 있다. [모두의 한줄평](../../front/features/member-home/route/shared-lines-panel.tsx)은 열린 회차의 공유 글만 보여 준다. | 적용 R4 · 비공개 글 제외, 재조회 시 참여 상태 확인 |
| 기록·내 공간 | 클럽별 독자 초상을 편집한다. 책등과 연도별 목록, 피드백 문서 및 개인 글 목록을 연결한다. | 유지 M2 · 검색한 책으로 복귀, 알림과 수신 설정 연결 |
| 멤버·회차 | [호스트 경로](../../front/src/app/routes/host.tsx)에 회차, 초대와 승인, 출석, 마감이 있다. | 통합 H1 · 이번 회차에서 업무별 바로가기 |
| 피드백·공개 | [첫 기록](../../front/tests/e2e/club-publication.spec.ts)은 직접 작성과 멤버 인쇄, 검토한 버전의 게시와 사이트 철회를 연결한다. 게시 직전 변경은 서버에서 차단한다. | 적용 R3 · 공개 주소와 게스트 앱 열람 분리 |
| 개인 기록 확장 | [내 밑줄과 연간 결산](../../front/features/archive/ui/reading-desk.tsx)에서 질문으로 옮기고 내 글을 내려받는다. | 적용 X3 · 모임 진행, 책 추천·투표와 두 모임의 개인 회고는 [이식 현황](IMPLEMENTATION.md) 참조. 두 발언에 대한 AI 질문은 로컬 모델을 켠 경우에만 제공한다. 다음 회차 자동 이관은 제안 |

[실행 순서](ROADMAP.md)와 [검증 근거](IMPLEMENTATION.md)를 함께 갱신한다. 시안에서 작동한다는 이유로 제품 상태를 변경하지 않는다.
