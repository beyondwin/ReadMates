# Design Agent Guide

Read this for UI, layout, copy, and visual polish.

ReadMates should feel thoughtful, archival, calm: a private reading room and precise operating ledger, not a generic SaaS dashboard.

역할과 사용자 흐름은 [제품 맥락](../../PRODUCT.md), 기존 시각 방향은 [디자인 맥락](../../.impeccable.md)을 참고합니다. 별도 시안은 사용자가 채택한 범위만 제품에 적용합니다.

공용 UI와 토큰은 [디자인 시스템](../../design/README.md)의 `design/system`에서 관리합니다. `design/docs`는 실제 패키지를 렌더링하는 갤러리입니다. 한 기능에만 쓰이는 UI는 `front/features/<name>/ui`에 둡니다.

Successful design work makes the target workflow clearer and more usable without weakening ReadMates' quiet editorial identity, accessibility, or role/permission clarity.

Design direction:

- Use warm paper-like surfaces, ink-toned hierarchy, editorial spacing, and restrained book/archive cues.
- Public pages should feel like a refined literary journal.
- Member pages should feel like a personal reading desk.
- Host pages should feel like an efficient operating ledger.
- Desktop and mobile are both first-class; mobile must be thumb-friendly and operationally complete.

Avoid:

- AI-looking patterns, generic SaaS dashboards, Notion-style layouts.
- Decorative gradients, glow, glassmorphism, excessive cards, and stock-like visuals.
- Overly brown cafe/bookstore nostalgia.
- Copy that over-explains UI behavior inside the app.

Interaction and accessibility:

- Keep actions concrete, states visible, and permission limits understandable.
- Preserve Korean and English wrapping; never let text overlap or overflow controls.
- Target WCAG AA contrast, semantic structure, visible focus, and reduced-motion compatibility.
- Do not rely on color alone for state.

When design work changes frontend code, also read `docs/agents/front.md`. When it changes public copy, README text, or design documentation, also read `docs/agents/docs.md`.

Ask before editing if the target audience, role state, or workflow outcome is unclear enough that visual choices would be guesswork. Stop and report if a requested visual change would hide permission limits, make a destructive action ambiguous, or require private member/deployment data.

데스크톱·모바일에서 주요 동작과 로딩·빈 화면·권한 거절·오류 복구를 확인합니다. [프런트엔드 검사](front.md)와 함께 변경에 맞는 검사를 실행합니다.

- 패키지·갤러리 변경은 루트에서 `corepack pnpm design:check`를 실행하고 [소비 앱 검사](../../design/README.md)를 따릅니다.
- Playwright CT 대상은 `corepack pnpm --dir front test:ct:docker`로 확인합니다. 의도한 시각 변경을 검토한 뒤에만 `corepack pnpm --dir front test:ct:update:docker`로 기준 이미지를 갱신하고 다시 검증합니다.

Done when the changed screen has clear hierarchy, visible states, resilient Korean/English wrapping, accessible interaction states, and desktop/mobile behavior checked or explicitly reported as not verified.
