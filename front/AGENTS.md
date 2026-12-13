# ReadMates 프런트엔드

[루트 지침](../AGENTS.md)과 [공통 실행 규칙](../docs/agents/execution.md), [프런트엔드 가이드](../docs/agents/front.md)를 함께 적용합니다. UI·문구 변경은 [디자인 가이드](../docs/agents/design.md)도 읽습니다.

- Vite SPA의 라우트는 `src/app/routes/`에서 조립합니다. 기능별 데이터 흐름은 `features/<name>/route`에서 관리하고 UI에는 props와 콜백을 전달합니다. Next.js의 `"use client"` 지시문은 추가하지 않습니다.
- 공용 UI는 `@readmates/design-system`의 기존 export를 먼저 확인합니다. 한 기능에만 쓰는 UI는 해당 기능의 `ui/`에 둡니다.
- `functions/` 변경은 [Functions 지침](functions/AGENTS.md)과 [서버 가이드](../docs/agents/server.md)를 읽습니다. 브라우저가 보낸 내부 신뢰 헤더를 전달하거나 비밀값을 `VITE_*`에 넣지 않습니다.

## 테스트 위치와 검증

- [Vitest 설정](vitest.config.ts)에 따라 `src/`, `features/`, `shared/`의 새 단위 테스트는 소스 옆에 둡니다. `*.test.ts`는 Node, `*.test.tsx`는 jsdom에서 실행합니다. `functions/` 테스트는 `tests/unit/`에 둡니다.
- 기존 `tests/unit/`은 유지합니다. 서버 계약 테스트가 `tests/unit/__fixtures__/`와 그 아래 `zod-schemas/`를 참조합니다. 공유 계약을 바꾸면 [프런트엔드 가이드](../docs/agents/front.md)의 fixture 검증을 따릅니다.
- 루트의 프런트엔드 검사를 실행합니다. 라우트·인증·BFF·사용자 흐름에는 E2E를 추가하고 화면 변경은 데스크톱과 모바일에서 확인합니다.
