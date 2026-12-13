# ReadMates 서버

[루트 지침](../AGENTS.md), [공통 실행 규칙](../docs/agents/execution.md), [서버 가이드](../docs/agents/server.md)를 함께 적용합니다. 권한·클럽 범위·세션 상태·공개 범위·저장소·비동기 처리·캐시·외부 연동을 바꿀 때는 [인수 기준](../docs/development/acceptance-matrix.md)에서 허용과 거절 사례를 고릅니다.

- 운영 마이그레이션은 `src/main/resources/db/mysql/migration/`에 추가합니다. 기존 파일을 수정·삭제·이동하거나 버전 공백을 채우지 않습니다. 현재 최댓값보다 큰 버전으로 추가하고 루트에서 `python3 -B scripts/check-flyway-migration-immutability.py --base-ref <trusted-base-ref>`로 실제 기준 커밋과 비교합니다.
- JDK 25로 루트에서 `./scripts/server-ci-check.sh`를 실행합니다. MySQL·Flyway·API 계약·쿼리 예산·Testcontainers 검증은 `./server/gradlew -p server integrationTest`로 별도 실행합니다.
- 브라우저에 영향을 주는 API·인증 변경은 [프런트엔드 가이드](../docs/agents/front.md)와 관련 E2E를 확인합니다. 운영 환경의 상태는 저장소 설정만으로 판단하지 않습니다. 비공개 데이터는 노출하지 않습니다.
